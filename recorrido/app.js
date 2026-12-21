import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { taller } from './casas.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let ANCHO = 0, ALTO = 0; const medir = () => { const c = $('#c'), d = document.documentElement; ANCHO = c.clientWidth || d.clientWidth; ALTO = c.clientHeight || d.clientHeight; }; $('#c').style.cssText = 'width:100%;height:100%'; medir();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = new URLSearchParams(location.search);
const movil = ANCHO < 760 || Q.has('movil');
let semilla = 7; const az = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const entre = (a, b) => a + (b - a) * az(), lim = (x, a, b) => Math.min(b, Math.max(a, x)), sua = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const progreso = p => $('#cp').style.setProperty('--p', p + '%');
const respiro = () => new Promise(r => setTimeout(r, 0));

/* ---------- ruido ---------- */
const N = new Float32Array(65536).map(az);
const ruido = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), h = (a, b) => N[((a & 255) << 8) | (b & 255)]; return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t; };
const fbm = (x, y, o = 4) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * ruido(x, y); x = x * 2.03 + 17; y = y * 2.03 + 5; a *= .5; } return s; };

const D = await (await fetch('datos/proyecto.json')).json(); progreso(20);
const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0)); D.h = new Int16Array(bytes(D.h).buffer); D.ter = bytes(D.ter); D.dem.h = new Int16Array(bytes(D.dem.h).buffer); let sitio = 'todo', nieblaD = .0003;
const cajas = new Map(), MK = 4;   // cada polígono se dibuja una vez en una máscara de 25 cm y luego solo se consulta
const mascara = P => { let m = cajas.get(P); if (m) return m; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of P) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } const w = Math.ceil((c - a) * MK) + 2, h = Math.ceil((d - b) * MK) + 2, q = document.createElement('canvas'); q.width = w; q.height = h; const g = q.getContext('2d', { willReadFrequently: true }); g.beginPath(); P.forEach((p, i) => i ? g.lineTo((p[0] - a) * MK + 1, (p[1] - b) * MK + 1) : g.moveTo((p[0] - a) * MK + 1, (p[1] - b) * MK + 1)); g.fill('evenodd'); const I = g.getImageData(0, 0, w, h).data, M = new Uint8Array(w * h); for (let i = 0; i < M.length; i++) M[i] = I[i * 4 + 3] > 127; m = { a, b, w, h, M }; cajas.set(P, m); return m; };
const dentro = (P, x, y) => { const m = mascara(P), i = Math.floor((x - m.a) * MK + 1), j = Math.floor((y - m.b) * MK + 1); return i >= 0 && j >= 0 && i < m.w && j < m.h && !!m.M[j * m.w + i]; };
const distSeg = (x, y, L) => { let m = 1e9; for (let i = 0; i < L.length - 1; i++) { const [a, b] = L[i], [c, d] = L[i + 1], w = c - a, h = d - b, t = lim(((x - a) * w + (y - b) * h) / (w * w + h * h || 1), 0, 1); m = Math.min(m, Math.hypot(a + w * t - x, b + h * t - y)); } return m; };

/* Terreno: x = este, y = norte (metros, origen en el lote 16). En la escena z = -norte. */
const malla = (H, nx, ny, x0, y0, p, e) => (x, y) => { const u = lim((x - x0) / p, 0, nx - 1.001), v = lim((y - y0) / p, 0, ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i; return ((H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + nx] * (1 - a) + H[k + nx + 1] * a) * b) * e; };
const bruto = malla(D.h, D.nx, D.ny, D.x0, D.y0, D.paso, .01), plano = malla(D.ter, D.nx, D.ny, D.x0, D.y0, D.paso, 1 / 255), relieve = malla(D.dem.h, D.dem.n, D.dem.n, -D.dem.r, -D.dem.r, 2 * D.dem.r / (D.dem.n - 1), .1);
const X1 = D.x0 + (D.nx - 1) * D.paso, Y1n = D.y0 + (D.ny - 1) * D.paso;
const altura = (x, y) => x >= D.x0 && x <= X1 && y >= D.y0 && y <= Y1n ? bruto(x, y) : relieve(x, y);
/* Cada casa tiene su marco: x hacia la fachada principal, z hacia el costado izquierdo (o derecho si esp = -1). */
const PISO = 18.02, INFO = D.info, LOTE = n => INFO[n - 1], POL = {}; D.lotes.forEach((P, i) => POL[D.num[i]] = P);
const marco = c => { const a = c.az * Math.PI / 180; c.f = [Math.sin(a), Math.cos(a)]; c.l = [-c.f[1] * c.esp, c.f[0] * c.esp]; return c; };
const loc = (c, x, y) => { const a = x - c.x, b = y - c.y; return [a * c.f[0] + b * c.f[1], a * c.l[0] + b * c.l[1]]; }, glo = (c, a, b) => [c.x + a * c.f[0] + b * c.l[0], c.y + a * c.f[1] + b * c.l[1]], lw = (c, a, h, b) => { const [x, y] = glo(c, a, b); return V(x, c.piso + h, -y); };
const distRec = (c, a, b) => { let m = 1e9; for (const [x0, x1, z0, z1] of c.rec) { const d = Math.hypot(Math.max(x0 - a, 0, a - x1), Math.max(z0 - b, 0, b - z1)); if (d < m) m = d; } return m; };
INFO.forEach(i => { const c = marco(i.casa); c.info = i; i.P = POL[i.n]; if (i.n === 16) { c.rec = [[-8, 21, -7.5, .5], [1, 11, .5, 6.5], [11, 20.1, .5, 7.2]]; c.cam = { terraza: [11.75, 2.1, 20.6, 4.5], dentro: [9.2, -1.5, 17.5, -3.9] }; } else { c.rec = [...c.vol.map(v => v.r), ...c.terr.map(t => t.r)]; (c.agua || []).forEach(r => c.rec.push(r)); } const q = c.rec.flatMap(r => [[r[0], r[2]], [r[0], r[3]], [r[1], r[2]], [r[1], r[3]]]), xs = q.map(p => p[0]), zs = q.map(p => p[1]); c.m = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; c.R = Math.max(...q.map(p => Math.hypot(p[0] - c.m[0], p[1] - c.m[1]))); c.cen = glo(c, ...c.m); c.bb = (L => [Math.min(...L.map(p => p[0])) - 9, Math.max(...L.map(p => p[0])) + 9, Math.min(...L.map(p => p[1])) - 9, Math.max(...L.map(p => p[1])) + 9])([...(c.camino || []), [c.cen[0] - c.R, c.cen[1] - c.R], [c.cen[0] + c.R, c.cen[1] + c.R]]); });
const C16 = LOTE(16).casa;
const caminoCasa = (c, x, y) => { const L = c.camino; let m = 1e9, h = 0; for (let i = 0; i < L.length - 1; i++) { const [a, b, z] = L[i], [e, d, w] = L[i + 1], p = e - a, q = d - b, t = lim(((x - a) * p + (y - b) * q) / (p * p + q * q || 1), 0, 1), r = Math.hypot(a + p * t - x, b + q * t - y); if (r < m) { m = r; h = z + (w - z) * t; } } return [m, h]; };
const enViaI = (x, y) => D.viai.some(p => dentro(p, x, y)) && !D.viah.some(p => dentro(p, x, y));
const conCasa = (x, y) => {
  let h = altura(x, y);
  for (const { casa: c, n, P } of INFO) {
    if (x < c.bb[0] || x > c.bb[1] || y < c.bb[2] || y > c.bb[3]) continue;
    if (n === 16) { const [a, b] = loc(c, x, y), d = Math.hypot(Math.max(-9.2 - a, 0, a - 21.8), Math.max(-8.2 - b, 0, b - 9)); if (d > 5) continue; const k = (1 - sua(.4, 5, d)) * (1 - sua(.5, 1.3, Math.abs(h - PISO + .16))); h = h * (1 - k) + (PISO - .16) * k; continue; }
    const [r, z] = caminoCasa(c, x, y); if (r < 8 && z < h && !enViaI(x, y)) { const k = 1 - sua(1.9, 8, r); h = h * (1 - k) + z * k; } else if (r < 4.6 && !enViaI(x, y)) { const k = (1 - sua(1.9, 4.6, r)) * Math.max(1 - sua(1.9, 2.8, r), sua(.3, 4.5, Math.min(...D.viai.map(p => distSeg(x, y, p))))); h = h * (1 - k) + z * k; }
    if (!dentro(P, x, y)) continue; const d = distRec(c, ...loc(c, x, y)); if (d < 5) { const k = 1 - sua(.7, 5, d); h = h * (1 - k) + (c.piso - .15) * k; }
  } return h; };
const ocupa = (c, x, y, m = .35) => distRec(c, ...loc(c, x, y)) < m || (c.info.n === 16 ? distSeg(x, y, camino) < 2.7 : caminoCasa(c, x, y)[0] < 2);
// deja libre la vista hacia cada casa: nada alto entre la cámara y la fachada
const antePor = (x, y) => { const [a, b] = loc(POR, x, y); return a > 7 && a < 50 && Math.abs(b) < 21; };
const tapa = (x, y) => antePor(x, y) || INFO.some(({ n, casa: c }) => { if (n === 16) return false; const a = (c.az + 24 * c.esp) * Math.PI / 180, dx = x - c.cen[0], dy = y - c.cen[1], u = dx * Math.sin(a) + dy * Math.cos(a), v = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)); return u > 0 && u < c.R * 2.6 + 26 && v < c.R + 5 - u * .06; });
const lejosH = malla(new Int16Array(bytes(D.lejos.h).buffer), D.lejos.n, D.lejos.n, -D.lejos.r, -D.lejos.r, 2 * D.lejos.r / (D.lejos.n - 1), .1);
const POR = marco({ ...D.porteria, esp: 1 }), enPor = (x, y, m = 0) => { const [a, b] = loc(POR, x, y); return a > -5 - m && a < 8 + m && Math.abs(b) < 13.2 + m; };

/* ---------- render ---------- */
const R = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: movil, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio, movil ? 1.75 : 1.5)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1;
const E = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .15, 5200);
const cielo = new Sky(); cielo.scale.setScalar(4500); E.add(cielo);
// cielo de la mañana: azul despejado con nubes sueltas, como en las tomas del dron
const azul = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: V(0, 1, 0) }, k: { value: 0 }, osc: { value: 1 }, disco: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 s;uniform float k,osc,disco;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float b(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.07+3.1;a*=.5;}return s;}
void main(){vec3 q=normalize(d);float y=max(q.y,0.);vec3 c=mix(vec3(.62,.84,1.05),vec3(.10,.30,.72),pow(y,.52));vec2 u=q.xz/(y+.16);float k=smoothstep(.56,.76,b(u*1.25+7.))*smoothstep(.02,.16,y);c=mix(c,vec3(1.5,1.52,1.56)*(.78+.3*b(u*3.)),k*.9);float a=max(dot(normalize(q.xz+1e-4),normalize(s.xz+1e-4)),0.),g=max(dot(q,normalize(s)),0.);c=mix(c,mix(vec3(.95,.72,.55),vec3(1.7,.95,.42),a*a),k*exp(-y*4.5)*(.35+.6*a*a));c+=vec3(1.5,.95,.5)*pow(g,24.)*.35*k+vec3(3.,2.4,1.7)*(pow(g,900.)*.5+smoothstep(.99985,.99994,g)*3.)*disco;gl_FragColor=vec4(c*1.25*osc,1.);}` })); azul.scale.setScalar(4400); azul.frustumCulled = false; azul.visible = false; E.add(azul);
const sol = new THREE.DirectionalLight(0xffffff, 3); sol.castShadow = true; sol.shadow.mapSize.setScalar(movil ? 2048 : 4096); Object.assign(sol.shadow.camera, { left: -105, right: 105, top: 105, bottom: -105, near: 10, far: 420 }); sol.shadow.bias = -.0004; sol.shadow.normalBias = .06; sol.shadow.radius = 4; sol.shadow.autoUpdate = false; sol.shadow.needsUpdate = true; E.add(sol, sol.target);
const rebote = new THREE.HemisphereLight(0xe2e6df, 0x5a5c38, .5); E.add(rebote);
E.fog = new THREE.FogExp2(0xd9cdb4, .00075);
const pm = new THREE.PMREMGenerator(R);
const viento = { value: 0 };

/* ---------- texturas dibujadas aquí mismo ---------- */
const lienzo = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true, rep) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const pixeles = (w, h, f) => lienzo(w, h, (g) => { const m = g.createImageData(w, h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const c = f(i, j); m.data[k] = c[0]; m.data[k + 1] = c[1]; m.data[k + 2] = c[2]; m.data[k + 3] = 255; } g.putImageData(m, 0, 0); });
// madera, en listones verticales
const maderaT = tex(pixeles(512, 512, (i, j) => { const l = Math.floor(i / 64), e = i % 64, n = ruido(i * .35 + l * 31, j * .012 + l * 9), v = ruido(i * .06 + l * 13, j * .006 + l * 5), t = N[l * 77 & 65535] * .22 + .8, s = e < 3 ? .32 : 1; const k = (.78 + n * .26 + v * .12) * t * s; return [164 * k, 112 * k, 68 * k]; }), true, [1, 1]);
const maderaB = tex(pixeles(512, 512, (i, j) => { const e = i % 64, k = e < 3 ? 40 : 170 + 50 * ruido(i * .35, j * .012); return [k, k, k]; }), false, [1, 1]);
const pisoT = tex(pixeles(512, 512, (i, j) => { const l = Math.floor(i / 85.4), e = i % 85.4, jj = (j + l * 190) % 512, n = ruido(i * .25 + l * 31, jj * .01 + l * 9), k = (.84 + n * .2) * (.9 + N[(l * 91 + (jj > 256 ? 7 : 0)) & 65535] * .16) * (e < 1.4 || jj % 256 < 1.4 ? .62 : 1); return [200 * k, 168 * k, 128 * k]; }), true, [.42, .42]);
// piedra en hiladas irregulares
const piedraC = (() => { const w = 1024, h = 1024, B = [], C = []; const c = lienzo(w, h, g => { g.fillStyle = '#57524a'; g.fillRect(0, 0, w, h); let y = 0; while (y < h) { const a = Math.min(entre(38, 88), h - y); let x = 0; while (x < w) { const l = Math.min(entre(70, 230), w - x), t = entre(.74, 1.12), q = entre(-9, 9); g.fillStyle = `rgb(${(168 + q) * t | 0},${(156 + q * .6) * t | 0},${138 * t | 0})`; g.beginPath(); g.roundRect(x + 2.5, y + 2.5, l - 5, a - 5, 7); g.fill(); B.push([x, y, l, a]); x += l; } y += a; } const m = g.getImageData(0, 0, w, h); for (let k = 0; k < m.data.length; k += 4) { const i = (k / 4) % w, j = (k / 4 / w) | 0, n = .72 + fbm(i * .035, j * .035, 4) * .62; m.data[k] *= n; m.data[k + 1] *= n; m.data[k + 2] *= n; } g.putImageData(m, 0, 0); }); return c; })();
const piedraT = tex(piedraC, true, [.42, .42]), piedraB = tex(piedraC, false, [.42, .42]);
const conT = tex(pixeles(512, 512, (i, j) => { const k = .9 + fbm(i * .02, j * .02, 5) * .16 + (ruido(i * .6, j * .6) - .5) * .035; return [214 * k, 207 * k, 194 * k]; }), true, [.25, .25]);
progreso(34); await respiro();

/* mapa del suelo: A = lote hoy, B = con casa. 1 px = 0,14 m o menos */
const LADO = 300, PX = movil ? 2048 : 4096, k = PX / LADO, mx = x => (x + 150) * k, my = y => (125 - y) * k;
const traza = (g, P, cierra = true) => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(mx(p[0]), my(p[1])) : g.moveTo(mx(p[0]), my(p[1]))); if (cierra) g.closePath(); };
const enLote0 = (x, y) => D.lotes.some(P => dentro(P, x, y)) && plano(x, y) < .4;
const enVerde = (x, y) => D.verde.some(p => dentro(p, x, y));
const camino = [[-30.9, -36.9], [-29.7, -36.4], [-25, -33.6], [-19, -29.6], [-12, -25.4], [-5, -20.8], [1, -17.6]];
const orilla = paso => { const L = [], R = D.calz; let ar = 0; for (let i = 0; i < R.length - 1; i++) ar += R[i][0] * R[i + 1][1] - R[i + 1][0] * R[i][1]; const sg = ar > 0 ? 1 : -1; let s = 0; for (let i = 0; i < R.length - 1; i++) { const [a, b] = R[i], [c, d] = R[i + 1], l = Math.hypot(c - a, d - b); if (!l) continue; const n = [-(d - b) / l * sg, (c - a) / l * sg]; for (; s < l; s += paso) L.push([[a + (c - a) * s / l, b + (d - b) * s / l], n]); s -= l; } return L; };   // n apunta a la calzada
function suelo(casa) {
  return lienzo(PX, PX, g => {
    g.fillStyle = '#6d7f41'; g.fillRect(0, 0, PX, PX);
    const manchas = (n, cs, r0, r1, a, f) => { for (let i = 0; i < n; i++) { const x = entre(-150, 150), y = entre(-175, 125); if (f && !f(x, y)) continue; const r = entre(r0, r1) * k, G = g.createRadialGradient(mx(x), my(y), 0, mx(x), my(y), r), c = cs[az() * cs.length | 0]; G.addColorStop(0, `rgba(${c},${a})`); G.addColorStop(1, `rgba(${c},0)`); g.fillStyle = G; g.fillRect(mx(x) - r, my(y) - r, 2 * r, 2 * r); } };
    manchas(1700, ['112,132,64', '92,114,50', '132,136,78', '82,102,46'], 2, 11, .5);
    manchas(5000, ['126,122,80', '96,112,54', '112,104,72'], .3, 1.6, .4, enLote0);                         // talud: pasto corto, a parches
    // terrazas de los lotes: tierra pareja con pasto que apenas prende
    const tm = lienzo(D.nx, D.ny, q => { const m = q.createImageData(D.nx, D.ny); for (let j = 0; j < D.ny; j++) for (let i = 0; i < D.nx; i++) { const a = D.ter[j * D.nx + i], o = ((D.ny - 1 - j) * D.nx + i) * 4, x = D.x0 + i * D.paso, y = D.y0 + j * D.paso; m.data[o] = 143; m.data[o + 1] = 127; m.data[o + 2] = 111; m.data[o + 3] = casa ? 0 : Math.min(255, a * (.82 + .3 * ruido(x * .7, y * .7))); } q.putImageData(m, 0, 0); });
    g.imageSmoothingEnabled = true; g.drawImage(tm, mx(D.x0), my(Y1n), (X1 - D.x0) * k, (Y1n - D.y0) * k);
    const enPl = (x, y) => !casa && plano(x, y) > .75;
    manchas(5200, ['124,108,94', '158,143,126', '132,118,102', '116,118,82', '112,120,76'], .5, 4, .34, enPl);
    // cárcavas claras que deja la lluvia sobre la tierra
    g.lineCap = 'round'; for (let i = 0, n = 0; i < 6000 && n < 330; i++) { let x = entre(-130, 120), y = entre(-125, 78); if (!enPl(x, y)) continue; n++; let a = az() * 6.28, w = entre(.06, .24); for (let j = 0; j < 26 && enPl(x, y); j++) { a += entre(-.28, .28); const X = x + Math.cos(a) * .6, Y = y + Math.sin(a) * .6; g.strokeStyle = `rgba(205,190,168,${entre(.16, .46)})`; g.lineWidth = w * (1 - j / 30) * k; g.beginPath(); g.moveTo(mx(x), my(y)); g.lineTo(mx(X), my(Y)); g.stroke(); x = X; y = Y; } }
    // zanja oscura entre lotes, como está en el terreno
    g.lineJoin = 'round'; casa || D.lotes.forEach(P => { traza(g, P); g.strokeStyle = 'rgba(78,62,48,.34)'; g.lineWidth = .7 * k; g.stroke(); });
    if (casa) { D.lotes.forEach(P => { g.save(); traza(g, P); g.clip(); g.fillStyle = 'rgba(92,112,57,.86)'; g.fillRect(0, 0, PX, PX); g.restore(); }); manchas(9000, ['88,112,50', '76,98,42', '104,122,60'], 1, 5, .36, (x, y) => D.lotes.some(P => dentro(P, x, y))); }
    traza(g, D.bajo); g.save(); g.filter = `blur(${1.4 * k | 0}px)`; g.fillStyle = 'rgba(84,112,44,.9)'; g.fill(); g.restore();
    // vía veredal y vía interna: afirmado gris, con la franja de tierra roja al borde
    const anillo = (L, H, fn) => { g.beginPath(); [...L, ...H].forEach(P => P.forEach((p, i) => i ? g.lineTo(mx(p[0]), my(p[1])) : g.moveTo(mx(p[0]), my(p[1])))); fn(); };
    D.via.forEach(([e, h]) => anillo([e], h, () => { g.fillStyle = '#6a6866'; g.fill('evenodd'); }));
    // urbanismo terminado (corte del plano v24): calzada pavimentada de 6 m y andenes en concreto de 1,25 m
    anillo(D.viai, D.viah, () => { g.strokeStyle = 'rgba(92,112,56,.9)'; g.lineWidth = 1.6 * k; g.stroke(); g.fillStyle = '#b9b3a6'; g.fill('evenodd'); });
    g.strokeStyle = 'rgba(104,98,88,.55)'; g.lineWidth = .05 * k; orilla(1.25).forEach(([p, n]) => { g.beginPath(); g.moveTo(mx(p[0]), my(p[1])); g.lineTo(mx(p[0] - n[0] * 1.22), my(p[1] - n[1] * 1.22)); g.stroke(); });
    anillo([D.calz], D.calzh, () => { g.fillStyle = '#7c6c5e'; g.fill('evenodd'); });
    manchas(1300, ['140,124,108', '104,90,78'], .6, 3.4, .22, (x, y) => dentro(D.calz, x, y));
    // acceso al lote 16 por el ramal
    g.lineCap = 'butt'; const cam_ = (c, w) => { traza(g, camino, false); g.strokeStyle = c; g.lineWidth = w * k; g.stroke(); };
    if (casa) { const grava = (L, n) => { g.save(); g.globalCompositeOperation = 'multiply'; for (let i = 0; i < n; i++) { const s = az() * (L.length - 1), a = s | 0, t = s - a, x = L[a][0] * (1 - t) + L[a + 1][0] * t + entre(-1.7, 1.7), y = L[a][1] * (1 - t) + L[a + 1][1] * t + entre(-1.7, 1.7); g.fillStyle = `rgba(150,138,118,${entre(.1, .3)})`; g.fillRect(mx(x), my(y), .24 * k, .24 * k); } g.restore(); };
      cam_('#8b8171', 4.7); cam_('#b3a893', 4.3); traza(g, [glo(C16, -.8, .5), glo(C16, -8.2, .5), glo(C16, -8.2, 7.6), glo(C16, -.8, 7.6)]); g.fillStyle = '#b3a893'; g.fill(); grava(camino, 700);
      INFO.forEach(({ n, casa: c }) => { if (n === 16) return; g.lineCap = 'butt'; for (const [q, w] of [['#8b8171', 3.9], ['#b3a893', 3.5]]) { traza(g, c.camino, false); g.strokeStyle = q; g.lineWidth = w * k; g.stroke(); }
        const [a, b, d] = c.gar, m = 3.3, R = d === 'b' ? [[a, b - m], [a, b + m], [a - 5.6, b + m], [a - 5.6, b - m]] : d === 'f' ? [[a, b - m], [a, b + m], [a + 5.6, b + m], [a + 5.6, b - m]] : [[a - m, b], [a + m, b], [a + m, b - 5.6], [a - m, b - 5.6]]; traza(g, R.map(p => glo(c, ...p))); g.fillStyle = '#b3a893'; g.fill(); grava(c.camino, 420); }); }
    const m = g.getImageData(0, 0, PX, PX), d = m.data; for (let q = 0; q < d.length; q += 4) { const n = .86 + N[(q * 2654435761 >>> 8) & 65535] * .28; d[q] *= n; d[q + 1] *= n; d[q + 2] *= n; } g.putImageData(m, 0, 0);
  });
}
const mapaA = tex(suelo(false)); progreso(48); await respiro(); const mapaB = tex(suelo(true)); progreso(60); await respiro();
const uCasa = { value: 0 }, uAlto = { value: 0 };
const satT = await new THREE.TextureLoader().loadAsync('datos/localizacion.jpg'); satT.colorSpace = THREE.SRGBColorSpace; satT.anisotropy = 4; const SG = 1.75, BORDE = `min(min(vW.x-(${D.x0.toFixed(1)}),${X1.toFixed(1)}-vW.x),min(-vW.z-(${D.y0.toFixed(1)}),${Y1n.toFixed(1)}+vW.z))`;
// adoquín de 10 x 20 cm en espina de pescado, a tamaño real: 16 x 16 módulos = 1,60 m
const adoquinT = tex(pixeles(1024, 1024, (i, j) => { const a = i >> 6, b = j >> 6, m = ((a - b) % 4 + 4) % 4, u = i & 63, v = j & 63, A = m === 1 ? (a + 15) & 15 : a, B = m === 2 ? (b + 15) & 15 : b, hor = m < 2, x = hor ? u + (m === 1 ? 64 : 0) : u, y = hor ? v : v + (m === 2 ? 64 : 0), W = hor ? 128 : 64, H = hor ? 64 : 128, d = Math.min(x, y, W - 1 - x, H - 1 - y), t = .86 + N[(A * 37 + B * 911 + 13) & 65535] * .26, q = .95 + ruido(i * .5, j * .5) * .1, c = d < 2.5 ? .42 : d < 5 ? .82 : 1, w = N[(A * 71 + B * 313) & 65535] * 7; return [(164 + w) * t * q * c, 138 * t * q * c, (118 - w) * t * q * c]; }), false, [1, 1]);
const calzadaT = tex(lienzo(2048, 2048, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.fillStyle = '#fff'; g.beginPath(); const e = 2048 / LADO; [D.calz, ...D.calzh].forEach(P => P.forEach((p, i) => i ? g.lineTo((p[0] + 150) * e, (125 - p[1]) * e) : g.moveTo((p[0] + 150) * e, (125 - p[1]) * e))); g.fill('evenodd'); }), false);
const detalle = tex(pixeles(512, 512, (i, j) => { const f = (s, o) => { const a = i / 512, w = x => ruido(x * s, j / 512 * s + o); return w(a) * (1 - a) + w(a - 1 + 256 / s) * a; }; const q = 128 + (f(64, 3) - .5) * 120 + (f(180, 9) - .5) * 110; return [q, q, q]; }), false, [1, 1]);
const matSuelo = (lejos) => { const m = new THREE.MeshStandardMaterial({ map: mapaA, roughness: .97, envMapIntensity: .55 }); m.onBeforeCompile = s => { s.uniforms.mB = { value: mapaB }; s.uniforms.mD = { value: detalle }; s.uniforms.uC = uCasa; s.uniforms.mA = { value: adoquinT }; s.uniforms.mV = { value: calzadaT }; s.uniforms.mS = { value: satT }; s.uniforms.uA = uAlto; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${lejos ? 'attribute float bq;varying float vB;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;'+(lejos?'vB=bq;':'')+'');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D mB,mD,mA,mV,mS;uniform float uC,uA;' + (lejos ? 'varying float vB;' : '')).replace('#include <map_fragment>', `vec4 a_=texture2D(map,vMapUv),b_=texture2D(mB,vMapUv);vec3 q_=mix(a_.rgb,b_.rgb,uC);
  float d1=texture2D(mD,vW.xz*.42).r,d2=texture2D(mD,vW.xz*.061).r,d3=texture2D(mD,vW.xz*.0045).r;
  ${lejos ? '' : 'float st=1.-smoothstep(.62,.82,abs(normalize(cross(dFdx(vW),dFdy(vW))).y));vec2 tl=vec2(vW.x+vW.z,vW.y*1.3);float e1=texture2D(mD,tl*.42).r,e2=texture2D(mD,tl*.13).r;d1=mix(d1,e1,st);d2=mix(d2,e2,st);q_=mix(q_,mix(vec3(.052,.088,.022),vec3(.115,.16,.042),smoothstep(.3,.7,e2)),st*(1.-smoothstep(.4,.62,(q_.g-q_.b)/max(q_.g,.001))));q_=mix(mix(vec3(.105,.155,.035),vec3(.155,.19,.052),smoothstep(.2,.8,d3)),q_,smoothstep(1.,16.,' + BORDE + '+(d2-.5)*8.));'}
  ${lejos ? 'q_=mix(vec3(.105,.155,.035),vec3(.155,.19,.052),smoothstep(.2,.8,d3));q_=mix(q_,vec3(.030,.052,.018),smoothstep(-.02,.035,vB+(d2-.5)*.08));' : ''}
  float av=${lejos ? '0.' : 'texture2D(mV,vMapUv).r'};q_*=mix(vec3(1.),texture2D(mA,vW.xz/1.6).rgb*1.5,av);q_*=mix(1.,d1*2.,mix(.55,.1,av))*mix(1.,d2*2.,mix(.45,.22,av));diffuseColor.rgb*=q_;`); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight=mix(outgoingLight,texture2D(mS,vec2(vW.x,-vW.z)/18000.+.5).rgb*${SG.toFixed(2)},uA${lejos ? '' : '*(1.-smoothstep(1.,22.,' + BORDE + '))'});\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'suelo' + lejos; return m; };

/* mallas del terreno */
const pB = (x, y) => { const a = Math.atan2(x + 20, y + 25) * 180 / Math.PI, r = Math.hypot(x + 20, y + 25), g = (a + 360) % 360, s = sua(95, 150, g) * (1 - sua(285, 325, g)); return .16 + .62 * s + .32 * sua(500, 1300, r) * sua(38, 95, altura(x, y)); };
const selva = (x, y) => .17 + pB(x, y) * .47 - fbm(x * .0075 + 7, y * .0075, 4);   // > 0: bosque

const paso = movil ? 1 : .5, nx = Math.round((X1 - D.x0) / paso), ny = Math.round((Y1n - D.y0) / paso);
const gt = new THREE.PlaneGeometry(1, 1, nx, ny), pt = gt.attributes.position, uvt = gt.attributes.uv, hA = new Float32Array(pt.count), hB = new Float32Array(pt.count);
for (let i = 0; i < pt.count; i++) { const x = D.x0 + (pt.getX(i) + .5) * (X1 - D.x0), y = D.y0 + (pt.getY(i) + .5) * (Y1n - D.y0); hA[i] = altura(x, y); hB[i] = conCasa(x, y); pt.setXYZ(i, x, hA[i], -y); uvt.setXY(i, (x + 150) / LADO, 1 - (125 - y) / LADO); }
gt.computeVertexNormals(); const tierra = new THREE.Mesh(gt, matSuelo(false)); tierra.receiveShadow = tierra.castShadow = true; E.add(tierra);
{ const n = movil ? 180 : 300, G = new THREE.PlaneGeometry(1, 1, n, n), p = G.attributes.position, bq = new Float32Array(p.count), esc = t => Math.sign(t) * (Math.abs(t) * .22 + .78 * Math.pow(Math.abs(t), 2.6)) * 2300; for (let i = 0; i < p.count; i++) { const x = esc(p.getX(i) * 2), y = esc(p.getY(i) * 2) - 25; const mg = movil ? 13 : 8, den = x > D.x0 + mg && x < X1 - mg && y > D.y0 + mg && y < Y1n - mg; p.setXYZ(i, x, altura(x, y) - (den ? 9 : .25), -y); bq[i] = selva(x, y); } G.setAttribute('bq', new THREE.BufferAttribute(bq, 1)); G.computeVertexNormals(); const m = new THREE.Mesh(G, matSuelo(true)); m.receiveShadow = true; E.add(m); }
progreso(68); await respiro();

// relieve de 18 km con imagen satelital, solo para la toma de localización
const remoto = (() => { const n = 180, G = new THREE.PlaneGeometry(1, 1, n, n), p = G.attributes.position, u = G.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 18000, y = p.getY(i) * 18000, d = Math.max(Math.abs(x), Math.abs(y + 25)); p.setXYZ(i, x, lejosH(x, y) - (d < 2250 ? 130 : 0), -y); u.setXY(i, x / 18000 + .5, y / 18000 + .5); } const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ map: satT, color: new THREE.Color(SG, SG, SG), fog: false })); m.visible = false; E.add(m); return m; })();
/* ---------- árboles ---------- */
const hojaT = tex(lienzo(256, 256, g => { for (let i = 0; i < 620; i++) { const a = az() * 6.28, r = Math.sqrt(az()) * (92 + 24 * Math.sin(a * 5)), l = entre(.5, 1.25); g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(az() * 6.28); g.fillStyle = `rgb(${entre(120, 176) * l | 0},${entre(142, 190) * l | 0},${entre(78, 112) * l | 0})`; g.beginPath(); g.ellipse(0, 0, entre(4, 7.5), entre(1.8, 3.2), 0, 0, 6.3); g.fill(); g.restore(); } }));
const pinoT = tex(lienzo(256, 256, g => { g.lineCap = 'round'; for (let r = 0; r < 34; r++) { const y = 10 + r * 7, w = 20 + r * 3.1; for (let s = -1; s <= 1; s += 2) for (let q = 0; q < 16; q++) { const l = entre(.5, 1.12); g.strokeStyle = `rgb(${100 * l | 0},${132 * l | 0},${88 * l | 0})`; g.lineWidth = entre(1.2, 2.6); g.beginPath(); const x = 128 + s * w * q / 16; g.moveTo(x, y + q * .6); g.lineTo(x + s * entre(4, 13), y + entre(4, 16)); g.stroke(); } } }));
const tarjeta = (w, h, c, giro, normal) => { const g = new THREE.PlaneGeometry(w, h); g.rotateX(giro[0]); g.rotateY(giro[1]); g.translate(c.x, c.y, c.z); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const q = normal.clone(); n.setXYZ(i, q.x, q.y, q.z); } return g; };
function copa(tipo) {
  const L = [];
  if (tipo[0] === 'h') { const y0 = tipo === 'helecho' ? .68 : .06, n = tipo === 'helecho' ? 17 : 11; for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(.2, 1, 1, 6), p = g.attributes.position, q = g.attributes.normal, a = i * 2.399, l = entre(.42, .58), up = entre(.2, .42); for (let k = 0; k < p.count; k++) { const t = p.getY(k) + .5, x = p.getX(k), R1 = t * l; p.setXYZ(k, Math.cos(a) * R1 - Math.sin(a) * x, y0 + up * t - (up + .14) * t * t, Math.sin(a) * R1 + Math.cos(a) * x); q.setXYZ(k, Math.cos(a) * .35, .93, Math.sin(a) * .35); } L.push(g); } }
  else if (tipo === 'pinol') { for (let i = 0; i < 7; i++) { const t = i / 6, w = (1 - t) * .5 + .1; L.push(tarjeta(w, .3, V(0, .14 + t * .74, 0), [0, i * 1.1], V(Math.cos(i * 2.2), .45, Math.sin(i * 2.2)).normalize())); } }
  else if (tipo === 'pino') { for (let i = 0; i < 26; i++) { const t = i / 25, r = (1 - t) * .19 + .025, a = i * 2.4, c = V(Math.cos(a) * r * .55, .16 + t * .8, Math.sin(a) * r * .55); L.push(tarjeta(r * 2.5, .2, c, [-.35, a + 1.57], V(Math.cos(a), .55, Math.sin(a)).normalize())); L.push(tarjeta(r * 2.3, .2, c, [-.35, a + .3], V(Math.cos(a + .8), .55, Math.sin(a + .8)).normalize())); } }
  else { const n = tipo === 'arbusto' ? 34 : tipo === 'lejos' ? 12 : tipo === 'medio' ? 44 : movil ? 60 : 130, B = []; for (let i = 0; i < 6; i++) B.push([entre(-.2, .2), tipo === 'arbusto' ? entre(.25, .5) : entre(.4, .84), entre(-.24, .24), entre(.16, .25)]); for (let i = 0; i < n; i++) { const b = B[i % 6], q = V(entre(-1, 1), entre(-.8, 1), entre(-1, 1)).normalize(), r = b[3] * entre(.6, 1), c = V(b[0] + q.x * r, b[1] + q.y * r * .85, b[2] + q.z * r), s = entre(.2, .32) * (tipo === 'lejos' ? 1.75 : tipo === 'medio' ? 1.4 : 1); L.push(tarjeta(s, s, c, [entre(-1.2, .5), az() * 6.28], V(c.x * 2.2 + q.x * .5, (c.y - .45) * 1.6 + q.y * .4 + .3, c.z * 2.2 + q.z * .5).normalize())); } }
  return mergeGeometries(L);
}
const matHoja = (t, c, amp, lejos) => { const m = lejos ? new THREE.MeshLambertMaterial({ map: t, alphaTest: .3, side: THREE.DoubleSide, color: c }) : new THREE.MeshStandardMaterial({ map: t, alphaTest: .42, side: THREE.DoubleSide, roughness: 1, color: c, envMapIntensity: .45 }); if (lejos) m.color.setRGB(1.08, 1.02, 1.75); m.customProgramCacheKey = () => 'hoja' + !!lejos + amp; m.onBeforeCompile = s => { s.uniforms.vt = viento; s.vertexShader = 'uniform float vt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip=instanceMatrix[3].xyz;float fv=sin(vt*1.1+ip.x*.3+ip.z*.2)+.5*sin(vt*2.7+ip.x+position.x*9.);transformed.x+=fv*${amp}*position.y;transformed.z+=fv*${amp}*.6*position.y;\n#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);'); }; return m; };
const troncoM = new THREE.MeshStandardMaterial({ color: 0x5a4c3d, roughness: 1 }), M4 = new THREE.Matrix4(), cua = new THREE.Quaternion(), Y1 = V(0, 1, 0), col = new THREE.Color();
function siembra(tipo, puntos, mat, conTronco = true, sombra = true, padre = E, plata = false) {
  const m = new THREE.InstancedMesh(copa(tipo), mat, puntos.length), t = conTronco && new THREE.InstancedMesh(new THREE.CylinderGeometry(.008, .017, .72, 6).translate(0, .33, 0), troncoM, puntos.length);
  puntos.forEach((p, i) => { cua.setFromAxisAngle(Y1, p.a ?? i); M4.compose(V(p.x, p.h - .15, -p.y), cua, V(p.s * p.w, p.s, p.s * p.w)); m.setMatrixAt(i, M4); m.setColorAt(i, plata ? col.setHSL(.2, .06, entre(.72, .95)) : col.setHSL(.205 + entre(-.045, .045), entre(.14, .32), entre(.25, .45))); if (t) { M4.compose(V(p.x, p.h - .15, -p.y), cua, V(p.s, p.s, p.s)); t.setMatrixAt(i, M4); } });
  m.castShadow = sombra; m.receiveShadow = true; m.frustumCulled = false; padre.add(m); if (t) { t.castShadow = sombra; t.frustumCulled = false; padre.add(t); } return m;
}
const enVia = (x, y) => D.via.some(([e]) => dentro(e, x, y)), enLote = (x, y) => D.lotes.some(P => dentro(P, x, y)), cano = D.cano;
const anchos = [], pinos = [], matas = [];
const pone = (L, x, y, s, w = 1) => L.push({ x, y, h: altura(x, y), s, w, a: az() * 6.28 });
// bosque donde está en las tomas del dron: la loma del sur y el occidente; al norte y al oriente, potreros con árboles sueltos
const lejosL = [], lejosP = [], yarumo = [];
const junto = (x, y, m) => D.lotes.some(P => distSeg(x, y, P) < m);
for (let i = 0; i < (movil ? 5000 : 9000); i++) { const x = entre(-150, 150), y = entre(-170, 119); if (plano(x, y) > .02 || enViaI(x, y) || junto(x, y, 1.6) || enPor(x, y, 3) || tapa(x, y) || INFO.some(i => Math.hypot(x - i.casa.cen[0], y - i.casa.cen[1]) < i.casa.R + 6 && ocupa(i.casa, x, y, 5))) continue; const lo = enLote(x, y), sur = y < -62 && altura(x, y) > 29.5; if (lo ? !sur : enVia(x, y)) continue; const p = sur ? 1 : pB(x, y), n = fbm(x * .028 + 3, y * .028, 3); if (n > .16 + .5 * p + (sur ? .4 : 0) || !sur && az() > .55) continue; const q = az(); q < (sur && altura(x, y) > 38 ? .4 : .1) ? pone(pinos, x, y, entre(11, 19), 1.3) : q < .13 ? pone(yarumo, x, y, entre(7, 11), 1.2) : pone(anchos, x, y, entre(7, 14), entre(.9, 1.35)); if (az() < .5) pone(matas, x + entre(-3, 3), y + entre(-3, 3), entre(1.5, 3.4), 1.5); }
for (let i = 0; i < (movil ? 16000 : 42000); i++) { const a = az() * 6.28, r = 130 + Math.pow(az(), 1.45) * 1500, x = Math.cos(a) * r, y = Math.sin(a) * r - 25; if (x > -150 && x < 150 && y > -170 && y < 120) continue; if (selva(x, y) < 0) continue; const c = r > 520 ? 1.45 : 1; az() < .14 ? pone(lejosP, x, y, entre(12, 21) * c, 1.25) : pone(lejosL, x, y, entre(9, 15) * c, 1.45); }
for (let i = 0; i < 520; i++) { const L = cano[az() * cano.length | 0], p = L[az() * L.length | 0], x = p[0] + entre(-6, 6), y = p[1] + entre(-6, 6); if (enVia(x, y) || enLote(x, y) || enPor(x, y, 3) || antePor(x, y) || plano(x, y) > .02) continue; az() < .3 && Math.hypot(x + 26, y - 18) > 24 ? pone(anchos, x, y, entre(6, 12), 1) : pone(matas, x, y, entre(1, 2.4), 1.5); }
const reserva = (x, y) => dentro(D.bajo, x, y) && dentro(D.l16, x, y);
/* ---------- paisajismo de la reserva: solo plantas y piedra natural (está dentro de los 20 m del nacimiento) ---------- */
const nac = D.nac, dNac = (x, y) => Math.hypot(x - nac[0], y - nac[1]), dTer = (x, y) => Math.hypot(x + 9, y);
const riega = (n, f, dst, s0, s1, w = 1) => { for (let i = 0, k = 0; i < n * 60 && k < n; i++) { const x = entre(-36, -5), y = entre(-42, 15); if (!reserva(x, y) || distSeg(x, y, D.l16) < .7 || !f(x, y)) continue; pone(dst, x, y, entre(s0, s1), w); k++; } };
const ponT = (dst, L, s0, s1, w = 1) => L.forEach(([x, y]) => dentro(D.l16, x, y) && pone(dst, x, y, entre(s0, s1), w));
const nativos = [], sieteC = [], yarumoR = [], helA = [], helB = [], horte = [], agap = [], amarillas = [], rocas = [];
ponT(nativos, [[-29, -24], [-26, -29], [-30, -13], [-19, -24.5]], 7, 9.5, 1);
ponT(yarumoR, [[-27.5, -8.5], [-24.5, -15], [-28, -19], [-22.5, -27]], 7, 9.5, 1.05);
ponT(sieteC, [[-22, -4], [-24, -9.5], [-17.5, -9], [-15.5, -19], [-20.5, -22.5], [-19, -14]], 4.2, 6, 1.25);
riega(movil ? 8 : 12, (x, y) => { const d = dNac(x, y); return d > 2 && d < 9; }, helA, 2.6, 4.2, 1);
riega(movil ? 70 : 150, (x, y) => dNac(x, y) < 10 && az() > dNac(x, y) / 13, helB, .9, 1.7, 1);
riega(60, (x, y) => dNac(x, y) < 11 && dTer(x, y) > 9, matas, .8, 2, 1.5);
riega(movil ? 34 : 60, (x, y) => dTer(x, y) < 12.5 && dTer(x, y) > 4.5 && fbm(x * .35, y * .35, 2) > .5, horte, .8, 1.25, 1.45);
riega(movil ? 90 : 170, (x, y) => dTer(x, y) < 14 && dTer(x, y) > 3 && fbm(x * .3 + 9, y * .3, 2) > .47, agap, .7, 1.05);
riega(movil ? 260 : 620, (x, y) => distSeg(x, y, D.l16) < 5.5 && x < -12 && fbm(x * .2 + 4, y * .2 + 2, 2) > .38, amarillas, .4, .75);
riega(movil ? 14 : 26, (x, y) => dNac(x, y) < 12 && dNac(x, y) > 1.5, rocas, .35, 1.25);
const florT = (c, n, r) => tex(lienzo(256, 256, g => { g.drawImage(hojaT.image, 0, 0); for (let i = 0; i < n; i++) { const a = az() * 6.28, q = Math.sqrt(az()) * 100, l = entre(.78, 1.12); g.fillStyle = `rgb(${c[0] * l | 0},${c[1] * l | 0},${c[2] * l | 0})`; for (let j = 0; j < 5; j++) { g.beginPath(); g.ellipse(128 + Math.cos(a) * q + Math.cos(j * 1.257 + i) * r * .7, 128 + Math.sin(a) * q + Math.sin(j * 1.257 + i) * r * .7, r, r * .62, j * 1.257 + i, 0, 6.3); g.fill(); } } }));
const frondaT = tex(lienzo(64, 256, g => { g.strokeStyle = 'rgb(96,104,52)'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 256); g.lineTo(32, 0); g.stroke(); for (let y = 4; y < 252; y += 5) { const w = 29 * Math.sin(Math.min(1, y / 105) * 1.57), l = entre(.8, 1.12); g.strokeStyle = `rgb(${112 * l | 0},${146 * l | 0},${66 * l | 0})`; g.lineWidth = 3.6; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(32, y); g.lineTo(32 + k * w, y - 9 + w * .12); g.stroke(); } } }));
const tallosT = (c, bola) => tex(lienzo(128, 128, g => { for (let i = 0; i < 26; i++) { const x = entre(30, 98), l = entre(.7, 1.1); g.strokeStyle = `rgb(${86 * l | 0},${122 * l | 0},${54 * l | 0})`; g.lineWidth = bola ? 4 : 2; g.beginPath(); g.moveTo(x * .4 + 38, 128); g.quadraticCurveTo(x, 78, x + (x - 64) * .8, entre(62, 92)); g.stroke(); } for (let i = 0; i < (bola ? 4 : 9); i++) { const x = entre(16, 112), y = entre(12, bola ? 34 : 62); g.strokeStyle = 'rgb(96,128,62)'; g.lineWidth = 2; g.beginPath(); g.moveTo(64 + (x - 64) * .4, 128); g.lineTo(x, y); g.stroke(); if (bola) for (let k = 0; k < 34; k++) { const a = az() * 6.28, q = Math.sqrt(az()) * 12, l = entre(.8, 1.15); g.fillStyle = `rgb(${c[0] * l | 0},${c[1] * l | 0},${c[2] * l | 0})`; g.beginPath(); g.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, 2.7, 0, 7); g.fill(); } else { g.fillStyle = `rgb(${c})`; for (let k = 0; k < 8; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * .785) * 4, y + Math.sin(k * .785) * 4, 4.4, 2.2, k * .785, 0, 7); g.fill(); } g.fillStyle = 'rgb(196,132,20)'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); } } }));
const cruz = mergeGeometries([0, 1.05, 2.1].map(a => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); g.rotateY(a); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; }));
const flores = (P, T, w, amp, padre = E) => { const m = new THREE.InstancedMesh(cruz, matHoja(T, 0xffffff, amp), P.length); P.forEach((p, i) => { cua.setFromAxisAngle(Y1, p.a); M4.compose(V(p.x, p.h - .04, -p.y), cua, V(p.s * w, p.s, p.s * w)); m.setMatrixAt(i, M4); m.setColorAt(i, col.setScalar(entre(.75, 1))); }); m.receiveShadow = true; m.frustumCulled = false; padre.add(m); };
{
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = .78 + .42 * fbm(v.x * 1.6 + 5, v.y * 1.6 + v.z * 1.3 + 5, 3); p.setXYZ(i, v.x * k, v.y * k * .72, v.z * k); } g.computeVertexNormals();
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), rocas.length);
  rocas.forEach((q, i) => { cua.setFromAxisAngle(Y1, q.a); M4.compose(V(q.x, q.h + q.s * .12, -q.y), cua, V(q.s, q.s * .8, q.s * .85)); m.setMatrixAt(i, M4); m.setColorAt(i, col.set(az() < .4 ? 0x7d8068 : 0x8f8a7e)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; E.add(m);
}
const hojaM = matHoja(hojaT, 0xffffff, .008), pinoM = matHoja(pinoT, 0xd6d9b4, .005);
const bosqueLejos = []; let cercanos = null; const arboles = (cx, cy) => { if (cercanos) { cercanos.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); cercanos.removeFromParent(); } cercanos = new THREE.Group(); E.add(cercanos); const c = p => Math.hypot(p.x - cx, p.y - cy) < 62; semilla = 99; siembra('ancho', anchos.filter(c), hojaM, true, true, cercanos); siembra('medio', anchos.filter(p => !c(p)), hojaM, true, true, cercanos); }; siembra('pino', pinos, pinoM); bosqueLejos.push(siembra('lejos', lejosL, matHoja(hojaT, 0xc4cc9a, .003, true), false, false), siembra('pinol', lejosP, matHoja(pinoT, 0xb9c48f, .004, true), false, false)); siembra('medio', yarumo, matHoja(hojaT, 0xffffff, .008), true, true, E, true); siembra('arbusto', matas, hojaM, false);
siembra('ancho', nativos, hojaM); siembra('medio', yarumoR, matHoja(hojaT, 0xffffff, .008), true, true, E, true); siembra('ancho', sieteC, matHoja(florT([142, 78, 150], 26, 7), 0xffffff, .008), true, true, E, true);
{ const fm = matHoja(frondaT, 0xffffff, .02); siembra('helecho', helA, fm, true, true, E, true); siembra('hbajo', helB, fm, false, true, E, true); }
siembra('arbusto', horte, matHoja(florT([158, 170, 202], 30, 9), 0xffffff, .008), false, true, E, true); flores(agap, tallosT([146, 138, 190], true), 1, .06); flores(amarillas, tallosT([222, 190, 70], false), 1.5, .09);
progreso(80); await respiro();

/* ---------- pasto ---------- */
const pastoT = tex(lienzo(128, 128, g => { for (let i = 0; i < 46; i++) { const x = entre(16, 112), h = entre(50, 122), l = entre(.72, 1.15); g.strokeStyle = `rgb(${150 * l | 0},${176 * l | 0},${88 * l | 0})`; g.lineWidth = entre(1.6, 3.4); g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + entre(-6, 6), 128 - h * .6, x + entre(-20, 20), 128 - h); g.stroke(); } }));
const mataP = mergeGeometries([0, 1.05, 2.1].map(a => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0); g.rotateY(a); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; }));
const pastoM = matHoja(pastoT, 0xffffff, .09);
const pf = movil ? .35 : 1; let pcx = -6, pcy = -5;
function pasto(n, f, h0, h1, tono, alt) { const m = new THREE.InstancedMesh(mataP, pastoM, n); m.receiveShadow = true; m.frustumCulled = false; E.add(m); m.riega = () => { let i = 0, g = 0; while (i < n && g++ < n * 9) { const x = pcx + entre(-78, 78), y = pcy + entre(-78, 78); if (az() < sua(24, 68, Math.hypot(x - pcx, y - pcy)) || !f(x, y)) continue; cua.setFromAxisAngle(Y1, az() * 6.28); const s = entre(h0, h1); M4.compose(V(x, alt(x, y) - .03, -y), cua, V(s * 1.7, s, s * 1.7)); m.setMatrixAt(i, M4); m.setColorAt(i, col.setHSL(tono + entre(-.03, .02), entre(.12, .28), entre(.36, .56))); i++; } m.count = i; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }; return m; }
const lotDe = (x, y) => INFO.find(i => dentro(i.P, x, y));
const pastoFuera = pasto(60000 * pf | 0, (x, y) => !enVia(x, y) && !enPor(x, y) && !enLote(x, y), .08, .2, .205, altura);
const pastoHoy = pasto(26000 * pf | 0, (x, y) => { const L = lotDe(x, y); return L && !enVia(x, y) && (plano(x, y) < .15 || fbm(x * .25, y * .25, 3) > .56 && az() < .3); }, .08, .22, .2, altura);
const pastoCasa = pasto(70000 * pf | 0, (x, y) => { const L = lotDe(x, y); return L && !enVia(x, y) && !ocupa(L.casa, x, y); }, .07, .17, .235, conCasa);
let acercado = ''; function acerca(x, y) { if (acercado === x + ',' + y) return; acercado = x + ',' + y; pcx = x; pcy = y; semilla = 77; [pastoFuera, pastoHoy, pastoCasa].forEach(m => m.riega()); arboles(x, y); sol.shadow.needsUpdate = true; }

/* ---------- bordillo de concreto y letreros de los lotes ---------- */
{ const pos = [], idx = []; [D.calz, ...D.calzh].forEach(P0 => { const P = []; for (let i = 0; i < P0.length - 1; i++) { const [a, b] = P0[i], [c, d] = P0[i + 1], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / .6)); for (let j = 0; j < n; j++) P.push([a + (c - a) * j / n, b + (d - b) * j / n]); }
    const n = P.length; let ar = 0; for (let i = 0; i < n; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % n]; ar += a * d - c * b; } const sg = ar > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) { const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * sg, ny = (b[0] - a[0]) / l * sg, corta = p[1] > 102.5 || distSeg(p[0], p[1], camino) < 2.3 || INFO.some(i => i.casa.camino && Math.hypot(i.casa.camino[33][0] - p[0], i.casa.camino[33][1] - p[1]) < 1.95), h = altura(p[0] - nx * .75, p[1] - ny * .75) + (corta ? -.3 : .02), q = pos.length / 3; [[-.17, -.45], [-.16, 0], [.0, 0], [.03, -.45]].forEach(([o, y]) => pos.push(p[0] + nx * o, h + y, -(p[1] + ny * o))); const s = i < n - 1 ? q + 4 : q - 4 * (n - 1); for (let e = 0; e < 3; e++) idx.push(q + e, s + e, q + e + 1, s + e, s + e + 1, q + e + 1); } });
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xc9c5bb, roughness: .9, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; E.add(m); }
const letreros = new THREE.Group(); E.add(letreros);
D.lotes.forEach((P, i) => { let m = 1e9, q; for (let j = 0; j < 500; j++) { const x = entre(-130, 120), y = entre(-125, 78); if (plano(x, y) < .98 || !dentro(P, x, y)) continue; const d = Math.min(...D.eje.map(L => distSeg(x, y, L))); if (d < m) { m = d; q = [x, y]; } } if (!q) return; const h = altura(...q), t = tex(lienzo(96, 128, g => { g.fillStyle = '#f1efe9'; g.fillRect(0, 0, 96, 128); g.fillStyle = '#26332c'; g.font = '700 62px Georgia,serif'; g.textAlign = 'center'; g.fillText(D.num[i], 48, 86); }));
  const po = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.9, .06), new THREE.MeshStandardMaterial({ color: 0x3c3a36, roughness: .8 })), pl = new THREE.Mesh(new THREE.BoxGeometry(.5, .66, .03), new THREE.MeshStandardMaterial({ map: t, roughness: .7 })), G = new THREE.Group(); po.position.y = .95; pl.position.set(0, 1.75, .05); G.add(po, pl); G.position.set(q[0], h, -q[1]); const e = D.eje.flat().reduce((a, b) => Math.hypot(a[0] - q[0], a[1] - q[1]) < Math.hypot(b[0] - q[0], b[1] - q[1]) ? a : b); G.rotation.y = Math.atan2(e[0] - q[0], -(e[1] - q[1])); G.traverse(o => o.castShadow = true); G.userData.n = D.num[i]; letreros.add(G); });

/* ---------- linderos ---------- */
const lindero = new THREE.Group(), linderos = new THREE.Group(); E.add(lindero, linderos);
const cinta = (L, r, seg = 1) => { const P = []; for (let i = 0; i < L.length - 1; i++) { const [a, b] = L[i], [c, d] = L[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / seg)); for (let j = 0; j < n; j++) { const x = a + (c - a) * j / n, y = b + (d - b) * j / n; P.push(V(x, Math.max(altura(x, y), conCasa(x, y)) + .32, -y)); } } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true, 'catmullrom', .1), Math.min(1400, P.length * 2), r, 5, true); };
const cintaM = o => new THREE.MeshBasicMaterial({ color: 0xF6ECD4, fog: false, toneMapped: false, transparent: true, opacity: o });
linderos.add(new THREE.Mesh(mergeGeometries(INFO.map(i => cinta(i.P, .16, 2.5))), cintaM(.8)));
const ponLindero = n => { lindero.children.forEach(m => m.geometry.dispose()); lindero.clear(); if (n) lindero.add(new THREE.Mesh(cinta(POL[n], .075), cintaM(.92))); };
progreso(84); await respiro();

/* ---------- materiales, casas y portería ---------- */
const MS = o => new THREE.MeshStandardMaterial(o), DS = THREE.DoubleSide;
const juntaT = tex(lienzo(64, 64, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, 3, 64); g.fillStyle = '#d9d9d9'; g.fillRect(3, 0, 2, 64); }), true, [1.9, 1.9]), metal = c => MS({ map: juntaT, color: c, roughness: .5, metalness: .6, envMapIntensity: .85, side: DS });
const tablaT = tex(pixeles(1024, 1024, (i, j) => { const r = j >> 7, y = j & 127, x = i + r * 377 & 1023, k = x > 640 ? 1 : 0, n = fbm(i * .012 + r * 9, j * .11 + r * 5, 4), v = ruido(i * .02 + r * 7, j * .5), m = fbm(i * .008 + 3, j * .02 + 9, 4), t = .93 + N[(r * 41 + k * 7) & 65535] * .1, q = (.66 + n * .42 + v * .12) * t * (y < 2 ? .42 : y < 4 ? .8 : 1) * (Math.abs(x - 640) < 1.5 || x < 1.5 ? .6 : 1), o = sua(.5, .72, m) * .2; return [164 * q * (1 - o * .7), 130 * q * (1 - o * .5), 88 * q * (1 - o)]; }), true, [.36, .36]);
const fuegoT = tex(lienzo(256, 96, g => { for (let i = 0; i < 26; i++) { const x = entre(12, 244), h = entre(30, 92), G = g.createLinearGradient(0, 96, 0, 96 - h); G.addColorStop(0, 'rgba(255,236,170,1)'); G.addColorStop(.5, 'rgba(255,150,50,.8)'); G.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = G; g.beginPath(); g.moveTo(x - 12, 96); g.quadraticCurveTo(x - 6, 96 - h * .5, x, 96 - h); g.quadraticCurveTo(x + 8, 96 - h * .5, x + 12, 96); g.fill(); } }));
const mat = { pared: MS({ map: conT, color: 0xf3ecdf, roughness: .92 }), madera: MS({ map: maderaT, bumpMap: maderaB, bumpScale: 1.5, roughness: .72 }), oscura: MS({ map: maderaT, bumpMap: maderaB, bumpScale: 1.5, color: 0x5e5a58, roughness: .78 }), piedra: MS({ map: piedraT, bumpMap: piedraB, bumpScale: 4, roughness: .95 }), concreto: MS({ map: conT, color: 0xb9b6ae, roughness: .88 }), tabla: MS({ map: tablaT, roughness: .8, side: DS }), teja: metal(0x3b3f42), mGrafito: metal(0x43484b), mNegro: metal(0x25282a), mBronce: metal(0x54443a), mZinc: metal(0x737a7d), acero: MS({ color: 0x1b1d1f, roughness: .42, metalness: .75, envMapIntensity: .9 }), piedraC: MS({ map: piedraT, bumpMap: piedraB, bumpScale: 4, color: 0xf3dfbf, roughness: .95 }), piedraO: MS({ map: piedraT, bumpMap: piedraB, bumpScale: 4, color: 0x9a9a98, roughness: .95 }), negro: MS({ color: 0x17191a, roughness: .45, metalness: .6 }), piso: MS({ map: pisoT, roughness: .5 }), losa: MS({ map: conT, color: 0xd9d1c2, roughness: .85 }), cieloR: MS({ map: maderaT, color: 0xe8cfae, roughness: .7, side: DS }), interior: MS({ color: 0xf4eee2, roughness: .95 }), lino: MS({ color: 0xe4dac6, roughness: 1 }), lana: MS({ color: 0xcdbfa6, roughness: 1 }), verde: MS({ color: 0x46574a, roughness: 1 }), roble: MS({ map: maderaT, color: 0xf1d9b6, roughness: .6 }), liston: MS({ color: 0x9c6b42, roughness: .75 }), cobre: MS({ color: 0xb98a5d, roughness: .35, metalness: .85 }), agua: MS({ color: 0x2c5a5c, roughness: .04, metalness: .1, envMapIntensity: 1.5 }), luz: new THREE.MeshBasicMaterial({ color: 0xffdba6 }), glow: new THREE.MeshBasicMaterial({ color: 0xffb566, transparent: true, opacity: .42, side: DS, depthWrite: false }), fuego: new THREE.MeshBasicMaterial({ color: 0xffa24a, transparent: true, opacity: .9, map: fuegoT, side: DS }), vidrio: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .03, metalness: 0, transparent: true, opacity: .1, envMapIntensity: 1.1, specularIntensity: 1, depthWrite: false, side: DS }) };
mat.vidrio.customProgramCacheKey = () => 'vidrio'; mat.vidrio.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=vec3(0.);'); };
const TA = taller(mat), casas = {};
const posa = (G, c, k) => { G.matrixAutoUpdate = false; G.matrix.makeBasis(V(c.f[0], 0, -c.f[1]), V(0, Math.max(.001, k), 0), V(c.l[0], 0, -c.l[1])).setPosition(c.x, c.piso, -c.y); G.matrixWorldNeedsUpdate = true; };
for (const i of INFO) { const G = new THREE.Group(); G.add(i.n === 16 ? TA.fuera16() : TA.fuera(i.casa)); posa(G, i.casa, 1); E.add(G); casas[i.n] = G; if (i.n % 5 === 0) await respiro(); }
{ const letra = new THREE.MeshBasicMaterial({ map: tex(lienzo(330, 1280, g => { g.translate(330, 0); g.scale(-1, 1); g.translate(165, 640); g.rotate(-Math.PI / 2); g.shadowColor = 'rgba(20,12,4,.55)'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.font = '700 196px Inter,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LA VIRGINIA', 0, 0, 1250); })), transparent: true, side: DS }); const G = TA.porteria(letra); posa(G, POR, 1); E.add(G); var porG = G; }
let muebles = null; function amuebla(n) { if (muebles) { muebles.removeFromParent(); muebles.traverse(o => o.geometry?.dispose()); muebles = null; } if (n) { muebles = n === 16 ? TA.dentro16() : TA.dentro(LOTE(n).casa); casas[n].add(muebles); } }
const lucesI = [0, 1, 2, 3, 4].map(() => { const l = new THREE.PointLight(0xffc98a, 0, 13, 1.7); E.add(l); return l; }), lf = new THREE.PointLight(0xff8a3c, 0, 7, 1.8); E.add(lf);
function ponLuces(n) { const P = !n ? [] : n === 16 ? [[6, 2.4, 3.4], [7.6, 2.5, -4], [12.2, 2.6, -3.2], [17.2, 2.7, -3], [15.3, 2.4, 3.6]] : LOTE(n).casa.mob.slice(0, 5).map(m => [m[1], 2.35, m[2]]); lucesI.forEach((l, i) => { l.visible = !!P[i]; if (P[i]) l.position.copy(lw(LOTE(n).casa, ...P[i])); }); const f = n && (n === 16 ? [16.6, .8, -6.3] : LOTE(n).casa.chim && [LOTE(n).casa.chim[0], .8, LOTE(n).casa.chim[1] + 1.2]); lf.visible = !!f; if (f) lf.position.copy(lw(LOTE(n).casa, ...f)); if (n === 0) { [[3.7, 2.2, 6.2], [2, 2.2, -8], [8.5, 1, 9], [8.5, 1, -9], [-1.5, 2.2, 5]].forEach((p, i) => { lucesI[i].visible = true; lucesI[i].position.copy(lw(POR, ...p)); }); } }

/* ---------- jardines de las casas y de la portería ---------- */
const jardin = new THREE.Group(); E.add(jardin);
{ semilla = 4242; const arb = [], mat_ = [], hor = [], aga = [], ama = [], sie = [], P = (L, x, y, s, w) => L.push({ x, y, h: conCasa(x, y), s, w, a: az() * 6.28 });
  for (const { n, casa: c, P: poly, bosque } of INFO) {
    const libre = (x, y, m) => dentro(poly, x, y) && !ocupa(c, x, y, m) && !(n === 16 && reserva(x, y)), frente = (x, y) => { const [a, b] = loc(c, x, y); return a > c.m[0] && Math.abs(b - c.m[1]) < (a - c.m[0]) * .75 + 5; };
    const [x0, x1, y0, y1] = poly.reduce((q, [x, y]) => [Math.min(q[0], x), Math.max(q[1], x), Math.min(q[2], y), Math.max(q[3], y)], [1e9, -1e9, 1e9, -1e9]), pr = () => [entre(x0, x1), entre(y0, y1)];
    let k = 0; const T = []; for (let i = 0; i < 700 && k < (n === 16 ? 2 : 7); i++) { const [x, y] = pr(), b = distSeg(x, y, poly); if (b < 1.6 || b > 6 || !libre(x, y, 5) || frente(x, y) || tapa(x, y) || T.some(t => Math.hypot(t[0] - x, t[1] - y) < 8) || conCasa(x, y) > c.piso + 4) continue; T.push([x, y]); P(k % 3 === 2 ? sie : arb, x, y, k % 3 === 2 ? entre(4, 5.2) : entre(5.5, 8), 1.15); k++; }
    for (let i = 0, k = 0; i < 1500 && k < (movil ? 34 : 60); i++) { const [x, y] = pr(), b = distSeg(x, y, poly); if (b < .5 || b > 1.5 || !libre(x, y, 2) || frente(x, y)) continue; P(mat_, x, y, entre(.9, 1.9), 1.4); k++; }
    // macizos junto a los muros, sin tapar los ventanales del frente
    for (let i = 0, k = 0; i < 2400 && k < (movil ? 40 : 80); i++) { const [x, y] = pr(), [a, b] = loc(c, x, y), d = distRec(c, a, b); if (d < .55 || d > 1.7 || !libre(x, y, .5) || a > c.m[0] + 2 && Math.abs(b - c.m[1]) < 9 || fbm(x * .4, y * .4, 2) < .44) continue; const q = az(); q < .4 ? P(mat_, x, y, entre(.45, .85), 1.4) : q < .7 ? P(hor, x, y, entre(.6, .95), 1.4) : P(aga, x, y, entre(.6, .95), 1); k++; }
    for (let i = 0, k = 0; i < 900 && k < (movil ? 26 : 54); i++) { const [x, y] = pr(), [a, b] = loc(c, x, y), d = distRec(c, a, b); if (a < c.m[0] || d < 2.6 || d > 6.5 || !libre(x, y, 2.4) || fbm(x * .22 + n, y * .22, 2) < .5) continue; az() < .5 ? P(aga, x, y, entre(.45, .8), 1) : P(ama, x, y, entre(.35, .6), 1); k++; }
    if (c.arbol) c.arbol.forEach(p => { const [x, y] = glo(c, ...p); sie.push({ x, y, h: c.piso, s: 3.6, w: .95, a: n }); });
    if (n !== 16) for (let i = 0, k = 0; i < 600 && k < 26; i++) { const [x, y] = pr(), q = Math.min(...cano.map(L => distSeg(x, y, L))); if (q > 9 || q < 1 || !dentro(poly, x, y) || ocupa(c, x, y, 7)) continue; az() < .22 && !tapa(x, y) ? P(sie, x, y, entre(3.6, 5), 1.2) : P(mat_, x, y, entre(1, 2.4), 1.4); k++; }
  }
  siembra('arbusto', mat_, hojaM, false, true, jardin); siembra('medio', arb, hojaM, true, true, jardin); siembra('medio', sie, matHoja(florT([142, 78, 150], 26, 7), 0xffffff, .008), true, true, jardin, true); siembra('arbusto', hor, matHoja(florT([158, 170, 202], 30, 9), 0xffffff, .008), false, true, jardin, true); flores(aga, tallosT([146, 138, 190], true), 1, .06, jardin); flores(ama, tallosT([222, 190, 70], false), 1.5, .09, jardin);
  // portería: árbol grande de respaldo y macizos morados, como en el render
  const pa = [], pm = [], ps = [], pg = [], Q = (L, a, b, s, w) => { const [x, y] = glo(POR, a, b); if (!enVia(x, y) && !(L === pa && tapa(x, y))) L.push({ x, y, h: altura(x, y), s, w, a: az() * 6.28 }); };
  [[-6.5, 15.5, 12], [-9, 9.5, 11], [-5, -15.5, 12], [-9, -10, 10.5], [2.5, 18, 10], [2.5, -18, 9.5]].forEach(p => Q(pa, p[0], p[1], p[2], 1.35)); for (const s of [1, -1]) { if (s > 0) [[7.6, 6.6], [6.2, 8.3]].forEach(p => Q(ps, p[0], s * p[1], 2.9, 1.1)); for (let i = 0; i < 46; i++) { const t = az(); Q(az() < .55 ? pg : pm, 7.4 - 7 * t + entre(.4, 1.5), s * (5.9 + 7 * t + entre(.3, 1.3)), s < 0 && t < .4 ? entre(.3, .42) : entre(.6, 1.05), 1.3); } }
  siembra('ancho', pa, hojaM); siembra('medio', ps, matHoja(florT([150, 92, 190], 52, 8), 0xffffff, .008), true, true, E, true); siembra('arbusto', pm, hojaM, false); flores(pg, tallosT([150, 120, 200], true), 1, .06);
}

/* ---------- luz del día ---------- */
// el sol del atardecer está calculado para El Retiro (6° N) en diciembre: se oculta hacia el 246° (suroccidente)
const LUZ = { dia: { az: 118, el: 40, c: 0xffeed8, i: 5.6, tb: 2.2, ra: 2.1, mie: .0009, ex: .76, env: .62, hem: .75, fog: 0xa9c4d8, fd: .0003, int: 5 }, oro: { az: 246, el: 17, c: 0xffcf98, i: 7.5, tb: 3.5, ra: 1.3, mie: .004, ex: .66, env: .55, hem: .8, fog: 0xe0cba9, fd: .00022, int: 5 }, noche: { az: 246, el: -.4, c: 0xa9bfe6, i: 1.3, tb: 3, ra: 2.2, mie: .005, ex: .95, env: 1.1, hem: .8, fog: 0x55637a, fd: .0005, int: 16 } };
let luz = 'oro', envRT; const FOCO = V(-6, 17, 6);
function ambiente(cy) { const S = new THREE.Scene(), u = cielo.material.uniforms, d = azul.material.uniforms.disco; E.remove(cy); S.add(cy); envRT?.dispose(); d.value = 0; if (u.showSunDisc) u.showSunDisc.value = false; envRT = pm.fromScene(S, 0, .1, 5000); if (u.showSunDisc) u.showSunDisc.value = true; d.value = 1; S.remove(cy); E.add(cy); E.environment = envRT.texture; }
function ponLuz(n) { luz = n; quitaSol(); const L = LUZ[n], u = cielo.material.uniforms, dir = (a, e) => { a *= Math.PI / 180; e *= Math.PI / 180; return V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }; u.rayleigh.value = L.ra; u.mieCoefficient.value = L.mie * L.tb / 2; u.mieDirectionalG.value = .82; u.sunPosition.value.copy(dir(L.az, L.el)); if (u.cloudCoverage) u.cloudCoverage.value = .32;
  const d = n === 'noche' ? dir(150, 42) : dir(L.az, L.el); sol.position.copy(d).multiplyScalar(210).add(FOCO); sol.target.position.copy(FOCO); sol.color.set(L.c); sol.shadow.needsUpdate = true; sol.intensity = L.i; rebote.intensity = L.hem; R.toneMappingExposure = L.ex; E.fog.color.set(L.fog); nieblaD = L.fd; E.environmentIntensity = L.env;
  const cy = n === 'dia' ? azul : cielo, ua = azul.material.uniforms; ua.k.value = 0; ua.osc.value = 1; ua.s.value.copy(dir(L.az, L.el)); azul.visible = n === 'dia'; cielo.visible = !azul.visible; bl.strength = n === 'noche' ? .1 : n === 'dia' ? 0 : .035; ambiente(cy); lucesI.forEach(l => l.intensity = L.int); lf.intensity = L.int * 1.1; $$('#luz button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === n)); brillos(); }


/* ---------- sol real: posición por fecha y hora en 6,0458° N, 75,4634° O (fórmulas de la NOAA) ---------- */
const LAT = 6.04579, LON = -75.46336, G2 = Math.PI / 180;
// horizonte de montañas visto desde cada lote, cada 5° desde el norte (modelo/exporta.py)
const horizonte = a => { const HOR = LOTE(typeof sitio === 'number' ? sitio : 16).hor; a = (a % 360 + 360) % 360 / 5; const i = a | 0; return HOR[i % 72] + (HOR[(i + 1) % 72] - HOR[i % 72]) * (a - i); };
function solEn(n, h) {
  const g = 2 * Math.PI / 365 * (n - 1 + (h - 12) / 24), C = Math.cos, S = Math.sin;
  const e = 229.18 * (.000075 + .001868 * C(g) - .032077 * S(g) - .014615 * C(2 * g) - .040849 * S(2 * g));
  const d = .006918 - .399912 * C(g) + .070257 * S(g) - .006758 * C(2 * g) + .000907 * S(2 * g) - .002697 * C(3 * g) + .00148 * S(3 * g);
  const H = ((h * 60 + e + 4 * LON + 300) / 4 - 180) * G2, f = LAT * G2;
  const el = Math.asin(S(f) * S(d) + C(f) * C(d) * C(H)), az = Math.atan2(-C(d) * S(H), S(d) * C(f) - C(d) * S(f) * C(H));
  return { az: (az / G2 + 360) % 360, el: el / G2 };
}
const rumbo = (a, e) => V(Math.sin(a * G2) * Math.cos(e * G2), Math.sin(e * G2), -Math.cos(a * G2) * Math.cos(e * G2));
let modoSol = false, dia16 = 355, hora = 15.5, tAmb = 0, andando = false, solSucio = false;
const RS = 46;
const cartel = (t, x, z) => {
  const mapa = tex(lienzo(128, 128, g => { g.fillStyle = 'rgba(10,28,22,.86)'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.fillStyle = t === 'N' ? '#E2CDA0' : '#F6ECD4'; g.font = '600 66px Inter,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 64, 69); }));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mapa, fog: false, toneMapped: false, depthTest: false }));
  sp.scale.setScalar(movil ? 9 : 7); sp.position.set(x, 5, z); sp.renderOrder = 9; return sp;
};
const arco = new THREE.Group(); arco.position.set(-5, 18, 2); arco.visible = false; E.add(arco);
const lineaM = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, fog: false, toneMapped: false, depthWrite: false });
{ const a = new THREE.Mesh(new THREE.TorusGeometry(RS, .13, 6, 160), lineaM(0xF6ECD4, .75)); a.rotation.x = Math.PI / 2; a.position.y = 5; arco.add(a); for (const [t, x, z] of [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['O', -1, 0]]) arco.add(cartel(t, x * (RS + 5), z * (RS + 5))); }
const recorridos = new THREE.Group(); arco.add(recorridos);
const bolaSol = new THREE.Mesh(new THREE.SphereGeometry(2, 24, 16), lineaM(0xffd27a, 1)); arco.add(bolaSol);
function trazaArco() {
  recorridos.children.forEach(m => m.geometry.dispose()); recorridos.clear();
  [172, 80, 355].forEach(n => {
    const P = []; for (let h = 5.6; h < 18.6; h += .1) { const q = solEn(n, h); if (q.el > 0) P.push(rumbo(q.az, q.el).multiplyScalar(RS)); }
    const on = n === dia16; recorridos.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 90, on ? .3 : .1, 6), lineaM(on ? 0xE9B765 : 0xF6ECD4, on ? .95 : .45)));
  });
  for (let h = 7; h < 18; h++) { const q = solEn(dia16, h), m = new THREE.Mesh(new THREE.SphereGeometry(.62, 12, 8), lineaM(0xE9B765, 1)); m.position.copy(rumbo(q.az, q.el).multiplyScalar(RS)); recorridos.add(m); }
}
const RUM = ['norte', 'nororiente', 'oriente', 'suroriente', 'sur', 'suroccidente', 'occidente', 'noroccidente'];
const reloj = h => { const m = Math.round(h * 60), a = Math.floor(m / 60); return `${(a + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${a < 12 ? 'a. m.' : 'p. m.'}`; };
const mz = (a, b, t) => a + (b - a) * t;
function pintaSol(final) {
  const q = solEn(dia16, hora), hz = horizonte(q.az), vis = sua(hz - .4, hz + .9, q.el), f = sua(4, 34, q.el), bajo = sua(-3, 6, q.el), d = rumbo(q.az, q.el), u = azul.material.uniforms;
  azul.visible = true; cielo.visible = false; u.s.value.copy(d); u.k.value = 1 - sua(6, 30, q.el); u.osc.value = mz(.3, 1, bajo); bl.strength = .02;
  sol.position.copy(rumbo(q.az, Math.max(q.el, 2))).multiplyScalar(210).add(FOCO); sol.target.position.copy(FOCO);
  sol.color.set(0xffa964).lerp(col.set(0xffeed8), f); sol.intensity = mz(4.6, 5.8, f) * vis; sol.shadow.needsUpdate = true;
  rebote.intensity = mz(.5, .75, f) * mz(.5, 1, bajo); R.toneMappingExposure = mz(.82, .76, f);
  E.fog.color.set(0xd9b996).lerp(col.set(0xa9c4d8), sua(6, 26, q.el)); nieblaD = .0003; E.environmentIntensity = mz(.75, .62, f);
  const it = mz(9, 5, sua(0, 14, q.el)); lucesI.forEach(l => l.intensity = it); lf.intensity = it * 1.1;
  const t = performance.now(); if (final || t - tAmb > 220) { ambiente(azul); tAmb = t; }
  bolaSol.position.copy(d).multiplyScalar(RS); bolaSol.visible = q.el > 0;
  $('#ho').textContent = reloj(hora); $('#hr').value = hora; $('#hr').setAttribute('aria-valuetext', reloj(hora));
  const da = az0 => vis > .3 && Math.cos((q.az - az0) * G2) * Math.cos(q.el * G2) > .08;
  const cs = sitio === 16 ? [[334.7, 'la fachada principal'], [244.7, 'la terraza y las alcobas'], [64.7, 'la chimenea y la cocina'], [154.7, 'el costado del garaje']] : [[335, 'la fachada principal'], [245, 'el costado occidental'], [65, 'el costado oriental'], [155, 'la parte de atrás']], caras = cs.filter(c => da(c[0])).map(c => c[1]);
  $('#hd').textContent = q.el < 0 ? 'El sol ya se ocultó' : vis < .3 ? 'El sol está detrás de la montaña' : q.el > 78 ? 'Sol casi vertical' : `Sol al ${RUM[Math.round(q.az / 45) % 8]}, a ${Math.round(q.el)}° de altura`;
  $('#hs').textContent = q.el < 0 ? 'Se ocultó' : vis < .3 ? 'Tras la montaña' : caras.length ? 'Sol en ' + caras[0] : 'Sin sol directo'; $('#hc').textContent = caras.length ? 'Ilumina ' + caras.join(', ') : 'Las fachadas quedan sin sol directo';
}
function ponSol(n = dia16, h = hora) {
  const nuevo = !modoSol; modoSol = true; dia16 = n; hora = Math.min(18, Math.max(6, h)); arco.visible = vista === 'sol';
  if (nuevo || arco.userData.n !== n) { trazaArco(); arco.userData.n = n; }
  document.body.classList.add('sol'); $$('#luz button').forEach(b => b.setAttribute('aria-pressed', b.id === 'bs')); $$('#ps [data-d]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === n)); pintaSol(true); brillos();
}
function paraSol() { andando = false; $('#hp').setAttribute('aria-pressed', false); $('#hp').textContent = 'Ver el día'; }
function quitaSol() { if (!modoSol) return; modoSol = false; paraSol(); arco.visible = false; document.body.classList.remove('sol'); $('#bs').setAttribute('aria-pressed', false); }
function andaSol(dt) {
  if (!modoSol) return; let fin = false;
  if (andando) { hora += dt * .9; if (hora >= 18) { hora = 18; fin = true; paraSol(); } solSucio = true; }
  if (solSucio) { solSucio = false; pintaSol(fin); }
}

/* ---------- sitio actual, cámara y vistas ---------- */
const O = new OrbitControls(cam, R.domElement); Object.assign(O, { enableDamping: true, dampingFactor: .045, rotateSpeed: .45, zoomSpeed: .6, enablePan: false });
let vista = 'orbita', vuelo = null, estado = 0, meta = 0, intro = null, pie = false;
const angosto = () => ANCHO / ALTO < .8, esLote = () => typeof sitio === 'number', casaA = () => LOTE(sitio).casa;
const centro = () => esLote() ? (sitio === 16 ? V(-5, 17, 2) : V(casaA().cen[0], casaA().piso + .5, -casaA().cen[1])) : sitio === 'por' ? lw(POR, 2, 2.4, 0) : V(-6, 18, 32);
const deFrente = (c, giro, d, h) => { const a = (c.az + giro) * Math.PI / 180; return V(c.cen[0] + Math.sin(a) * d, c.piso + h, -c.cen[1] - Math.cos(a) * d); };
const interior = k => { const c = casaA(), q = [...c.cam[k]]; if (k === 'terraza' && sitio !== 16) q[0] = Math.max(q[0], Math.min(c.vol[0].r[1] + .35, q[0] + 2.2)); const a = movil && k === 'terraza' ? 72 : movil ? 74 : 62; return [lw(c, q[0], 1.64, q[1]), lw(c, q[2], k === 'terraza' ? 1.45 : 1.72, q[3]), a]; };
const desdeVia = () => {
  const c = casaA(), t = V(c.cen[0], c.piso + 1.6, -c.cen[1]);
  if (sitio === 16) return [V(-17.4, altura(-17.4, 8.8) + 1.75, -8.8), V(5, altura(5, 25.5) + (movil ? .1 : .7), -25.5), movil ? 62 : 50];
  let m = 1e9, q; for (const e of D.eje) for (const [x, y] of e) { const d = Math.hypot(x - c.cen[0], y - c.cen[1]), g = Math.abs(d - (c.R + 17)) - 13 * ((x - c.cen[0]) * c.f[0] + (y - c.cen[1]) * c.f[1]) / d; if (distRec(c, ...loc(c, x, y)) < 9) continue; if (g < m && y < 58) { m = g; q = [x, y]; } }
  const o = V(q[0], altura(...q) + 1.9, -q[1]); return [o, t.sub(o).setLength(9).add(o), movil ? 66 : 52];
};
const VISTAS = {
  orbita: () => sitio === 'todo' ? (angosto() ? [V(-134, 408, -330), V(-4, 6, 40), 46] : [V(-84, 128, -196), V(-2, 8, 24), 40])
    : sitio === 'por' ? movil ? [lw(POR, 33, 5.8, -.5), lw(POR, 0, 4.4, -1.6), 66] : [lw(POR, 27, 5.2, 5), lw(POR, 0, 3.8, 0), 44]
    : sitio === 16 ? (movil ? [V(-62, 42, -70), V(-5, 17, 2), 48] : [V(-54, 37, -56), V(-5, 17.5, 3), 34])
    : [deFrente(casaA(), 24 * casaA().esp, casaA().R * (movil ? 3.7 : 2.6) + 16, casaA().R * (movil ? 1.25 : .8) + 10), centro(), movil ? 46 : 36],
  arriba: () => { const c = centro(), h = sitio === 'todo' ? (angosto() ? 640 : 380) : sitio === 'por' ? 62 : movil ? 118 : 92; if (sitio === 'todo') c.set(-6, 12, 28); return [V(c.x, c.y + h, c.z + h * .002), c, 40]; },
  sol: () => { const c = esLote() ? centro() : V(-6, 18, 28), k = sitio === 'todo' ? 2.6 : 1; return movil ? [V(c.x - 26 * k, c.y + 40 * k, c.z - 74 * k), V(c.x, c.y + 4 * k, c.z), 52] : [V(c.x - 50 * k, c.y + 56 * k, c.z - 100 * k), V(c.x, c.y + 12 * k, c.z), 44]; },
  terraza: () => interior('terraza'), dentro: () => interior('dentro'),
  via: () => sitio === 'por' ? [lw(POR, -24, 2, -2.6), lw(POR, 6, 3.4, .5), movil ? 62 : 48] : desdeVia(),
  libre: () => [cam.position.clone(), O.target.clone(), 46],
  recepcion: () => [lw(POR, 9.5, 1.75, .8), lw(POR, 2.6, 2.3, 7), movil ? 66 : 54]
};
const deCerca = () => ['dentro', 'terraza', 'via', 'recepcion'].includes(vista);
const NAV = { lote: [['orbita', 'Recorrido'], ['arriba', 'Desde arriba'], ['terraza', 'Terraza'], ['dentro', 'Por dentro'], ['via', 'Vía']], por: [['orbita', 'Fachada'], ['recepcion', 'Recepción'], ['arriba', 'Desde arriba'], ['via', 'Salida']], todo: [['orbita', 'Panorámica'], ['libre', 'Recorrer'], ['arriba', 'Desde arriba']] };
function limites() {
  const c = deCerca(), T = sitio === 'todo', l = vista === 'libre', aire = l && !pie;
  O.mouseButtons = { LEFT: aire ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: aire ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }; O.touches = { ONE: aire ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: aire ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN }; O.enablePan = aire; O.screenSpacePanning = false; O.zoomToCursor = aire; O.rotateSpeed = l && pie ? -.32 : .45;
  if (l) { O.autoRotate = false; O.enableZoom = aire; O.minDistance = aire ? 14 : .05; O.maxDistance = aire ? 700 : 2; O.minPolarAngle = aire ? 0 : .95; O.maxPolarAngle = aire ? 1.4 : 2.05; return; }
  O.minDistance = c ? 1.5 : T ? 90 : sitio === 'por' ? 12 : vista === 'arriba' ? 34 : 18; O.maxDistance = c ? 14 : T ? 900 : sitio === 'por' ? 70 : vista === 'sol' ? 230 : 150;
  O.maxPolarAngle = c ? 1.62 : 1.45; O.minPolarAngle = c ? 1.2 : 0; O.enableZoom = !c;
  O.autoRotate = vista === 'orbita' && sitio !== 'por' && !matchMedia('(prefers-reduced-motion:reduce)').matches; O.autoRotateSpeed = .22;
}
function ve(n, seg = 2.6) {
  vista = n; pie = false; andar = girar = 0; document.body.classList.remove('pie'); document.body.classList.toggle('libre', n === 'libre'); if (n === 'libre') { vecina = 0; pista('Arrastra para moverte, doble toque para acercarte'); } arco.visible = modoSol && n === 'sol'; if ((n === 'dentro' || n === 'terraza') && !meta) ponCasa(1);
  const [p, t, f] = VISTAS[n](); O.enabled = false; O.minDistance = 0; O.maxDistance = 1e4; O.minPolarAngle = 0; O.maxPolarAngle = 3;
  vuelo = { a: cam.position.clone(), b: p, ta: O.target.clone(), tb: t, fa: cam.fov, fb: f, t: 0, seg };
  $$('nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === n)); document.body.classList.toggle('casa', n !== 'orbita');
}
function ponCasa(q) { meta = q; $$('.seg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === q)); if (!q && (vista === 'dentro' || vista === 'terraza')) ve('orbita'); }
const noche = () => luz === 'noche' && !modoSol;
function brillos() { const n = noche(); for (const G of [...Object.values(casas), porG]) G.traverse(o => { if (o.userData.glow) o.visible = n && G !== casas[esLote() ? sitio : vecina]; if (o.userData.fuego) o.visible = G === casas[esLote() ? sitio : vecina]; }); }
// obra por etapas: losa, piedra, estructura, madera, vidrio y al final la cubierta que baja a su sitio
const ETAPA = new Map(); { const e = (L, a, b, baja) => L.forEach(m => ETAPA.set(mat[m], [a, b, baja])); e(['losa', 'piso', 'interior', 'pared', 'concreto'], .2, .4); e(['piedra', 'piedraC', 'piedraO'], .3, .6); e(['negro', 'acero'], .4, .66); e(['madera', 'oscura', 'liston', 'tabla'], .48, .74); e(['vidrio'], .68, .82); e(['teja', 'mGrafito', 'mNegro', 'mBronce', 'mZinc', 'cieloR'], .64, .9, 1); }
const obra = (G, q) => G.traverse(o => { if (!o.isMesh) return; const [a, b, baja] = ETAPA.get(o.material) || [.8, .92], k = sua(a, b, q); if (baja) { o.visible = q > a; o.position.y = 7 * (1 - k) ** 2; } else o.scale.y = Math.max(.001, k); });
function aplica(q) {
  estado = q; sol.shadow.needsUpdate = true; uCasa.value = sua(.08, .5, q); const g = sua(0, .28, q); for (let i = 0; i < pt.count; i++) if (hA[i] !== hB[i]) pt.setY(i, hA[i] + (hB[i] - hA[i]) * g); pt.needsUpdate = true;
  INFO.forEach((i, j) => { const l = sitio === 'todo' ? j / 15 * .32 : 0, u = lim((q - l) / (1 - (sitio === 'todo' ? .32 : 0)), 0, 1); casas[i.n].visible = u > .2; obra(casas[i.n], u); });
  jardin.visible = q > .76; jardin.position.y = -8 * (1 - sua(.76, 1, q)); pastoCasa.visible = q > .6; pastoHoy.visible = q < .12; letreros.visible = q < .04;
}

/* ---------- ficha ---------- */
const pesos = v => '$' + v.toLocaleString('es-CO'), num = (v, d = 0) => v.toLocaleString('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
const fila = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, wa = t => 'https://wa.me/573146132743?text=' + encodeURIComponent(t);
const boton = (t, q) => `<a class="wa" target="_blank" rel="noopener" href="${wa(q)}">${t}</a>`, VISITA = 'Hola, vi el recorrido 3D de La Virginia y quiero coordinar una visita';
const fotoReal = (L, t) => L.length ? `<h3>${t}</h3><div class="fo">${L.map(f => `<img src="fotos/${f}.jpg" alt="${t}" loading="lazy">`).join('')}</div>` : '';
const AV = 'Modelo 3D hecho a partir del plano de urbanismo v24. Casas, jardines y entorno son una propuesta ilustrativa, no una obra construida. Áreas, retiros y precios sujetos al plano, la norma y la lista vigentes. El sol se calcula con la ubicación real y el relieve; la sombra de los árboles es aproximada.';
function ficha() {
  let h;
  if (sitio === 'todo') {
    const v = INFO.filter(i => !i.vend), a = v.map(i => i.area);
    h = `<h2>La Virginia</h2><div class="g">16 lotes</div><small>${v.length} disponibles, de ${num(Math.min(...a))} a ${num(Math.max(...a))} m²</small><dl>${fila('Vereda', 'Lejos del Nido, El Retiro')}${fila('Desde', pesos(Math.min(...v.map(i => i.precio))))}${fila('Vía interna', 'En adoquín, con andenes')}${fila('Ingreso', 'Único, con portería')}${fila('Zonas comunes', 'Zona verde y bosque plantado')}</dl>${boton('Agendar visita', VISITA)}${fotoReal(['g1', 'g2'], 'Fotos reales del proyecto')}`;
  } else if (sitio === 'por') h = `<h2>Portería</h2><div class="g">Ingreso único</div><small>Diseño de Vicaria Arquitectura</small><dl>${fila('Volúmenes', 'Dos aletas en madera')}${fila('Altura', 'De 3 a 9 m')}${fila('Paso de vía', '11 m, con separador')}${fila('Un costado', 'Recepción, alcoba y baño')}${fila('Otro costado', 'Basuras y jardinería')}${fila('Cierre', 'Reja corrediza')}</dl>${boton('Agendar visita', VISITA)}`;
  else {
    const i = LOTE(sitio), c = i.casa, oc = i.n === 16 ? 354.6 : c.cas + c.aterr;
    h = `<h2>Lote ${i.n}</h2><div class="g">${num(i.area, 2)} m²</div><small>Área privada según el plano de urbanismo v24</small><dl>${fila('Estado', i.vend ? 'Vendido' : 'Disponible')}${i.precio ? fila('Precio', pesos(i.precio)) : ''}${fila('Ocupación máxima', `20 % · ${num(i.area * .2)} m²`)}${fila('Propuesta', c.nom)}${fila('Casa con terraza', `${num(oc)} m² · ${num(oc / i.area * 100, 1)} %`)}${fila('Materiales', 'Piedra, madera y metal')}${fila('Fachada principal', 'Hacia las lomas, al noroccidente')}${fila('Sol en día despejado', `${num(i.sol.dic, 1)} h en dic · ${num(i.sol.jun, 1)} h en jun`)}${i.bosque ? fila('Bosque', 'Incluye zona privada de bosque') : ''}${i.n === 16 ? fila('Reserva verde', 'Con nacimiento de agua') + fila('Retiro al nacimiento', '20 m') : ''}${i.agua ? fila('Retiro al caño', '15 m') : ''}${fila('Retiro a vecinos', '5 m')}${fila('Retiro al eje de la vía', '9 m')}</dl><p class="tx">${c.txt}</p>${i.vend ? boton('Ver lotes disponibles', 'Hola, vi el recorrido 3D de La Virginia y quiero saber qué lotes hay disponibles') : boton('Agendar visita', `Hola, vi el recorrido 3D del lote ${i.n} de La Virginia y quiero coordinar una visita`)}${i.fotos.length ? fotoReal(i.fotos, 'Fotos reales del lote') : fotoReal(['g1', 'g2'], 'Fotos reales del proyecto')}`;
  }
  $('#fc').innerHTML = h + `<p class="av">${AV}</p><p class="av">Imagen satelital: Sentinel-2 cloudless, por EOX IT Services (datos Copernicus Sentinel 2016 y 2017 modificados).</p>`;
}
function entra(s, v = 'orbita', seg = 3.2) {
  sitio = s; const n = esLote() ? s : 0, q = s === 'todo'; vecina = 0; const nav = NAV[n ? 'lote' : s]; ponLindero(n); linderos.visible = q; amuebla(n); ponLuces(q ? null : n); const c = centro();
  acerca(...(n ? LOTE(n).casa.cen : s === 'por' ? [POR.x, POR.y] : [-6, -4]));
  FOCO.copy(q ? V(-6, 17, 28) : c); const e = q ? 175 : 78; Object.assign(sol.shadow.camera, { left: -e, right: e, top: e, bottom: -e }); sol.shadow.camera.updateProjectionMatrix();
  arco.position.set(c.x, c.y + .5, c.z); arco.scale.setScalar(q ? 2.4 : movil ? .56 : .85); brillos();
  $('#bl b').textContent = q ? 'Elegir lote' : n ? `Lote ${n}` : 'Portería'; $('#bf').textContent = movil ? 'Datos' : q ? 'Datos del proyecto' : n ? 'Datos del lote' : 'Datos de la portería';
  $('#tit h1').textContent = q ? 'La Virginia' : n ? `Lote ${n}` : 'Portería'; $('#tit p').textContent = q ? '16 lotes campestres en El Retiro' : n ? `${LOTE(n).casa.nom}${LOTE(n).vend ? ' · Vendido' : ''}` : 'Ingreso a La Virginia';
  $('nav').innerHTML = nav.map(([a, b]) => `<button data-v="${a}">${b}</button>`).join(''); $$('nav button').forEach(b => b.onclick = () => ve(b.dataset.v));
  document.body.dataset.sitio = n ? 'lote' : s; $$('#pl [data-n]').forEach(g => g.classList.toggle('on', g.dataset.n === String(s))); ficha();
  if (modoSol) pintaSol(true); else ponLuz(luz); ve(v === 'sol' || nav.some(b => b[0] === v) ? v : 'orbita', seg);
}
const vecino = d => entra(esLote() ? (sitio + d + 15) % 16 + 1 : d > 0 ? 1 : 16);

/* ---------- rótulos ---------- */
const rot = (t, p, s, f, cl = '') => { const d = document.createElement(f ? 'button' : 'div'); d.className = 'lb ' + cl; d.innerHTML = `<span class="vidrio">${t}</span>`; if (f) d.onclick = f; R.domElement.after(d); return { d, p, s, f, nu: cl.startsWith('nu'), mu: cl === 'mu' }; };
const enLot = () => esLote() && (vista === 'orbita' || vista === 'arriba'), enTodo = () => sitio === 'todo' && vista !== 'sol' && !intro, alto = () => intro && cam.position.y > 2600;
const RO = [
  ...INFO.map(i => rot(i.n, () => { const c = i.casa; return V(c.cen[0], c.piso + 6.5, -c.cen[1]); }, enTodo, () => entra(i.n), i.vend ? 'nu ve' : 'nu')), rot('Portería', () => lw(POR, 3, 10.5, 0), enTodo, () => entra('por')),
  rot('Reserva verde', () => V(-22, altura(-22, -8) + 6.5, 8), () => enLot() && sitio === 16), rot('Terraza con doble vista', () => lw(C16, 16, 3.6, 6.6), () => enLot() && sitio === 16 && estado > .9),
  rot('Fachada principal', () => { if (sitio === 16) return lw(C16, 21.4, 5.9, -3.5); if (!esLote()) return V(0, 0, 0); const r = casaA().vol[0].r; return lw(casaA(), r[1], 5.4, (r[2] + r[3]) / 2); }, () => enLot() && estado > .9 && !(movil && sitio === 16)),
  rot('', () => centro().add(V(0, 5, 0)), () => enLot() && !estado, null, 'lo'),
  rot('El Retiro', () => V(-4430, 0, -1450), alto, null, 'mu'), rot('La Ceja', () => V(3480, 0, 1710), alto, null, 'mu'), rot('Embalse La Fe', () => V(-3600, 0, -6250), () => alto() && !angosto(), null, 'mu'), rot('La Virginia', () => V(-6, 18, 28), () => intro && cam.position.y > 700, null, 'pin')];
const pr = V(0, 0, 0);
const rotulos = () => RO.forEach(r => {
  if (!r.s()) { if (r.on !== 0) { r.d.style.opacity = r.on = 0; r.d.style.pointerEvents = 'none'; } return; }
  if (r.d.classList.contains('lo')) r.d.firstChild.textContent = `Lote ${sitio}`;
  pr.copy(r.p()).project(cam); const ok = (!vuelo || intro || sitio === 'todo' && vuelo.t > .7) && pr.z < 1 && (!pie || cam.position.distanceTo(r.p()) < 85 && limpio(cam.position, r.p(), true)) && Math.abs(pr.x) < (r.mu ? 1.25 : r.f ? .97 : movil ? .5 : .9) && Math.abs(pr.y) < (r.f ? .86 : .78);
  if (r.mu) { const m = movil ? .78 : .93; pr.x = lim(pr.x, -m, m); } if (r.on !== +ok) { r.on = +ok; r.d.style.opacity = r.on; r.d.style.pointerEvents = ok && r.f ? 'auto' : 'none'; }
  r.d.style.transform = `translate(${(pr.x + 1) / 2 * ANCHO}px,${(1 - pr.y) / 2 * ALTO - (r.nu ? 0 : 26)}px)`;
});

/* ---------- composición ---------- */
const CP = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: Q.has('cine') ? 4 : movil ? 0 : 2 })); CP.addPass(new RenderPass(E, cam)); if (!movil) CP.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), .05, .6, 4)); CP.addPass(new OutputPass()); if (!movil) CP.addPass(new SMAAPass(1, 1));
function mide() { medir(); const w = ANCHO, h = ALTO; R.setSize(w, h, false); CP.setPixelRatio(R.getPixelRatio()); CP.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', mide);
new ResizeObserver(() => { const c = $('#c'); if (c.clientWidth && (c.clientWidth !== ANCHO || c.clientHeight !== ALTO)) mide(); }).observe($('#c'));
// Safari ignora el bloqueo de zoom de la página: se frena el pellizco y el doble toque sobre los botones, que dejaban el modelo encogido
['gesturestart', 'gesturechange', 'gestureend'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false })); document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());

/* ---------- selector de lotes: el plano real ---------- */
{ const X = x => (x + 135).toFixed(1), Y = y => (108 - y).toFixed(1), pa = P => 'M' + P.map(p => X(p[0]) + ' ' + Y(p[1])).join('L') + 'Z', [px, py] = glo(POR, 3, 0);
  $('#pl').innerHTML = `<svg viewBox="0 0 258 266" aria-label="Plano de los lotes"><path d="${pa(D.viai[0])}" fill="#8b7b6a"/>${INFO.map(i => `<g data-n="${i.n}" role="button" tabindex="0" class="${i.vend ? 'v' : ''}" aria-label="Lote ${i.n}, ${num(i.area)} metros cuadrados, ${i.vend ? 'vendido' : 'disponible'}"><path d="${pa(i.P)}"/><text x="${X(i.casa.cen[0])}" y="${Y(i.casa.cen[1] - 4)}">${i.n}</text></g>`).join('')}<g data-n="por" role="button" tabindex="0" class="p" aria-label="Portería"><circle cx="${X(px)}" cy="${Y(py)}" r="13"/><text x="${X(px)}" y="${Y(py - 3)}" style="font-size:8px">Ingreso</text></g></svg>`;
  $$('#pl [data-n]').forEach(g => { const f = () => { abreSel(false); entra(isNaN(g.dataset.n) ? g.dataset.n : +g.dataset.n); }; g.onclick = f; g.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && f(); }); }
function abreSel(v) { if (v) fi(false); $('#sel').classList.toggle('on', v); $('#bl').setAttribute('aria-expanded', v); }
$('#bl').onclick = () => abreSel(!$('#sel').classList.contains('on')); $('#xs').onclick = () => abreSel(false); $('#to').onclick = () => { abreSel(false); entra('todo'); }; $('#an').onclick = () => vecino(-1); $('#si').onclick = () => vecino(1);
$$('.seg button').forEach(b => b.onclick = () => ponCasa(+b.dataset.c)); $$('#luz [data-l]').forEach(b => b.onclick = () => { ponLuz(b.dataset.l); if (vista === 'sol') ve('orbita'); });
$('#bs').onclick = () => { if (modoSol) { ponLuz('oro'); if (vista === 'sol') ve('orbita'); } else { ponCasa(1); ponSol(); if (!deCerca() && vista !== 'libre') ve('sol'); } };
$('#hr').oninput = e => { paraSol(); hora = +e.target.value; solSucio = true; }; $('#hr').onchange = () => modoSol && pintaSol(true);
$('#hp').onclick = () => { if (andando) { paraSol(); pintaSol(true); } else { if (hora > 17.6) hora = 6; andando = true; $('#hp').setAttribute('aria-pressed', true); $('#hp').textContent = 'Pausar'; } }; $$('#ps [data-d]').forEach(b => b.onclick = () => ponSol(+b.dataset.d, hora));
function fi(v) { if (v) abreSel(false); $('#ficha').classList.toggle('on', v); $('#bf').setAttribute('aria-expanded', v); }
$('#bf').onclick = () => fi(!$('#ficha').classList.contains('on')); $('#x').onclick = () => fi(false); addEventListener('keydown', e => { if (e.key === 'Escape') { fi(false); abreSel(false); } });
R.domElement.addEventListener('pointerdown', () => { O.autoRotate = false; if (intro) terminaIntro(); });

/* ---------- apertura: toma cenital de localización y acercamiento al proyecto ---------- */
const CP0 = V(-6, 18, 28);
function abreIntro() { ponLuz('dia'); intro = { t: 0, a: angosto() ? 23500 : 13200, b: angosto() ? 640 : 380 }; vista = 'arriba'; document.body.classList.add('intro'); O.enabled = false; vuelo = null; cam.fov = 40; }
function terminaIntro() { if (!intro) return; intro = null; document.body.classList.remove('intro'); ve('orbita', 3.4); pista('Doble toque en cualquier punto para acercarte'); }
function pasoIntro(dt) {
  const i = intro; i.t += dt; const u = lim((i.t - 1.9) / 6.2, 0, 1), s = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, h = Math.exp(Math.log(i.a) + (Math.log(i.b) - Math.log(i.a)) * s) * (1 - .012 * Math.min(i.t, 1.9)), k = sua(0, .75, s);
  const x = CP0.x * k - 300 * (1 - k), z = CP0.z * k + (angosto() ? 0 : 250) * (1 - k); O.target.set(x, 14, z); cam.position.set(x, 14 + h, z + h * .002); cam.lookAt(O.target); if (i.t > 8.7) terminaIntro();
}

/* ---------- recorrer: moverse libre como en un mapa y bajar a caminar ---------- */
const rayo = new THREE.Raycaster(), piso_ = (x, z) => (estado > .5 ? conCasa : altura)(x, -z), OJO = 1.7, fovPie = () => movil ? 68 : 58;
let andar = 0, girar = 0, vecina = 0, miraLote = 0, pistaT = 0;
const chocan = (x, z, m) => estado > .5 && INFO.some(({ casa: c }) => Math.hypot(x - c.cen[0], -z - c.cen[1]) < c.R + 3 && distRec(c, ...loc(c, x, -z)) < m);
// nada de terreno entre dos puntos
function limpio(a, b, muro) { for (let i = 1; i < 14; i++) { const s = i / 14, x = a.x + (b.x - a.x) * s, z = a.z + (b.z - a.z) * s; if (a.y + (b.y - a.y) * s < piso_(x, z) + (muro && chocan(x, z, 0) ? 7 : .05)) return false; } return true; }
// punto del terreno o de una casa que hay debajo del dedo
function toca(px, py) {
  rayo.setFromCamera(new THREE.Vector2(px / ANCHO * 2 - 1, 1 - py / ALTO * 2), cam); const o = rayo.ray.origin, d = rayo.ray.direction; let t = .3, ok = false;
  for (let i = 0; i < 500 && t < 4000; i++) { const g = o.y + d.y * t - piso_(o.x + d.x * t, o.z + d.z * t); if (g <= .02) { ok = true; break; } t += Math.max(.12, g * .45); }
  const c = estado > .5 ? rayo.intersectObjects([...Object.values(casas), porG], true)[0] : null; if (c && (!ok || c.distance < t)) return { p: c.point, casa: true };
  return ok ? { p: o.clone().addScaledVector(d, t), casa: false } : null;
}
function volar(b, tb, fov, seg, camina) { const dir = O.target.clone().sub(cam.position).normalize(), a = cam.position.clone(); O.enabled = false; O.minDistance = 0; O.maxDistance = 1e4; O.minPolarAngle = 0; O.maxPolarAngle = 3; vuelo = { a, b, ta: a.clone().addScaledVector(dir, b.distanceTo(tb)), tb, fa: cam.fov, fb: fov, t: 0, seg, plano: true, camina }; }
function reubica(x, z, lejos = 28) { if (Math.hypot(x - pcx, -z - pcy) > lejos) acerca(x, -z); FOCO.set(x, piso_(x, z), z); const e = 78; Object.assign(sol.shadow.camera, { left: -e, right: e, top: e, bottom: -e }); sol.shadow.camera.updateProjectionMatrix(); let m = 48, k = 0; for (const { n, casa: c } of INFO) { const d = Math.hypot(x - c.cen[0], -z - c.cen[1]); if (d < m) { m = d; k = n; } } if (k !== vecina) { vecina = k; amuebla(k); ponLuces(k || null); } if (modoSol) pintaSol(true); else ponLuz(luz); }
function acercate(h) {
  const o = cam.position, f = V(0, 0, 0); if (!h) { if (!pie) return; cam.getWorldDirection(f); h = { p: o.clone().addScaledVector(f.setY(0).normalize(), 18), casa: false }; }
  const d = o.distanceTo(h.p);
  if (!pie && d * .42 > 26) { const q = o.clone().lerp(h.p, .58); q.y = Math.max(q.y, piso_(q.x, q.z) + 14); if (d < 170) reubica(h.p.x, h.p.z); volar(q, h.p.clone(), 46, 1.25, false); return; }
  f.set(h.p.x - o.x, 0, h.p.z - o.z); let l = f.length(); if (l < .8) { cam.getWorldDirection(f); f.y = 0; } f.normalize();
  l = pie ? Math.max(0, Math.min(l - (h.casa ? 2.6 : .4), 45)) : Math.max(0, l - (h.casa ? 12 : 5)); let x = o.x + f.x * l, z = o.z + f.z * l;
  for (let i = 0; i < 60 && chocan(x, z, 1); i++) { x -= f.x * .7; z -= f.z * .7; }
  // al bajar, si una loma tapa lo que se tocó, se llega un poco más cerca
  const ve_ = () => limpio(V(x, piso_(x, z) + OJO, z), V(h.p.x, piso_(h.p.x, h.p.z) + (h.casa ? 1.6 : .4), h.p.z)); for (let i = 0; i < 16 && !pie && !ve_() && Math.hypot(h.p.x - x, h.p.z - z) > 3 && !chocan(x + f.x, z + f.z, 2.2); i++) { x += f.x * .7; z += f.z * .7; }
  const y = piso_(x, z) + OJO, camina = pie, dh = Math.max(4, Math.hypot(h.p.x - x, h.p.z - z)), inc = lim((piso_(h.p.x, h.p.z) + (h.casa ? 2 : 1.2) - y) / dh, -.22, .42); reubica(x, z); pie = true; document.body.classList.add('pie'); volar(V(x, y, z), V(x + f.x * .3, y + inc * .3, z + f.z * .3), fovPie(), camina ? lim(l / 11, .6, 2.6) : 1.9, camina); pista('Arrastra para mirar, doble toque para caminar hasta ahí');
}
function sube() {
  if (vuelo) return; const f = cam.getWorldDirection(V(0, 0, 0));
  if (pie) { f.y = 0; f.normalize(); const t = cam.position.clone().addScaledVector(f, 14), b = cam.position.clone().addScaledVector(f, -34); t.y = piso_(t.x, t.z); b.y = Math.max(piso_(b.x, b.z) + 16, t.y + 34); pie = false; document.body.classList.remove('pie'); volar(b, t, 46, 1.6, false); }
  else { const v = cam.position.clone().sub(O.target), l = v.length(); if (l > 330) { ve('orbita'); return; } volar(O.target.clone().addScaledVector(v, 1.9), O.target.clone(), 46, 1.1, false); }
}
function pista(t) { const e = $('#pista'); e.textContent = t; e.classList.add('on'); clearTimeout(pistaT); pistaT = setTimeout(() => e.classList.remove('on'), 5200); }
function pasoLibre(dt) {
  if (!vuelo && pie) {
    const f = cam.getWorldDirection(V(0, 0, 0)); if (girar) { const v = O.target.clone().sub(cam.position).applyAxisAngle(Y1, -girar * dt * 1.3); O.target.copy(cam.position).add(v); }
    if (andar) { f.y = 0; f.normalize().multiplyScalar(andar * 6.5 * dt); const x = cam.position.x + f.x, z = cam.position.z + f.z; if (!chocan(x, z, 1.3) && Math.abs(x) < 230 && Math.abs(z) < 230) { cam.position.x = x; cam.position.z = z; O.target.x += f.x; O.target.z += f.z; if (Math.hypot(x - pcx, -z - pcy) > 40) reubica(x, z); } }
    const dy = (piso_(cam.position.x, cam.position.z) + OJO - cam.position.y) * Math.min(1, dt * 9); cam.position.y += dy; O.target.y += dy;
  } else if (!vuelo) { const t = O.target, x = lim(t.x, -170, 170), z = lim(t.z, -160, 190), m = V(x - t.x, (piso_(x, z) + 1 - t.y) * Math.min(1, dt * 4), z - t.z); t.add(m); cam.position.add(m); }
  if ((miraLote -= dt) < 0) { miraLote = .3; const p = pie ? cam.position : O.target, L = lotDe(p.x, -p.z), por = !L && enPor(p.x, -p.z, 5), k = L ? L.n : por ? 'por' : '', e = $('#aqui'); if (e.dataset.k !== String(k)) { e.dataset.k = k; e.classList.toggle('on', !!k); if (k) e.innerHTML = `<span>${L ? `Lote ${k}` : 'Portería'}</span>${L ? (L.vend ? 'Vendido' : num(L.area) + ' m²') : 'Ingreso'}<b>Ver</b>`; } }
}
{ let t0 = 0, x0 = 0, y0 = 0, tu = 0, xu = 0, yu = 0; const c = R.domElement;
  c.addEventListener('pointerdown', e => { if (!e.isPrimary) { tu = t0 = 0; return; } t0 = e.timeStamp; x0 = e.clientX; y0 = e.clientY; });
  c.addEventListener('pointerup', e => { const t = e.timeStamp; if (!e.isPrimary || t - t0 > 280 || Math.hypot(e.clientX - x0, e.clientY - y0) > 14) { tu = 0; return; } if (t - tu < 380 && Math.hypot(e.clientX - xu, e.clientY - yu) < 36) { tu = 0; doble(e.clientX, e.clientY); } else { tu = t; xu = e.clientX; yu = e.clientY; } }); }
function doble(x, y) { if (intro || ['dentro', 'terraza', 'recepcion'].includes(vista) || vista === 'libre' && vuelo) return; const h = toca(x, y); if (vista !== 'libre') { if (!h) return; entra('todo', 'libre', .01); } acercate(h); }
{ const a = $('#av'), al = () => acercate(toca(ANCHO / 2, ALTO * .5)); let t = 0; a.onpointerdown = e => { t = performance.now(); if (pie && !vuelo) { andar = 1; a.setPointerCapture(e.pointerId); } }; const fin = () => { andar = 0; }; a.onpointerup = a.onpointercancel = a.onlostpointercapture = fin; a.onclick = () => { fin(); if (vuelo) return; if (!pie) al(); else if (performance.now() - t < 260) acercate(null); }; a.oncontextmenu = e => e.preventDefault(); $('#su').onclick = sube; $('#aqui').onclick = e => { const k = e.currentTarget.dataset.k; if (k) entra(k === 'por' ? k : +k); }; }
const TEC = { ArrowUp: [1, 0], KeyW: [1, 0], ArrowDown: [-1, 0], KeyS: [-1, 0], ArrowLeft: [0, -1], KeyA: [0, -1], ArrowRight: [0, 1], KeyD: [0, 1] };
addEventListener('keydown', e => { const k = TEC[e.code]; if (!k || vista !== 'libre' || !pie || e.target.closest?.('input,#sel')) return; e.preventDefault(); if (k[0]) andar = k[0]; else girar = k[1]; }); addEventListener('keyup', e => { const k = TEC[e.code]; if (k) k[0] ? andar = 0 : girar = 0; }); addEventListener('blur', () => { andar = girar = 0; });

/* ---------- cuadro a cuadro ---------- */
let ant = performance.now(); const F = [], mira = V(0, 0, 0);
function paso1(dt) {
  viento.value += dt; andaSol(dt); if (estado !== meta) aplica(lim(estado + Math.sign(meta - estado) * dt / (meta < estado ? 1.6 : deCerca() ? 2.6 : 4.6), 0, 1));
  if (intro) pasoIntro(dt);
  else if (vuelo) { const v = vuelo; v.t = Math.min(1, v.t + dt / v.seg); const s = v.t < .5 ? 4 * v.t ** 3 : 1 - (-2 * v.t + 2) ** 3 / 2; cam.position.lerpVectors(v.a, v.b, s); const d = Math.hypot(v.a.x - v.b.x, v.a.z - v.b.z); if (!v.plano) cam.position.y += Math.sin(Math.PI * s) * Math.min(34, d * .16); O.target.lerpVectors(v.ta, v.tb, s); if (v.camina) { const y = piso_(cam.position.x, cam.position.z) + OJO - cam.position.y; cam.position.y += y; O.target.y += y; } cam.fov = v.fa + (v.fb - v.fa) * s; cam.lookAt(O.target); if (v.t === 1) { vuelo = null; O.enabled = true; limites(); } }
  else { O.update(dt); if (vista === 'libre') pasoLibre(dt); if (vista !== 'dentro') { const m = (estado > .5 ? conCasa : altura)(cam.position.x, -cam.position.z) + 1.2; if (cam.position.y < m) cam.position.y = m; } }
  const y = cam.position.y; uAlto.value = sua(1500, 4300, y); remoto.visible = y > 480; bosqueLejos.forEach(m => m.visible = y < 4300);
  cam.near = y > 420 ? y * .03 : .15; cam.far = 5200 + y * 1.9; cam.updateProjectionMatrix(); E.fog.density = nieblaD * Math.min(1, 210 / Math.max(1, y));
  cam.getWorldDirection(mira); if (Math.abs(mira.y) > .995) mira.copy(cam.up).applyQuaternion(cam.quaternion); $('#br svg').style.transform = `rotate(${-Math.atan2(mira.x, -mira.z) * 180 / Math.PI}deg)`;
  linderos.visible = sitio === 'todo' && !pie; lindero.visible = !deCerca() && esLote(); mat.fuego.opacity = .82 + Math.sin(viento.value * 9) * .1; rotulos(); CP.render(dt);
}
function cuadro(t) { const dt = Math.min(.05, (t - ant) / 1000); F.push(t - ant); if (F.length > 90) F.shift(); ant = t; paso1(dt); if (!vuelo && !intro && ++estable > 100) { estable = 0; const f = F.reduce((a, b) => a + b, 0) / F.length, p = R.getPixelRatio(); if (f > 42 && p > .9) { R.setPixelRatio(Math.max(.85, p * .8)); mide(); F.length = 0; } } requestAnimationFrame(cuadro); }
let estable = 0;   // si el equipo va lento, baja la resolución de a poco
const manual = Q.has('manual'); mide(); aplica(0); progreso(96); await respiro();
const ini = Q.get('lote') ? (isNaN(Q.get('lote')) ? Q.get('lote') : +Q.get('lote')) : 'todo';
ponCasa(Q.has('sincasa') ? 0 : 1); aplica(meta); luz = Q.get('luz') || 'oro'; ponLuz(luz); cam.position.set(-120, 195, -290); O.target.copy(CP0); entra(ini, Q.get('v') || 'orbita', .01);
if (!Q.has('ya')) { if (ini === 'todo' && !matchMedia('(prefers-reduced-motion:reduce)').matches) abreIntro(); await R.compileAsync(E, cam); } else for (let i = 0; i < 3; i++) paso1(.05);
if (Q.has('intro')) { abreIntro(); pasoIntro(+Q.get('intro')); }
paso1(.001); progreso(100); $('#car').classList.add('off'); if (Q.has('ya')) $('#car').remove(); ant = performance.now(); if (!manual) requestAnimationFrame(cuadro);
if (Q.has('sol')) { ponSol(+(Q.get('dia') || 355), +Q.get('sol')); if (Q.has('ya')) paso1(.02); }
window.V16 = { doble, sube, toca, pie: () => pie, anda: (v, g = 0) => { andar = v; girar = g; }, E, R, INFO, entra, ponSol, solEn, horizonte, fps: () => 1000 / (F.reduce((a, b) => a + b, 0) / F.length), info: R.info, ve, ponCasa, ponLuz, cam, O, paso: paso1, avanza: s => { for (let i = 0; i < s * 20; i++) paso1(.05); } };
