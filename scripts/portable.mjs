// Build the offline edition in memory, independently of the site's dist/.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = (name) => readFile(resolve(root, name))
const asset = async (path, type) => `data:${type};base64,${(await read('public/' + path)).toString('base64')}`
const logo = await asset('logo.svg', 'image/svg+xml')
const posters = {}
for (const file of await readdir(resolve(root, 'public/model'))) {
  if (file.endsWith('.webp')) posters[file.slice(0, -5)] = await asset('model/' + file, 'image/webp')
}
const glb = (await read('public/model/trombone_hands_web.glb')).toString('base64')
const license = (await read('public/model/LICENSES.txt')).toString()
const fontLicense = (await read('public/third-party.txt')).toString()

// Resolve the app's public URLs before Vite replaces BASE_URL. Let Vite build
// the complete worker graph into a blob so it runs from file: origins too.
const offline = {
  name: 'portable-trombone',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('/src/') || !/\.jsx?$/.test(id)) return
    if (id.endsWith('/music/index.js')) {
      const ctor = /new Worker\(new URL\(['"]\.\/synth\.worker\.js['"],\s*import\.meta\.url\),\s*\{[^}]*\}\)/
      if (!ctor.test(code)) throw Error('Could not locate the synth worker')
      code =
        "import SynthWorker from './synth.worker.js?worker&inline'\n" +
        code.replace(ctor, 'new SynthWorker()')
    }
    if (!code.includes('import.meta.env.BASE_URL')) return code
    // Keep the expression between "model/" and ".webp" intact. The viewer
    // chooses a different illustration for each position and camera view.
    const result = code
      .replace(
        /import\.meta\.env\.BASE_URL\s*\+\s*['"]model\/['"]\s*\+\s*([\s\S]+?)\s*\+\s*(['"])\.webp/g,
        'offlineAssets.poster($1)+$2'
      )
      .replace(
        /import\.meta\.env\.BASE_URL\s*\+\s*['"]model\/trombone_hands_web\.glb['"]/g,
        'offlineAssets.model'
      )
      .replace(/import\.meta\.env\.BASE_URL\s*\+\s*['"]model\/LICENSES\.txt['"]/g, 'offlineAssets.license')
      .replace(/import\.meta\.env\.BASE_URL\s*\+\s*['"]logo\.svg['"]/g, 'offlineAssets.logo')
    if (result.includes('import.meta.env.BASE_URL')) throw Error('Unbundled URL in ' + id)
    return result
  },
}

const { output } = await build({
  root,
  plugins: [offline],
  build: {
    outDir: '.tmp/portable',
    write: false,
    copyPublicDir: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 1500,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const entry = output.find((o) => o.isEntry)
const stylesheet = output.find((o) => o.fileName.endsWith('.css'))
const page = output.find((o) => o.fileName === 'index.html')
const extra = output.filter((o) => ![entry, stylesheet, page].includes(o))
if (!entry || !stylesheet || !page || extra.length) {
  throw Error('Unexpected bundle files: ' + output.map((o) => o.fileName).join(', '))
}

// A short blob URL prevents the GLTF loader treating the entire base64 string
// as a path. Blob URLs remain valid until the page is closed.
const init = `
  function decodeModel(text) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
    const raw = atob(text)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
    return bytes
  }
  const offlineAssets = {
    logo: ${JSON.stringify(logo)},
    posters: ${JSON.stringify(posters)},
    poster(key) { return this.posters[key] ?? this.posters[key.replace(/^whole-/, '')] },
    model: URL.createObjectURL(new Blob([decodeModel('${glb}')], {type:'model/gltf-binary'})),
    license: URL.createObjectURL(new Blob([${JSON.stringify(license)}], {type:'text/plain;charset=utf-8'}))
  };
`
const html = String(page.source)
  .replace(/<link\b[^>]*\brel="preload"[^>]*>/gi, '')
  .replace(/href="(?:\.\/|\/)logo\.svg"/, () => `href="${logo}"`)
  .replace(
    /<link\b[^>]*\brel="stylesheet"[^>]*>/,
    () => `<style>/*${fontLicense}*/\n${stylesheet.source}</style>`
  )
  .replace(
    /<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/,
    () => `<script type="module">${(init + entry.code).replace(/<\/script/gi, '<\\/script')}</script>`
  )
if (/<script\b[^>]*\bsrc=|<link\b[^>]*\bhref="(?!data:)/i.test(html) || !html.includes('data:font/woff2')) {
  throw Error('The portable HTML still references external assets or lacks a font')
}
const file = resolve(root, 'portable/트롬본-운지법.html')
await mkdir(dirname(file), { recursive: true })
await writeFile(file, html)
console.log(`${file} (${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB)`)
