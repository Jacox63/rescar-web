// Constructor de casas y portería. Local: x hacia la fachada principal, y arriba, z hacia el costado izquierdo mirando el paisaje.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function taller(mat) {
  // cada lote combina su tono de piedra, de madera y de cubierta metálica
  const TONO = { 1: ['piedra', 'madera', 'mNegro'], 2: ['piedraC', 'madera', 'mBronce'], 3: ['piedra', 'madera', 'mGrafito'], 4: ['piedraO', 'madera', 'mNegro'], 5: ['piedraC', 'madera', 'mZinc'], 6: ['piedra', 'madera', 'mNegro'], 7: ['piedraO', 'oscura', 'mGrafito'], 8: ['piedraC', 'madera', 'mBronce'], 9: ['piedra', 'oscura', 'mBronce'], 10: ['piedraO', 'madera', 'mNegro'], 11: ['piedraC', 'oscura', 'mGrafito'], 12: ['piedra', 'oscura', 'mNegro'], 13: ['piedraC', 'madera', 'mGrafito'], 14: ['piedra', 'madera', 'mBronce'], 15: ['piedraO', 'madera', 'mGrafito'], 16: ['piedra', 'madera', 'mGrafito'] };
  let bolsa = null, T3 = { p: mat.piedra, m: mat.madera, t: mat.mGrafito }; const M = [], tono = n => { const [p, m, t] = TONO[n]; T3 = { p: mat[p], m: mat[m], t: mat[t] }; };                                  // geometría acumulada por material y pila de transformaciones
  const suelta = g => (g.index ? g.toNonIndexed() : g);
  const mete = (g, m, s = true) => { g = suelta(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); for (let i = M.length - 1; i >= 0; i--) g.applyMatrix4(M[i]); const k = m.uuid + s; if (!bolsa.has(k)) bolsa.set(k, { m, s, L: [] }); bolsa.get(k).L.push(g); return g; };
  const cierra = () => { const G = new THREE.Group(); bolsa.forEach(({ m, s, L }) => { const q = new THREE.Mesh(mergeGeometries(L), m); L.forEach(g => g.dispose()); q.castShadow = s && m !== mat.vidrio; q.receiveShadow = m !== mat.vidrio; if (m === mat.glow) q.userData.glow = true; if (m === mat.fuego) q.userData.fuego = true; G.add(q); }); bolsa = null; return G; };
  const abre = () => { bolsa = new Map(); };
  const con = (x, z, g, f) => { M.push(new THREE.Matrix4().makeRotationY(g * Math.PI / 2).setPosition(x, 0, z)); f(); M.pop(); };
  const escUV = (g, e = 1) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); b > a && b > c ? u.setXY(i, p.getX(i) * e, p.getZ(i) * e) : a > c ? u.setXY(i, p.getZ(i) * e, p.getY(i) * e) : u.setXY(i, p.getX(i) * e, p.getY(i) * e); } return g; };
  const techoUV = g => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? u.setXY(i, p.getZ(i), p.getX(i)) : u.setXY(i, p.getX(i), p.getZ(i)); return g; };
  const caja = (x0, x1, y0, y1, z0, z1, m, s = true) => { if (x1 - x0 < .002 || y1 - y0 < .002 || z1 - z0 < .002) return; const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); mete(escUV(g, .9), m, s); };
  const blando = (x, y, z, w, h, d, m, r = .08, gy = 0) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, h / 2 - .001, w / 2 - .001, d / 2 - .001)); g.rotateY(gy); g.translate(x, y + h / 2, z); mete(g, m); };
  const extr = (pts, a, b, hoyos = []) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); hoyos.forEach(h => s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p))))); const g = new THREE.ExtrudeGeometry(s, { depth: b - a, bevelEnabled: false }); g.translate(0, 0, a); return suelta(g); };
  const voltea = g => { const f = n => { const A = g.attributes[n], a = A.array, k = A.itemSize; for (let i = 0; i < a.length; i += 3 * k) for (let j = 0; j < k; j++) { const t = a[i + k + j]; a[i + k + j] = a[i + 2 * k + j]; a[i + 2 * k + j] = t; } }; ['position', 'uv', 'normal'].forEach(f); g.computeVertexNormals(); return g; };
  // prismas: Z = perfil (x,y) extendido en z; X = perfil (z,y) extendido en x
  const prZ = (pts, a, b, m, s = true, uv = escUV, hoyos) => { const g = extr(pts, a, b, hoyos); g.computeVertexNormals(); mete(uv(g, .9), m, s); };
  const prX = (pts, a, b, m, s = true, uv = escUV, hoyos) => { const g = extr(pts, a, b, hoyos), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i), p.getY(i), p.getX(i)); voltea(g); mete(uv(g, .9), m, s); };

  /* ---------- cubiertas ---------- */
  const costillas = (eje, a0, a1, b0, b1, y0, y1, e) => { const L = Math.hypot(b1 - b0, y1 - y0), ang = Math.atan2(y1 - y0, b1 - b0); for (let a = a0 + .28; a < a1; a += .52) { const g = new THREE.BoxGeometry(eje === 'x' ? .035 : L, .045, eje === 'x' ? L : .035); if (eje === 'x') g.rotateX(-ang); else g.rotateZ(ang); g.translate(eje === 'x' ? a : (b0 + b1) / 2, (y0 + y1) / 2 + e + .02, eje === 'x' ? (b0 + b1) / 2 : a); mete(g, T3.t, false); } };
  function techo(v) {
    const [x0, x1, z0, z1] = v.r, t = v.t, h = v.h, al = t.al, sa = Array.isArray(t.sale) ? t.sale : [al, t.sale ?? al], mt = T3.t, barro = false, e = t.e || .16;
    if (t.t === 'dos') {
      const X = t.eje === 'x', b0 = X ? z0 : x0, b1 = X ? z1 : x1, a0 = (X ? x0 : z0) - sa[0], a1 = (X ? x1 : z1) + sa[1], c = (b0 + b1) / 2, m = (t.cu - h) / (c - b0), ya = h - al * m, pr = X ? prX : prZ;
      pr([[b0 - al, ya], [c, t.cu], [b1 + al, ya], [b1 + al, ya + e], [c, t.cu + e], [b0 - al, ya + e]], a0, a1, mt, true, techoUV);
      pr([[b0 - al + .05, ya - .06], [c, t.cu - .06], [b1 + al - .05, ya - .06], [b1 + al - .05, ya], [c, t.cu], [b0 - al + .05, ya]], a0 + .05, a1 - .05, mat.cieloR);
      if (!barro) { costillas(X ? 'x' : 'z', a0, a1, b0 - al, c, ya, t.cu, e); costillas(X ? 'x' : 'z', a0, a1, c, b1 + al, t.cu, ya, e); } else { const R = .13; const g = new THREE.CylinderGeometry(R, R, a1 - a0, 8); if (X) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2); g.translate(X ? (a0 + a1) / 2 : c, t.cu + e, X ? c : (a0 + a1) / 2); mete(g, mat.barroL); }
    } else if (t.t === 'cuatro') {
      const a0 = x0 - al, a1 = x1 + sa[1] + al, c0 = z0 - al, c1 = z1 + al, half = (a1 - a0) / 2, xm = (a0 + a1) / 2, y0 = h + .02, P = [[a0, y0, c0], [a1, y0, c0], [a1, y0, c1], [a0, y0, c1], [xm, t.cu, c0 + half], [xm, t.cu, c1 - half]];
      const T = [[1, 4, 5], [1, 5, 2], [3, 5, 4], [3, 4, 0], [0, 4, 1], [2, 5, 3]], g = new THREE.BufferGeometry(); let q = T.flatMap(f => f.flatMap(i => [P[i][0], P[i][1] + .1, P[i][2]]));
      g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.length / 3 * 2), 2)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) voltea(g); mete(techoUV(g), mt);
      caja(a0, a1, y0, y0 + .1, c0, c1, T3.t); caja(a0 + .06, a1 - .06, y0 - .05, y0, c0 + .06, c1 - .06, mat.cieloR);
      const cumb = (p, r) => { const a = new THREE.Vector3(...p), b = new THREE.Vector3(...r), l = a.distanceTo(b), k = new THREE.CylinderGeometry(.12, .12, l, 7); k.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); const c = a.add(b).multiplyScalar(.5); k.translate(c.x, c.y + .1, c.z); mete(k, T3.t); };
      cumb(P[4], P[5]); cumb(P[0], P[4]); cumb(P[1], P[4]); cumb(P[2], P[5]); cumb(P[3], P[5]);
    } else if (t.t === 'aleta') {
      const m = (t.h2 - h) / (x1 - x0), a = x0 - sa[0], b = x1 + sa[1], ya = h - m * sa[0], yb = t.h2 + m * sa[1];
      prZ([[a, ya], [b, yb], [b, yb + e], [a, ya + e]], z0 - al, z1 + al, mt, true, techoUV); prZ([[a + .05, ya - .06], [b - .05, yb - .06], [b - .05, yb], [a + .05, ya]], z0 - al + .05, z1 + al - .05, mat.cieloR); costillas('z', z0 - al, z1 + al, a, b, ya, yb, e);
    } else { caja(x0 - sa[0], x1 + sa[1], h, h + e, z0 - al, z1 + al, mt); caja(x0 - sa[0] + .06, x1 + sa[1] - .06, h - .05, h, z0 - al + .06, z1 + al - .06, mat.cieloR); }
  }

  /* ---------- muros ---------- */
  function muros(v) {
    const [x0, x1, z0, z1] = v.r, t = v.t, h = v.h, G = .22, pal = { m: T3.m, p: T3.p, b: T3.p, c: T3.p, o: mat.oscura };
    for (const lado of ['f', 'b', 'l', 'd']) {
      const T = v[lado]; if (!T || !T.length) continue;
      const fr = lado === 'f' || lado === 'b', s0 = fr ? z0 : x0, s1 = fr ? z1 : x1, c = (s0 + s1) / 2, L = s1 - s0;
      const top = s => t.t === 'dos' && (t.eje === 'x') === fr ? h + (t.cu - h) * (1 - Math.abs(s - c) / (L / 2)) - .03 : t.t === 'aleta' ? (fr ? (lado === 'f' ? t.h2 : h) : h + (t.h2 - h) * (s - x0) / (x1 - x0)) : h;
      const pr = fr ? prX : prZ, pl = lado === 'f' ? x1 : lado === 'b' ? x0 : lado === 'l' ? z1 : z0, dir = lado === 'f' || lado === 'l' ? -1 : 1;   // el muro crece hacia adentro
      const N = (a, b) => dir > 0 ? [pl + a, pl + b] : [pl - b, pl - a];
      const perfil = (a, b, y) => { const P = [[a, y], [b, y], [b, Math.max(y + .02, top(b))]]; if (a < c && b > c && t.t === 'dos') P.push([c, top(c)]); P.push([a, Math.max(y + .02, top(a))]); return P; };
      const bar = (a, b, y, Y, n0, n1, m, s = true) => { const [p, q] = N(n0, n1); fr ? caja(p, q, y, Y, a, b, m, s) : caja(a, b, y, Y, p, q, m, s); };
      const vidrio = (a, b, y, alto) => { const [p, q] = N(.1, .112); alto ? pr(perfil(a, b, y), p, q, mat.vidrio, false) : bar(a, b, y, alto === 0 ? y : 2.2, .1, .112, mat.vidrio, false); };
      let macizo = T3.m;
      for (const [u, w, k] of T) if (pal[k]) { macizo = pal[k]; break; }
      for (const [u, w, k] of T) {
        const a = s0 + L * u, b = s0 + L * w;
        if (pal[k]) { const [p, q] = N(0, G); pr(perfil(a, b, 0), p, q, pal[k]); macizo = pal[k]; }
        else if (k === 'v') { vidrio(a, b, .03, 1); bar(a, b, 0, .07, .04, .16, mat.negro); const alto = Math.min(top(a), top(b)) > h + .3 || top(c) > h + .6; if (alto) bar(a, b, h - .08, h + .03, .04, .16, mat.negro); else bar(a, b, h - .09, h, .04, .16, mat.negro); const n = Math.max(1, Math.round((b - a) / 1.7)); for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; bar(s - .03, s + .03, 0, top(Math.min(b - .03, Math.max(a + .03, s))) - .02, .04, .16, mat.negro); } bar(a + .05, b - .05, .1, Math.min(h - .1, 2.6), .5, .51, mat.glow, false); }
        else if (k === 'w') { const [p, q] = N(0, G); bar(a, b, 0, .95, 0, G, macizo); pr(perfil(a, b, 2.2), p, q, macizo); bar(a, b, .95, 2.2, .1, .112, mat.vidrio, false); bar(a, b, .95, 1.01, .05, .17, mat.negro); bar(a, b, 2.14, 2.2, .05, .17, mat.negro); const n = Math.max(1, Math.round((b - a) / 1.2)); for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; bar(s - .03, s + .03, .95, 2.2, .05, .17, mat.negro); } bar(a + .04, b - .04, 1, 2.16, .4, .41, mat.glow, false); }
        else if (k === 'g') { const [p, q] = N(0, G); pr(perfil(a, b, 2.4), p, q, macizo); bar(a, b, 0, 2.4, .12, .2, mat.negro); for (let y = .06; y < 2.35; y += .2) bar(a + .04, b - .04, y, y + .16, .07, .12, mat.liston, false); }
        else if (k === 'e') { const [p, q] = N(0, G); pr(perfil(a, b, 2.5), p, q, macizo); const d = Math.min(1.25, (b - a) * .62); bar(a, a + d, 0, 2.5, .06, .14, mat.roble); bar(a + d - .12, a + d - .08, .6, 1.9, 0, .06, mat.negro); bar(a + d, b, .02, 2.5, .1, .112, mat.vidrio, false); bar(a + d, a + d + .05, 0, 2.5, .05, .17, mat.negro); }
      }
    }
  }
  const chimenea = ([x, z, , alto]) => { caja(x - 1.15, x + 1.15, -.4, alto, z - .55, z + .55, T3.p); caja(x - .85, x + .85, .35, 1.15, z + .5, z + .57, mat.negro); caja(x - 1.25, x + 1.25, alto, alto + .13, z - .65, z + .65, mat.negro); const g = new THREE.PlaneGeometry(1.3, .42); g.translate(x, .6, z + .585); mete(g, mat.fuego, false); };

  /* ---------- muebles ---------- */
  const mueble = {
    sala() { blando(-1.6, 0, 0, 1, .42, 3.4, mat.lino, .1); blando(-2, .3, 0, .24, .5, 3.4, mat.lino, .1); blando(-1.5, .4, -.85, .8, .16, 1.5, mat.lana, .07); blando(-1.5, .4, .85, .8, .16, 1.5, mat.lana, .07); blando(-1.8, .5, -1.3, .16, .42, .5, mat.verde, .07, .15); blando(-1.8, .5, 1.3, .16, .42, .5, mat.lana, .07, -.2); for (const s of [-1, 1]) { blando(1.1, 0, s * .8, .85, .4, .85, mat.verde, .1, s * .15); blando(1.45, .3, s * .85, .2, .45, .85, mat.verde, .09, s * .15); } blando(-.2, .015, 0, 3.7, .02, 4, mat.lana, .005); blando(-.25, .06, 0, .85, .3, 1.4, mat.roble, .04); },
    comedor() { blando(0, .72, 0, 1.05, .05, 2.7, mat.roble, .02); [[-.35, -1], [.35, -1], [-.35, 1], [.35, 1]].forEach(([x, z]) => blando(x, 0, z, .07, .72, .07, mat.negro, .01)); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = -1 + i * .67; blando(s * .8, .42, z, .46, .06, .46, mat.lino, .03); blando(s * 1.01, .45, z, .05, .42, .44, mat.roble, .02); [[-.18, -.18], [.18, -.18], [-.18, .18], [.18, .18]].forEach(([a, b]) => caja(s * .8 + a - .015, s * .8 + a + .015, 0, .43, z + b - .015, z + b + .015, mat.roble)); } for (let i = 0; i < 3; i++) { const g = new THREE.SphereGeometry(.12, 18, 12); g.translate(0, 1.95, -.85 + i * .85); mete(g, mat.luz, false); caja(-.005, .005, 2.05, 2.75, -.855 + i * .85, -.845 + i * .85, mat.negro, false); } },
    cocina() { caja(-1.7, -1.1, 0, .9, -2.2, 2.2, mat.roble); caja(-1.72, -1.07, .9, .94, -2.22, 2.22, mat.losa); caja(-1.7, -1.12, .94, 2.4, 1, 2.2, mat.roble); caja(-1.7, -1.35, 1.6, 1.64, -2.2, 1, mat.roble); caja(.1, 1, 0, .88, -1.4, 1.4, mat.piedra); caja(-.02, 1.14, .88, .94, -1.52, 1.52, mat.losa); [-1, 0, 1].forEach(z => { blando(1.5, .62, z, .4, .06, .4, mat.lino, .03); caja(1.48, 1.52, 0, .62, z - .02, z + .02, mat.negro); const g = new THREE.CylinderGeometry(.06, .11, .22, 18); g.translate(.5, 2.1, z); mete(g, mat.cobre, false); caja(.496, .504, 2.2, 2.7, z - .004, z + .004, mat.negro, false); }); },
    cama() { blando(-.2, 0, 0, 2.1, .36, 2, mat.roble, .04); blando(-.15, .3, 0, 2, .28, 1.9, mat.lino, .1); blando(.3, .45, 0, 1.1, .16, 1.94, mat.lana, .07); caja(-1.46, -1.3, 0, 1.2, -1.5, 1.5, mat.madera); blando(-.98, .55, -.45, .42, .16, .7, mat.lino, .07); blando(-.98, .55, .45, .42, .16, .7, mat.lino, .07); },
    tumbonas() { blando(-.7, 0, 0, .95, .34, 2.6, mat.roble, .03); blando(-.68, .32, 0, .86, .18, 2.5, mat.lino, .07); blando(-1.05, .43, 0, .18, .42, 2.5, mat.lino, .07); for (const s of [-1, 1]) { blando(.75, 0, s * 1, .8, .34, .8, mat.roble, .03, s * .3); blando(.75, .32, s * 1, .76, .16, .76, mat.lana, .07, s * .3); } blando(.35, 0, 0, .8, .28, 1, mat.losa, .05); } };

  /* ---------- casa por datos ---------- */
  // estructura metálica a la vista: columnas en H, vigas de borde y cabios que sostienen el alero
  const colH = (x, z, y0, y1) => { caja(x - .09, x + .09, y0, y1, z - .012, z + .012, mat.acero); caja(x - .09, x - .066, y0, y1, z - .09, z + .09, mat.acero); caja(x + .066, x + .09, y0, y1, z - .09, z + .09, mat.acero); };
  const viga = (a, b, alto = .24) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q), d = q.clone().sub(p).normalize(), k = p.add(q).multiplyScalar(.5), giro = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(), d).normalize(), new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize())); for (const [h, w, y] of [[alto, .024, 0], [.026, .15, alto / 2], [.026, .15, -alto / 2]]) { const g = new THREE.BoxGeometry(l, h, w); g.translate(0, y, 0); g.applyQuaternion(giro); g.translate(k.x, k.y, k.z); mete(g, mat.acero); } };
  function estructura(v) {
    const [x0, x1, z0, z1] = v.r, t = v.t, h = v.h, vid = (v.f || []).some(q => q[2] === 'v'); if (!vid || t.t === 'cuatro') return; const al = t.al, vf = Array.isArray(t.sale) ? t.sale[1] : t.sale ?? al; if (vf < .5) return;
    if (t.t === 'dos' && t.eje === 'x') { const c = (z0 + z1) / 2, m = (t.cu - h) / (c - z0), a = al * .55, y = h - a * m - .2, xs = vf > 2 ? [x1 + vf - .3, x1 + .3] : [x1 + vf - .22]; xs.forEach((x, i) => { if (!i) for (const s of [z0 - a, z1 + a]) colH(x, s, -.9, y); viga([x, y, z0 - a], [x, t.cu - .2, c]); viga([x, t.cu - .2, c], [x, y, z1 + a]); }); viga([x1 - .4, t.cu - .24, c], [x1 + vf - .1, t.cu - .24, c]); if (vf > 2) for (const s of [z0 - a, z1 + a]) viga([x1, y, s], [x1 + vf - .3, y, s]); }
    else { const m = t.t === 'aleta' ? (t.h2 - h) / (x1 - x0) : t.t === 'dos' ? -(t.cu - h) / ((x1 - x0) / 2) : 0, yf = t.t === 'aleta' ? t.h2 : h, x = x1 + vf - .3, y = q => yf + m * (q - x1) - .19, L = z1 - z0, n = Math.max(1, Math.round(L / 4.2)); for (let i = 0; i <= n; i++) { const z = z0 + .1 + (L - .2) * i / n; colH(x, z, -.9, y(x) - .12); viga([x1 - .1, y(x1), z], [x1 + vf - .06, y(x1 + vf), z], .18); } viga([x, y(x) - .06, z0 - al * .6], [x, y(x) - .06, z1 + al * .6], .22); }
  }
  function fuera(c) {
    tono(c.n); abre();
    c.vol.forEach(v => { const [a, b, d, e] = v.r; caja(a - .4, b + .4, -.95, -.045, d - .4, e + .4, mat.losa); caja(a, b, -.045, .01, d, e, mat.piso, false); muros(v); techo(v); estructura(v); });
    c.terr.forEach(t => {
      const [a, b, d, e] = t.r; caja(a, b + .25, -.95, -.05, d - .2, e + .2, mat.losa); caja(a, b, -.05, .015, d, e, t.libre ? mat.losa : mat.roble, false);
      if (t.t === 'pergola') { for (const x of [a + .12, b - .12]) for (const z of [d + .1, e - .1]) if (x > a + 1) caja(x - .06, x + .06, 0, 2.6, z - .06, z + .06, mat.negro); caja(b - .2, b - .04, 2.6, 2.76, d, e, mat.negro); caja(a, b, 2.6, 2.76, d, d + .12, mat.negro); caja(a, b, 2.6, 2.76, e - .12, e, mat.negro); for (let z = d + .25; z < e - .1; z += .28) caja(a, b - .05, 2.62, 2.75, z, z + .055, mat.liston, false); }
      if (t.post) { const v = c.vol[0], n = t.post === 1 ? 2 : t.post, x = b - .16; for (let i = 0; i < n; i++) { const z = d + .12 + (e - d - .24) * i / (n - 1); caja(x - .08, x + .08, 0, v.h, z - .08, z + .08, mat.acero); } caja(x - .08, x + .08, v.h - .2, v.h, d, e, mat.acero); }
    });
    (c.agua || []).forEach(([a, b, d, e]) => { caja(a - .3, b + .3, -.6, -.03, d - .3, d, mat.losa); caja(a - .3, b + .3, -.6, -.03, e, e + .3, mat.losa); caja(a - .3, a, -.6, -.03, d, e, mat.losa); caja(b, b + .3, -.6, -.03, d, e, mat.losa); caja(a, b, -.6, -.09, d, e, mat.agua, false); });
    if (c.chim) chimenea(c.chim); return cierra();
  }
  const dentro = c => { abre(); c.mob.forEach(([t, x, z, g]) => con(x, z, g || 0, mueble[t])); return cierra(); };

  /* ---------- casa del lote 16 (en L), aprobada ---------- */
  const vano = (x0, x1, y0, y1, z, n, eje = 'x') => { const G = (a0, a1, b0, b1, c0, c1, m, s) => eje === 'x' ? caja(a0, a1, b0, b1, z + c0, z + c1, m, s) : caja(z + c0, z + c1, b0, b1, a0, a1, m, s); G(x0, x1, y0, y1, -.008, .008, mat.vidrio, false); G(x0, x1, y0, y0 + .06, -.05, .05, mat.negro); G(x0, x1, y1 - .06, y1, -.05, .05, mat.negro); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; G(x - .0275, x + .0275, y0, y1, -.05, .05, mat.negro); } };
  function fuera16() {
    tono(16); abre(); const A0 = -8, A1 = 21, Z0 = -7.5, Z1 = .5, AL = 2.9, CU = 5.3, zc = (Z0 + Z1) / 2;
    const tim = (b0, b1, y0, y1, a0, a1, m, X) => (X ? prX : prZ)([[b0, y0], [b1, y0], [(b0 + b1) / 2, y1]], a0, a1, m);
    caja(A0 - .5, A1 + .5, -.75, -.04, Z0 - .5, Z1 + .4, mat.losa); caja(.4, 20.2, -.75, -.05, .5, 7.3, mat.losa); caja(-1, A1, -.04, .01, Z0, Z1, mat.piso, false); caja(1, 11, -.04, .01, .5, 6.5, mat.piso, false);
    caja(A0, -1, 0, AL, Z0, Z0 + .22, mat.madera); caja(-1, 4, 0, AL, Z0, Z0 + .22, mat.piedra); caja(4, 14.6, 0, AL, Z0, Z0 + .22, mat.madera); caja(14.6, 18.6, 0, AL, Z0, Z0 + .22, mat.piedra); vano(18.6, 20.9, .02, AL, Z0 + .1, 2);
    caja(-1.15, -.95, 0, AL, Z0, Z1, mat.pared); caja(A0, A0 + .2, 0, AL, Z0, Z1, mat.madera); caja(A0, -7.4, 0, AL, Z1 - .2, Z1, mat.madera); caja(-1.7, -1, 0, AL, Z1 - .2, Z1, mat.madera); caja(-7.4, -1.7, 2.45, AL, Z1 - .2, Z1, mat.madera); caja(-7.4, -1.7, 0, 2.45, Z1 - .16, Z1 - .1, mat.negro); for (let y = .1; y < 2.4; y += .22) caja(-7.36, -1.74, y, y + .17, Z1 - .11, Z1 - .06, mat.liston, false);
    caja(-1, 1, 0, AL, Z1 - .24, Z1, mat.piedra); caja(11, 11.6, 0, AL, Z1 - .24, Z1, mat.piedra); vano(11.6, 20.9, .02, 2.62, Z1 - .1, 6); caja(11.6, A1, 2.62, AL, Z1 - .24, Z1, mat.negro); vano(Z0 + .1, Z1 - .1, .02, AL, A1 - .1, 4, 'z'); [Z0 + .08, Z1 - .08].forEach(z => caja(A1 - .2, A1, 0, AL, z - .08, z + .08, mat.negro)); caja(4.4, 4.52, 0, AL, Z0, Z1 - .24, mat.interior); caja(4.5, 11, 0, AL, Z1 - .3, Z1 - .18, mat.interior); caja(4.4, 11.06, AL, AL + .08, Z0, Z1, mat.cieloR);
    techo({ r: [A0, A1, Z0, Z1], h: AL, t: { t: 'dos', eje: 'x', cu: CU, al: .75, sale: [.7, 1] } }); techo({ r: [1, 11, -3.4, .5], h: AL + .1, t: { t: 'dos', eje: 'z', cu: 5.75, al: 0, sale: [0, 0] } }); techo({ r: [1, 11, .5, 7.5], h: AL + .1, t: { t: 'dos', eje: 'z', cu: 5.75, al: .7, sale: [0, 0] } });
    tim(Z0, Z1, AL, CU - .04, A0, A0 + .2, mat.madera, 1); tim(Z0, Z1, AL, CU - .04, A1 - .11, A1 - .09, mat.vidrio, 1); tim(Z0, Z1, AL, CU - .04, 11, 11.08, mat.interior, 1); caja(A1 - .18, A1 - .02, AL - .05, AL + .07, Z0, Z1, mat.negro); [-5.5, -3.5, -1.5].forEach(z => caja(A1 - .15, A1 - .05, AL, AL + (CU - AL) * (1 - Math.abs(z - zc) / 4) - .05, z - .03, z + .03, mat.negro));
    caja(1, 1.22, 0, 3, .5, 6.5, mat.piedra); caja(5.94, 6.06, 0, 3, .5, 6.33, mat.interior); caja(10.78, 11, 0, 3, 5.9, 6.5, mat.piedra); vano(.6, 5.9, .02, 2.95, 10.9, 4, 'z'); vano(1.22, 10.78, .02, 3, 6.4, 6); tim(1.1, 10.9, 3, 5.7, 6.39, 6.41, mat.vidrio); caja(1.1, 10.9, 2.96, 3.06, 6.33, 6.47, mat.negro); [4.41, 6, 7.59].forEach(x => caja(x - .03, x + .03, 3, 3 + 2.7 * (1 - Math.abs(x - 6) / 4.9), 6.35, 6.45, mat.negro));
    caja(15.4, 17.8, -.4, 6.5, -8.2, -7.05, mat.piedra); caja(15.75, 17.45, .35, 1.15, -7.12, -6.98, mat.negro); caja(15.3, 17.9, 6.5, 6.64, -8.3, -6.95, mat.negro); { const g = new THREE.PlaneGeometry(1.3, .42); g.translate(16.6, .6, -6.95); mete(g, mat.fuego, false); }
    caja(11, 20.1, -.05, .02, .5, 7.2, mat.roble, false); [[11.3, 7], [15.6, 7], [19.9, 7]].forEach(([x, z]) => caja(x - .06, x + .06, 0, 2.72, z - .06, z + .06, mat.negro)); caja(11.1, 20.1, 2.7, 2.86, 6.9, 7.1, mat.negro); caja(11.1, 11.24, 2.7, 2.86, .5, 7.1, mat.negro); caja(19.96, 20.1, 2.7, 2.86, .5, 7.1, mat.negro); for (let x = 11.4; x < 20; x += .3) caja(x, x + .055, 2.71, 2.85, .5, 7, mat.liston);
    [[18, 20.6, .1, 2.5, -7.1, -7.09], [12, 20.6, .1, 2.5, .05, .06], [1.4, 10.6, .1, 2.5, 5.8, 5.81]].forEach(q => caja(...q, mat.glow, false)); caja(20.45, 20.46, .1, 2.6, -7.1, 0, mat.glow, false); return cierra();
  }
  function dentro16() {
    abre(); blando(16.6, 0, -1.35, 3.4, .42, 1, mat.lino, .1); blando(16.6, .3, -.93, 3.4, .5, .24, mat.lino, .1); blando(15.75, .4, -1.45, 1.5, .16, .8, mat.lana, .07); blando(17.45, .4, -1.45, 1.5, .16, .8, mat.lana, .07); blando(15.3, .5, -1.15, .5, .42, .16, mat.verde, .07, .15); blando(17.9, .5, -1.15, .5, .42, .16, mat.lana, .07, -.2);
    blando(14, 0, -3.1, .85, .4, .85, mat.verde, .1, 1.45); blando(13.66, .3, -3.06, .2, .45, .85, mat.verde, .09, -.12); blando(14, 0, -4.9, .85, .4, .85, mat.verde, .1, 1.7); blando(13.66, .3, -4.95, .2, .45, .85, mat.verde, .09, .12); blando(16.7, .02, -3.7, 4.6, .02, 3.9, mat.lana, .005); blando(16.7, .06, -3.7, 1.4, .3, .85, mat.roble, .04); blando(16.4, .36, -3.7, .34, .05, .26, mat.verde, .01);
    con(11.9, -3.4, 0, mueble.comedor);
    caja(4.6, 10.6, 0, .9, -7.25, -6.65, mat.roble); caja(4.6, 10.6, .9, .94, -7.28, -6.62, mat.losa); caja(4.6, 6.4, 0, 2.5, -7.27, -6.7, mat.roble); caja(6.4, 10.6, 1.62, 1.66, -7.27, -6.95, mat.roble); caja(6, 9.4, 0, .88, -4.7, -3.7, mat.piedra); caja(5.85, 9.55, .88, .94, -4.85, -3.55, mat.losa); [6.6, 7.7, 8.8].forEach(x => { blando(x, .62, -3.1, .4, .06, .4, mat.lino, .03); blando(x, 0, -3.1, .04, .62, .04, mat.negro, .01); const g = new THREE.CylinderGeometry(.06, .11, .22, 24); g.translate(x, 2.15, -4.2); mete(g, mat.cobre, false); caja(x - .004, x + .004, 2.25, 2.9, -4.204, -4.196, mat.negro, false); });
    for (const x of [3.6, 8.4]) con(x, 2.1, 3, mueble.cama);
    blando(15.2, 0, 1.5, 2.6, .36, .95, mat.roble, .03); blando(15.2, .34, 1.52, 2.5, .18, .86, mat.lino, .07); blando(15.2, .45, 1.12, 2.5, .42, .18, mat.lino, .07); blando(13, 0, 3, .85, .36, .85, mat.roble, .03, 1.2); blando(13, .34, 3, .8, .16, .8, mat.lana, .07, 1.2); blando(17.4, 0, 3, .85, .36, .85, mat.roble, .03, -1.2); blando(17.4, .34, 3, .8, .16, .8, mat.lana, .07, -1.2); blando(15.2, 0, 3.4, 1.2, .3, 1.2, mat.losa, .05); return cierra();
  }

  /* ---------- portería: planos de Vicaria Arquitectura, acabados del render ---------- */
  function porteria(letrero) {
    tono(16); abre(); const y = x => 3 + 6 / 7 * x, tab = mat.tabla;
    // muro según dos puntos de la planta, con altura distinta en cada extremo y vanos opcionales
    const muro = (p, q, h0, h1, g, m, hoyos = []) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]); const k = extr([[0, -.5], [L, -.5], [L, h1], [0, h0]], -g / 2, g / 2, hoyos.map(([a, b, c, d]) => [[a, c], [b, c], [b, d], [a, d]])); k.computeVertexNormals(); escUV(k); k.rotateY(-a); k.translate(p[0], 0, p[1]); mete(k, m); };
    for (const s of [1, -1]) {
      const A = [0, s * 5.5], T = [7, s * 5.5], B = [0, s * 12.5], rec = s > 0;
      muro(A, T, 3, 9, .22, tab, rec ? [[1.5, 5.9, .95, 2.15]] : []); muro(B, T, 3, 9, .22, tab); muro(A, B, 3, 3, .2, tab, rec ? [[1.4, 2.5, 0, 2.3]] : [[2.2, 4.4, 0, 2.3]]);
      const P = [[0, 3, A[1]], [0, 3, B[1]], [7, 9, T[1]]].map(p => new THREE.Vector3(...p)), g = new THREE.BufferGeometry().setFromPoints(s > 0 ? [P[0], P[1], P[2]] : [P[0], P[2], P[1]]); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 7, 0, 0, 9], 2)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) voltea(g); g.translate(0, -.12, 0); mete(g, mat.teja);
      const L = Math.hypot(7, 7), a = Math.atan2(-s * 7, 7), bo = new THREE.BoxGeometry(Math.hypot(L, 6), .06, .3); bo.rotateZ(Math.atan2(6, L)); bo.rotateY(-a); bo.translate(3.5, 6.03, s * 9); mete(bo, mat.negro); const bc = new THREE.BoxGeometry(Math.hypot(7, 6), .06, .3); bc.rotateZ(Math.atan2(6, 7)); bc.translate(3.5, 6.03, s * 5.5); mete(bc, mat.negro);
      caja(-.3, 7.2, -.4, .02, Math.min(s * 5.4, s * 6), Math.max(s * 5.4, s * 6), mat.losa);
      if (rec) { // recepción: ventana corrida baja, como en el render, y alcoba atrás
        caja(1.5, 5.9, .95, 1.01, 5.4, 5.6, mat.negro); caja(1.5, 5.9, 2.09, 2.15, 5.4, 5.6, mat.negro); [1.5, 3.2, 4.6, 5.85].forEach(x => caja(x, x + .05, .95, 2.15, 5.4, 5.6, mat.negro)); caja(1.5, 5.9, .95, 2.15, 5.49, 5.51, mat.vidrio, false); caja(.3, 5.6, 0, .02, 5.7, 7, mat.piso, false); caja(1.2, 5.2, .75, .8, 5.7, 6.2, mat.roble); caja(.4, 5.6, 0, 2.5, 7, 7.06, mat.interior); caja(.2, 5.8, 2.5, 2.56, 5.6, 7.05, mat.cieloR); caja(1.8, 5.6, 2.42, 2.46, 6.2, 6.24, mat.luz, false);
        caja(-3.3, 0, -.3, 2.5, 6.9, 11.9, mat.tabla); caja(-3.7, .1, 2.5, 2.72, 6.5, 12.3, mat.teja); caja(-3.33, -3.29, .4, 2.3, 7.6, 9.6, mat.vidrio, false); caja(-3.31, -3.3, .4, 2.3, 7.6, 9.6, mat.negro, false); for (let z = 7.6; z < 9.7; z += .12) caja(-3.38, -3.33, .3, 2.35, z, z + .05, mat.liston, false);
      } else { const g = new THREE.PlaneGeometry(1.86, 7.2), n = Math.SQRT1_2; g.rotateY(Math.atan2(n, -n)); g.translate(7 - 1.15 * n + .13 * n, 4.05, -5.5 - 1.15 * n - .13 * n); mete(g, letrero, false); }
      for (let i = 0; i < 12; i++) caja(-.35 + 0, -.3, .1, 1.15, s * (12.7 + i * .3) - .02, s * (12.7 + i * .3) + .02, mat.negro); caja(-.36, -.29, 1.12, 1.18, Math.min(s * 12.6, s * 16.1), Math.max(s * 12.6, s * 16.1), mat.negro);
    }
    // separador y reja corrediza: hoja de salida cerrada, hoja de ingreso abierta
    caja(-1.2, 6.2, -.3, .16, -.2, .2, mat.losa); caja(2.92, 3.08, 0, 2.4, -.08, .08, mat.negro);
    const hoja = (a, b, x) => { caja(x - .03, x + .03, .12, .2, a, b, mat.negro); caja(x - .03, x + .03, 2.06, 2.14, a, b, mat.negro); for (let k = .3; k < 2.05; k += .17) caja(x - .015, x + .015, k, k + .05, a, b, mat.negro); for (let z = a; z <= b + .01; z += (b - a) / 3) caja(x - .035, x + .035, .1, 2.15, z - .035, z + .035, mat.negro); };
    hoja(-5.35, -.15, 3); hoja(-5.1, .1, 2.84); return cierra();
  }
  return { fuera, dentro, fuera16, dentro16, porteria };
}
