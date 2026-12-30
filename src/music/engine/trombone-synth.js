import { LAYERS, LOWEST, HIGHEST, TABLE } from './tone-data.js';

/** 트롬본 소리를 계산해서 만든다(녹음 파일 없이).
 *  - 배음의 크기는 공개 녹음에서 잰 표(tone-data.js)를 쓴다. 표는 음마다, 세기마다 다르다.
 *  - 금관의 특징인 "세게 불수록 밝아짐"을 소리의 시작과 끝에도 그대로 쓴다: 소리가 커지는 동안 높은 배음이 뒤따라 들어온다.
 *  - 혀로 시작하는 머리(크기, 음높이, 바람 소리), 이어지는 동안의 작은 흔들림, 립 슬러, 슬라이드 글리산도, 비브라토, 방의 울림을 더한다.
 *  브라우저의 소리 기능을 쓰지 않는 순수한 계산이라 Node 에서도 똑같이 돌고, 시험에서 그대로 잴 수 있다. */

export const RATE = 48000;
export { LOWEST, HIGHEST };

/** 세기 이름과 표의 자리(0 = 가장 여림, 1 = 가장 셈) */
export const DYNAMICS = { pp: 0.06, p: 0.24, mp: 0.42, mf: 0.58, f: 0.82, ff: 1 };

const BLOCK = 64; // 이만큼마다 크기와 음높이를 새로 정한다(48kHz 에서 1.3ms)
const SLICE = 2048; // 이만큼 만들 때마다 한 번 쉬어 갈 수 있다
const RANGE = 19; // 가장 여린 소리와 가장 센 소리의 실제 크기 차이(dB, 녹음에서 잰 값)
const SPAN = 9; // 그 차이를 이만큼으로 줄여서 낸다(작은 스피커에서 여린 소리가 묻히지 않게)
const LOUD = -20; // 가장 센 소리의 크기(LUFS). mf 는 약 -24
const STEP = 0.25;
const UNDER = 4; // 표 아래로 이어 만든 층의 수(소리가 막 시작할 때의 어두운 소리)

/** 시작하는 모습. 혀로 시작한 실제 음(여림·보통·셈)에서 잰 값에 맞췄다.
 *  rise: 크기가 오르는 빠르기(초), over: 처음에 넘치는 정도와 fade: 그것이 가라앉는 시간, scoop: 처음에 낮게 시작하는 정도(센트)와 turn: 제 높이로 오는 시간,
 *  puff: 혀 소리의 크기(dB), glow: 시작 뒤 0.1초쯤에 잠깐 더 밝아지는 정도, lag: 높은 배음이 뒤따라 들어오는 느리기 */
function attackOf(kind, u) {
  if (kind === 'soft') return { rise: 0.07, over: 0, fade: 0.1, scoop: 6, turn: 0.04, puff: -44, glow: 0.03, lag: 1.6 };
  if (kind === 'accent') return { rise: 0.02, over: 0.45 + 0.1 * u, fade: 0.13, scoop: 22, turn: 0.024, puff: -30, glow: 0.2, lag: 2.6 };
  const low = Math.min(1, u / 0.58); const high = Math.max(0, (u - 0.58) / 0.42); // 여릴수록 천천히, 셀수록 빠르고 처음이 도드라진다
  return { rise: 0.052 - 0.021 * low - 0.01 * high, over: 0.2 * low + 0.3 * high, fade: 0.2 - 0.06 * high, scoop: 10 + 8 * u, turn: 0.03, puff: -38 + 3 * u, glow: 0.08 + 0.14 * low, lag: 2 + high };
}
const KINDS = ['normal', 'soft', 'accent'];

/* ---------- 표 읽기 ---------- */

function bytes(text) {
  if (typeof atob === 'function') { const raw = atob(text); const out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i); return out; }
  return new Uint8Array(Buffer.from(text, 'base64'));
}

/** 귀에 들리는 크기에 맞춘 무게(ITU-R BS.1770 의 K 가중)의 진동수 f 에서의 크기 */
export function kWeight(f, rate = 48000) {
  const w = (2 * Math.PI * f) / rate;
  const mag = (b0, b1, b2, a1, a2) => {
    const c1 = Math.cos(w); const s1 = Math.sin(w); const c2 = Math.cos(2 * w); const s2 = Math.sin(2 * w);
    const nr = b0 + b1 * c1 + b2 * c2; const ni = -(b1 * s1 + b2 * s2); const dr = 1 + a1 * c1 + a2 * c2; const di = -(a1 * s1 + a2 * s2);
    return Math.sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
  };
  let K = Math.tan((Math.PI * 1681.974450955533) / rate); const V = 10 ** (3.999843853973347 / 20); const B = V ** 0.4996667741545416; let Q = 0.7071752369554196; let a0 = 1 + K / Q + K * K;
  const shelf = mag((V + (B * K) / Q + K * K) / a0, (2 * (K * K - V)) / a0, (V - (B * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
  K = Math.tan((Math.PI * 38.13547087602444) / rate); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  return shelf * mag(1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0);
}

const notes = new Map();

/** 음 하나의 표: 층마다 배음의 진폭(귀에 들리는 크기 1 로 맞춘 것)과 위상. 층은 u = -1, -0.75 … 1 */
function tone(midi) {
  let it = notes.get(midi);
  if (it) return it;
  const row = TABLE[midi];
  if (!row) throw new Error(`소리 표에 없는 음: ${midi}`);
  const k = row.k; const raw = bytes(row.db); const turn = bytes(row.ph); const f0 = 440 * 2 ** ((midi - 69) / 12);
  const weight = new Float64Array(k);
  for (let i = 0; i < k; i += 1) weight[i] = kWeight(f0 * (i + 1));
  const db = [];
  for (let j = 0; j < LAYERS.length; j += 1) { const one = new Float64Array(k); for (let i = 0; i < k; i += 1) one[i] = -0.4 * raw[j * k + i]; db.push(one); }
  const under = [];
  for (let n = 1; n <= UNDER; n += 1) { // 가장 여린 층보다 더 여린 쪽: 아래 두 층의 차이만큼씩 더 어둡게
    const one = new Float64Array(k);
    for (let i = 0; i < k; i += 1) one[i] = db[0][i] + n * Math.min(4, Math.max(-14, db[0][i] - db[1][i]));
    under.unshift(one);
  }
  db.unshift(...under);
  const layers = db.map((one) => {
    let sum = 0; const amp = new Float32Array(k);
    for (let i = 0; i < k; i += 1) { const a = 10 ** (one[i] / 20); amp[i] = a; sum += (a * weight[i]) ** 2; }
    const fix = 1 / Math.sqrt(sum / 2);
    for (let i = 0; i < k; i += 1) amp[i] *= fix;
    return amp;
  });
  const phase = new Float32Array(k);
  for (let i = 0; i < k; i += 1) phase[i] = (turn[i] / 256) * 2 * Math.PI;
  it = { k, layers, phase };
  notes.set(midi, it);
  return it;
}

/** 음과 세기에 따른 배음의 진폭(귀에 들리는 크기 1 기준). 그림을 그리거나 시험할 때 쓴다 */
export function spectrumOf(midi, dynamic = 'mf') {
  const it = tone(midi); const lay = (uOf(dynamic) + 1) / STEP; const j = Math.min(it.layers.length - 2, Math.floor(lay)); const f = lay - j;
  return Float32Array.from(it.layers[j], (a, k) => a + (it.layers[j + 1][k] - a) * f);
}

/* ---------- 작은 도구 ---------- */

/** 늘 같은 값이 나오는 난수(-1 ~ 1) */
function dice(seed) {
  let x = (seed >>> 0) || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2147483648 - 1; };
}
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const uOf = (dynamic) => (typeof dynamic === 'number' ? Math.min(1, Math.max(0, dynamic)) : DYNAMICS[dynamic] ?? DYNAMICS.mf);

/** 소리 낼 음들을 시간 순서로 정리한다 */
function plan(events, options) {
  const base = uOf(options.dynamic ?? 'mf');
  const list = [...events].sort((a, b) => a.start - b.start).map((e) => ({
    midi: e.midi, t0: Math.max(0, e.start ?? 0), t1: Math.max(0, e.start ?? 0) + Math.max(0.03, e.dur ?? 1),
    u: e.dynamic === undefined ? base : uOf(e.dynamic), kind: e.attack ?? options.attack ?? 'normal', glide: e.glide ?? 0.25,
    vibrato: e.vibrato ?? options.vibrato ?? 0,
  }));
  for (let i = 0; i < list.length; i += 1) {
    const it = list[i];
    it.joined = i > 0 && (it.kind === 'slur' || it.kind === 'gliss');
    if (it.joined) list[i - 1].t1 = it.t0; // 이어 부는 음은 앞 음이 그때까지 이어진다
    if (!it.joined && !KINDS.includes(it.kind)) it.kind = 'normal';
    if (i === 0 && !KINDS.includes(it.kind)) { it.kind = 'normal'; it.joined = false; }
  }
  // 숨 한 번에 부는 묶음
  const groups = [];
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].joined) groups[groups.length - 1].to = i; else groups.push({ from: i, to: i });
  }
  for (let g = 0; g < groups.length; g += 1) {
    const it = groups[g]; const next = groups[g + 1];
    it.ta = list[it.from].t0; it.tb = list[it.to].t1; it.shape = attackOf(list[it.from].kind, list[it.from].u);
    const gap = next ? list[next.from].t0 - it.tb : Infinity;
    if (gap < 0.09) { it.tr = Math.min(it.tb, list[next.from].t0 - 0.014); it.fall = 0.011; } else { it.tr = it.tb; it.fall = 0.038; } // 바로 다음 음이 오면 혀가 소리를 끊는다
  }
  return { list, groups };
}

/* ---------- 계산 ---------- */

/** 한 번에 끝까지 만든다. events: [{ midi, start, dur, attack, dynamic, glide, vibrato }] */
export function renderLine(events, options = {}) {
  const job = renderSteps(events, options);
  let step = job.next();
  while (!step.done) step = job.next();
  return step.value;
}

/** 음 하나. seconds 는 소리 전체의 길이(끝의 사그라짐과 울림 포함) */
export function renderNote(midi, options = {}) {
  const seconds = options.seconds ?? 3;
  const tail = options.tail ?? (0.25 + 0.45 * (options.room ?? 0.3));
  return renderLine([{ midi, start: 0, dur: Math.max(0.05, seconds - tail) }], { ...options, seconds });
}

/** 조금씩 나눠 만든다. next() 를 부를 때마다 짧게 일하고, 다 만들면 소리(Float32Array)를 돌려준다 */
export { roomOf as _room };

export function* renderSteps(events, options = {}) {
  const rate = options.rate ?? RATE; const a4 = options.a4 ?? 440; const room = options.room ?? 0.3;
  const tilt = (options.brightness ?? 0) / 6.0206; // 밝기: 1kHz 위를 한 옥타브마다 몇 dB 올리거나 내린다
  const { list, groups } = plan(events, options);
  if (!list.length) return new Float32Array(0);
  for (const it of list) it.even = evenOf(it.midi, it.u, rate, room, a4);
  const end = list[list.length - 1].t1;
  const seconds = options.seconds ?? end + 0.25 + 0.45 * room;
  const n = Math.round(seconds * rate); const out = new Float32Array(n);
  const block = Math.max(16, Math.round((BLOCK * rate) / 48000));
  const noise = dice((options.seed ?? 1) * 7919 + list[0].midi * 104729);

  // 묶음에 든 음 가운데 가장 많은 배음 수
  let most = 0; let low = list[0].midi; let high = list[0].midi;
  for (const it of list) { low = Math.min(low, it.midi); high = Math.max(high, it.midi); }
  for (let m = Math.max(LOWEST, Math.floor(low)); m <= Math.min(HIGHEST, Math.ceil(high)); m += 1) most = Math.max(most, tone(m).k);
  const re = new Float64Array(most); const im = new Float64Array(most); const before = new Float32Array(most); const wob = new Float32Array(most);
  const first = tone(Math.min(HIGHEST, Math.max(LOWEST, Math.round(list[0].midi))));
  for (let k = 0; k < most; k += 1) { const ph = k < first.k ? first.phase[k] : (k * 2.399963) % (2 * Math.PI); re[k] = Math.cos(ph); im[k] = Math.sin(ph); }

  // 이어지는 동안의 작은 흔들림
  let drift = 0; let jitter = 0; let swell = 0; let flutter = 0;
  const kSlow = Math.exp((-2 * Math.PI * 0.9 * block) / rate); const kFast = Math.exp((-2 * Math.PI * 9 * block) / rate); const kWob = Math.exp((-2 * Math.PI * 4 * block) / rate);
  const sSlow = Math.sqrt(1 - kSlow * kSlow); const sFast = Math.sqrt(1 - kFast * kFast); const sWob = Math.sqrt(1 - kWob * kWob);
  const vibRate = 4.9 + 0.2 * noise(); const vibStart = noise() * Math.PI;

  // 바람 소리: 950Hz 둘레를 지나는 거르개 둘
  const w0 = (2 * Math.PI * 950) / rate; const alpha = Math.sin(w0) / (2 * 0.5); const g0 = alpha / (1 + alpha); const a1 = (-2 * Math.cos(w0)) / (1 + alpha); const a2 = (1 - alpha) / (1 + alpha);
  let p1 = 0; let p2 = 0; let q1 = 0; let q2 = 0; let l1 = 0; let l2 = 0;
  const cut = 1 - Math.exp((-2 * Math.PI * 2400) / rate); // 2.4kHz 위는 깎는다(녹음의 바람 소리는 3kHz 위에서 빠르게 줄어든다)
  const gainBreath = 5.34; // 거르개를 지난 바람 소리의 크기를 1 로 되돌리는 값(48kHz 에서 잰 값, 아래에서 표본율에 맞춘다)
  const breathFix = gainBreath * Math.sqrt(rate / 48000);
  let breathBefore = 0;

  const add = roomOf(out, rate, room);
  const top = 10 ** (LOUD / 20) * 1.0826; // 1.0826 = 10^(0.691/20): 귀에 들리는 크기의 기준을 맞춘다
  let note = 0; let group = 0;

  for (let at = 0; at < n; at += block) {
    const size = Math.min(block, n - at); const t = (at + size) / rate;
    while (note + 1 < list.length && t >= list[note + 1].t0 - (list[note + 1].joined ? (list[note + 1].kind === 'gliss' ? list[note + 1].glide : 0.017) : 0.004)) note += 1;
    while (group + 1 < groups.length && t >= groups[group + 1].ta) group += 1;

    // 세기(밝기)와 음높이: 음마다의 값을 잇는다
    const cur = list[note]; const prev = note > 0 ? list[note - 1] : cur;
    let u = cur.u; let pitch = cur.midi; let scoop = 0; let even = cur.even;
    if (cur.joined) {
      const way = cur.kind === 'gliss' ? ((x) => (x <= 0 ? 0 : x >= 1 ? 1 : 0.6 * x + 0.4 * ease(x)))((t - (cur.t0 - cur.glide)) / cur.glide) : ease((t - (cur.t0 - 0.017)) / 0.034);
      pitch = prev.midi + (cur.midi - prev.midi) * way; u = prev.u + (cur.u - prev.u) * way; even = prev.even + (cur.even - prev.even) * way;
    } else {
      const s = groups[group].shape; const x = Math.max(0, t - cur.t0);
      scoop = -s.scoop * Math.exp(-x / s.turn);
    }

    // 크기: 지금 묶음과 앞 묶음(끝나 가는 소리)을 더한다
    let level = 0; let bright = 0; let puff = 0; let lift = 0; let hush = 0;
    for (let g = Math.max(0, group - 1); g <= group; g += 1) {
      const it = groups[g]; const x = t - it.ta;
      if (x <= 0) continue;
      const s = it.shape; const fall = t > it.tr ? Math.exp(-(((t - it.tr) / it.fall) ** 1.3)) : 1; const peak = g === group ? u : list[it.to].u;
      const rise = 1 - Math.exp(-((x / s.rise) ** 1.6)); const slow = 1 - Math.exp(-((x / (s.rise * s.lag)) ** 1.6));
      let dip = 1;
      for (let i = it.from + 1; i <= it.to; i += 1) { // 립 슬러로 넘어가는 순간의 작은 턱
        if (list[i].kind === 'slur') dip *= 1 - 0.24 * Math.exp(-(((t - list[i].t0) / 0.02) ** 2));
      }
      const loud = 10 ** ((-SPAN * (1 - peak)) / 20);
      level += loud * rise * (1 + s.over * Math.exp(-x / s.fade)) * fall * dip;
      bright += rise > 0 ? slow * fall * dip : 0;
      puff += loud * 10 ** (s.puff / 20) * Math.exp(-x / 0.016) * (1 - Math.exp(-x / 0.002));
      lift += s.glow * 1.59 * (1 - Math.exp(-x / 0.05)) * Math.exp(-x / 0.3) * fall; // 0.1초쯤에서 가장 밝고 천천히 가라앉는다
      hush += fall;
    }


    // 음높이의 흔들림과 비브라토
    drift = drift * kSlow + noise() * sSlow; jitter = jitter * kFast + noise() * sFast; swell = swell * kSlow + noise() * sSlow; flutter = flutter * kFast + noise() * sFast;
    const held = t - groups[group].ta; const vib = cur.vibrato * ease((held - 0.3) / 0.6);
    const angle = 2 * Math.PI * vibRate * t + vibStart;
    const cents = scoop + 1.3 * drift + 1.9 * jitter + 11 * vib * Math.sin(angle);
    const sway = 0.55 * swell + 0.3 * flutter + 1.5 * vib * Math.sin(angle + 0.9); // 크기의 흔들림(dB)
    const shake = 10 ** (sway / 20);
    // 소리가 작은 동안은 그만큼 어둡게(높은 배음이 뒤따라 들어온다). 흔들릴 때도 밝기가 함께 움직인다
    const quiet = Math.max(1e-4, Math.min(1, bright));
    const eff = Math.min(1, Math.max(-1, u + lift + (20 * Math.log10(quiet) + sway) / RANGE));
    const f = a4 * 2 ** ((pitch - 69 + cents / 100) / 12);
    const step = (2 * Math.PI * f) / rate;

    // 지금 음높이와 세기에서의 배음 크기: 아래위 음, 아래위 층을 섞는다
    const m0 = Math.min(HIGHEST, Math.max(LOWEST, Math.floor(pitch))); const m1 = Math.min(HIGHEST, m0 + 1); const fm = Math.min(1, Math.max(0, pitch - m0));
    const lay = (eff + 1) / STEP; const j0 = Math.min(LAYERS.length + UNDER - 2, Math.max(0, Math.floor(lay))); const fj = Math.min(1, Math.max(0, lay - j0));
    const A = tone(m0); const B = fm > 0.001 ? tone(m1) : A;
    const a00 = A.layers[j0]; const a01 = A.layers[j0 + 1]; const b00 = B.layers[j0]; const b01 = B.layers[j0 + 1];
    const count = Math.min(most, Math.max(A.k, B.k), Math.floor((0.45 * rate) / f));
    const gain = top * level * shake * even; const hush2 = 6e-5 * top; const glow = 0.05 * vib * Math.sin(angle + 0.4);
    const c1 = Math.cos(step); const s1 = Math.sin(step); let ck = 1; let sk = 0;
    for (let k = 0; k < most; k += 1) {
      const nc = ck * c1 - sk * s1; sk = ck * s1 + sk * c1; ck = nc; // cos, sin((k+1)·step)
      let amp = 0;
      if (k < count) {
        const a = k < A.k ? a00[k] + (a01[k] - a00[k]) * fj : 0;
        const b = B === A ? a : k < B.k ? b00[k] + (b01[k] - b00[k]) * fj : 0;
        wob[k] = wob[k] * kWob + noise() * sWob;
        const fk = f * (k + 1); // 배음마다 따로 조금씩 흔들린다. 높은 진동수일수록 더(녹음에서 잰 값: 1kHz 아래 0.3dB, 3kHz 1.4dB, 6kHz 2.7dB)
        const spread = fk < 300 ? 0.058 : Math.min(0.32, 0.03 + 0.058 * Math.max(0, (fk - 800) / 1000));
        const own = Math.exp(spread * wob[k]) * (1 + glow * Math.min(k, 10) * 0.3) * (tilt && fk > 1000 ? (fk / 1000) ** tilt : 1);
        amp = (a + (b - a) * fm) * gain * own;
      }
      if (amp < hush2) amp = 0; // 들리지 않을 만큼 작은 배음(가장 센 소리보다 84dB 아래)은 만들지 않는다
      const from = before[k];
      if (amp > 0 || from > 0) {
        let x = re[k]; let y = im[k]; const slope = (amp - from) / size;
        for (let i = 0; i < size; i += 1) { out[at + i] += y * (from + slope * i); const nx = x * ck - y * sk; y = x * sk + y * ck; x = nx; }
        const fix = 1.5 - 0.5 * (x * x + y * y); re[k] = x * fix; im[k] = y * fix; // 오래 돌려도 크기가 흐르지 않게
      } else { // 소리가 없는 배음도 위상은 함께 돌려 둔다(다시 들어올 때 맞물리게)
        let cn = ck; let sn = sk;
        if (size === 64) { for (let q = 0; q < 6; q += 1) { const c2 = cn * cn - sn * sn; sn = 2 * cn * sn; cn = c2; } } else { cn = Math.cos(step * (k + 1) * size); sn = Math.sin(step * (k + 1) * size); }
        const x = re[k]; const y = im[k]; const nx = x * cn - y * sn; const ny = x * sn + y * cn; const fix = 1.5 - 0.5 * (nx * nx + ny * ny); re[k] = nx * fix; im[k] = ny * fix;
      }
      before[k] = amp;
    }

    // 바람 소리와 혀 소리
    const breath = top * breathFix * (10 ** (-37.5 / 20) * level + puff) * (hush > 0.001 ? 1 : 0);
    const slope = (breath - breathBefore) / size;
    for (let i = 0; i < size; i += 1) {
      const v = noise() * 1.732 - a1 * p1 - a2 * p2; const y = g0 * (v - p2); p2 = p1; p1 = v;
      const v2 = y - a1 * q1 - a2 * q2; const z = g0 * (v2 - q2); q2 = q1; q1 = v2;
      l1 += (z - l1) * cut; l2 += (l1 - l2) * cut;
      out[at + i] += l2 * (breathBefore + slope * i);
    }
    breathBefore = breath;

    add(at, at + size);
    if (at % SLICE < block) yield;
  }
  const tail = Math.min(n, Math.round(0.03 * rate));
  for (let i = 0; i < tail; i += 1) out[n - 1 - i] *= i / tail; // 끝을 0 으로
  return out;
}

/** 방의 울림: 가까운 벽에서 되돌아오는 소리 몇 개와 짧게 남는 울림. amount 0 이면 없음 */
function roomOf(x, rate, amount) {
  if (!(amount > 0)) return () => {};
  const taps = [[0.0113, 0.2], [0.0179, -0.18], [0.0231, 0.16], [0.0277, -0.14], [0.0317, 0.14], [0.0371, -0.12], [0.0413, 0.11], [0.0467, -0.1], [0.0539, 0.09]].map(([d, g]) => [Math.round(d * rate), g]);
  const size = 1 << Math.ceil(Math.log2(0.06 * rate + 2)); const ring = new Float32Array(size); let at = 0;
  const time = 0.55 + 0.5 * amount; // 울림이 60dB 줄어드는 시간(초)
  const lines = [0.0297, 0.0371, 0.0411, 0.0473, 0.0531, 0.0613].map((d) => { const len = Math.round(d * rate) | 1; return { line: new Float32Array(len), at: 0, gain: 10 ** ((-3 * len) / rate / time), low: 0 }; });
  const passes = [0.0051, 0.0017].map((d) => ({ line: new Float32Array(Math.round(d * rate)), at: 0 }));
  const wet = 0.3 * amount; const damp = 0.42;
  return (from, to) => {
    for (let i = from; i < to; i += 1) {
      const dry = x[i];
      ring[at] = dry;
      let early = 0;
      for (const [d, g] of taps) early += g * ring[(at - d + size) & (size - 1)];
      at = (at + 1) & (size - 1);
      const feed = dry + 0.5 * early; let sum = 0; let late = 0;
      for (const c of lines) { const v = c.line[c.at]; c.low += (v - c.low) * (1 - damp); sum += c.low; late += v; }
      sum *= 2 / lines.length; // 줄끼리 섞어서 울림이 고르게 퍼지게 한다
      for (const c of lines) {
        c.line[c.at] = feed + (c.low - sum) * c.gain;
        c.at += 1; if (c.at === c.line.length) c.at = 0;
      }
      late *= 0.62;
      for (const p of passes) { const v = p.line[p.at]; const y = v - 0.6 * late; p.line[p.at] = late + 0.6 * y; p.at += 1; if (p.at === p.line.length) p.at = 0; late = y; }
      x[i] = dry + wet * (early + late);
    }
  };
}

const echoes = new Map(); const evens = new Map();

/** 방이 음 하나의 크기를 얼마나 바꾸는지 미리 재서, 되돌리는 값을 준다.
 *  울림은 진동수마다 소리를 조금씩 키우거나 줄여서(실제 방도 그렇다) 그대로 두면 음마다 크기가 2~3dB 달라진다 */
function evenOf(midi, u, rate, amount, a4) {
  if (!(amount > 0)) return 1;
  const key = `${midi}|${Math.round(u * 20)}|${rate}|${amount}|${a4}`;
  let fix = evens.get(key);
  if (fix !== undefined) return fix;
  let echo = echoes.get(`${rate}|${amount}`);
  if (!echo) { echo = new Float32Array(Math.round(rate * (0.5 + 0.5 * amount))); echo[0] = 1; roomOf(echo, rate, amount)(0, echo.length); echoes.set(`${rate}|${amount}`, echo); }
  const m = Math.min(HIGHEST, Math.max(LOWEST, Math.round(midi))); const it = tone(m);
  const lay = (Math.min(1, Math.max(-1, u)) + 1) / STEP; const j = Math.min(it.layers.length - 2, Math.floor(lay)); const fj = lay - j;
  const f0 = a4 * 2 ** ((midi - 69) / 12); const part = []; let most = 0;
  for (let k = 0; k < it.k && f0 * (k + 1) < 0.45 * rate; k += 1) { const a = (it.layers[j][k] + (it.layers[j + 1][k] - it.layers[j][k]) * fj) * kWeight(f0 * (k + 1), rate); part.push(a); most = Math.max(most, a); }
  let plain = 0; let roomy = 0;
  for (let k = 0; k < part.length; k += 1) {
    const p = part[k] * part[k]; plain += p;
    if (part[k] < 0.03 * most) { roomy += p; continue; } // 약한 배음은 재지 않는다
    const w = (2 * Math.PI * f0 * (k + 1)) / rate; const c = Math.cos(w); const s = Math.sin(w); let x = 1; let y = 0; let re = 0; let im = 0;
    for (let i = 0; i < echo.length; i += 1) { const v = echo[i]; re += v * x; im -= v * y; const nx = x * c - y * s; y = x * s + y * c; x = nx; }
    roomy += p * (re * re + im * im);
  }
  fix = Math.min(1.5, Math.max(0.67, Math.sqrt(plain / roomy)));
  evens.set(key, fix);
  return fix;
}

/** 귀에 들리는 크기(LUFS, ITU-R BS.1770 의 K 가중, 문턱 없이) */
export function loudness(x, rate = RATE) {
  let K = Math.tan((Math.PI * 1681.974450955533) / rate); const V = 10 ** (3.999843853973347 / 20); const B = V ** 0.4996667741545416; let Q = 0.7071752369554196; let a0 = 1 + K / Q + K * K;
  const s = [(V + (B * K) / Q + K * K) / a0, (2 * (K * K - V)) / a0, (V - (B * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  K = Math.tan((Math.PI * 38.13547087602444) / rate); Q = 0.5003270373238773; a0 = 1 + K / Q + K * K;
  const h = [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  let sum = 0; let p1 = 0; let p2 = 0; let q1 = 0; let q2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    const v = x[i] - s[3] * p1 - s[4] * p2; const y = s[0] * v + s[1] * p1 + s[2] * p2; p2 = p1; p1 = v;
    const w = y - h[3] * q1 - h[4] * q2; const z = h[0] * w + h[1] * q1 + h[2] * q2; q2 = q1; q1 = w;
    sum += z * z;
  }
  return -0.691 + 10 * Math.log10(sum / Math.max(1, x.length) + 1e-20);
}
