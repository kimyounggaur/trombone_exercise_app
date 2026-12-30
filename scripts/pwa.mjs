// The installable build and the portable file are independent. Only an HTTP(S)
// deployment needs a manifest and service worker.
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const manifest = {
  name: '트롬본 운지법 배우기',
  short_name: '트롬본',
  lang: 'ko',
  start_url: './',
  scope: './',
  display: 'standalone',
  theme_color: '#f4f7fc',
  background_color: '#f4f7fc',
  icons: [192, 512].map((size) => ({
    src: './app-' + size + '.png',
    sizes: size + 'x' + size,
    type: 'image/png',
  })),
}
await writeFile('dist/manifest.webmanifest', JSON.stringify(manifest))

const additions = [
  '<link rel="manifest" href="./manifest.webmanifest">',
  '<link rel="apple-touch-icon" href="./app-192.png">',
  '<script defer src="./install.js"></script>',
]
const html = await readFile('dist/index.html', 'utf8')
await writeFile('dist/index.html', html.replace('</head>', additions.join('\n    ') + '\n  </head>'))
await writeFile(
  'dist/install.js',
  `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(console.warn))
}
`
)
const entries = await readdir('dist', { recursive: true, withFileTypes: true })
const files = entries
  .filter((file) => file.isFile())
  .map((file) => (file.parentPath + '/' + file.name).replaceAll('\\', '/').slice(5))
  .filter((f) => f !== 'sw.js')
  .sort()
const hash = createHash('sha256')
for (const path of files) hash.update(path).update(await readFile('dist/' + path))
const version = hash.digest('hex').slice(0, 12)
await writeFile(
  'dist/sw.js',
  `
const urls=${JSON.stringify(files.map((f) => './' + f))}
const prefix='trombone:' + self.registration.scope + ':'
const cacheName=prefix+'${version}'
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cacheName).then(cache=>cache.addAll(urls))
))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys()
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const {request}=event
  if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const key=request.url===self.registration.scope?'./index.html':request
    return (await cache.match(key,{ignoreVary:true})) || fetch(request)
  })())
})
`
)
console.log('Offline cache:', files.length, 'files, version', version)
