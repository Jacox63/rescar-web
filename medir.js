/* Medición de rescar.us y rescar.us/recorrido: píxel de Meta + Microsoft Clarity.
   Solo cuenta en rescar.us (las pruebas en el PC no ensucian los datos). Cada evento va una vez por visita. */
(function () {
  const PIXEL_ID = '1193246719928134', CLARITY_ID = '';   // CLARITY_ID vacío = Clarity no se carga
  if (!/^(www\.)?rescar\.us$/.test(location.hostname)) return;
  const rec = location.pathname.startsWith('/recorrido'), pagina = rec ? 'recorrido 3D' : 'principal', $ = s => document.querySelector(s);

  // píxel: en la principal ya viene en index.html; aquí se carga solo si falta
  if (!window.fbq) {
    const n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    window._fbq = window._fbq || n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    const t = document.createElement('script'); t.async = true; t.src = 'https://connect.facebook.net/en_US/fbevents.js'; document.head.appendChild(t);
    fbq('init', PIXEL_ID); fbq('track', 'PageView');
  }
  if (CLARITY_ID) {
    window.clarity = window.clarity || function () { (clarity.q = clarity.q || []).push(arguments); };
    const t = document.createElement('script'); t.async = true; t.src = 'https://www.clarity.ms/tag/' + CLARITY_ID; document.head.appendChild(t);
  }
  const hechos = new Set();
  function marca(nombre, datos, estandar) {
    const k = nombre + (datos && datos.content_name || ''); if (hechos.has(k)) return; hechos.add(k);
    fbq(estandar ? 'track' : 'trackCustom', nombre, Object.assign({ pagina }, datos));
    if (CLARITY_ID) clarity('event', k);
  }

  // tiempo real mirando la página (no cuenta con la pestaña escondida)
  let s = 0; const reloj = setInterval(() => {
    if (document.hidden) return; s++;
    if (s === 10) marca('Se_quedo_10s'); if (s === 30) marca('Se_quedo_30s'); if (s === 60) marca('Se_quedo_1min');
    if (s === 180) { marca('Se_quedo_3min'); clearInterval(reloj); }
  }, 1000);

  if (!rec) {   // principal: hasta dónde bajan
    const baja = () => {
      const h = document.documentElement.scrollHeight - innerHeight; if (h < 50) return; const p = scrollY / h;
      if (p >= .25) marca('Bajo_25'); if (p >= .5) marca('Bajo_50'); if (p >= .75) marca('Bajo_75'); if (p >= .95) marca('Llego_al_final');
    };
    addEventListener('scroll', baja, { passive: true }); return;
  }

  // recorrido 3D
  const b = document.body, car = $('#car'), h1 = $('#tit h1'); let tl = 0;
  const mira = () => {
    if (!car.classList.contains('off') && car.isConnected) return;
    marca('Recorrido_cargo', { segundos: Math.round(performance.now() / 1000) }); if (b.classList.contains('intro')) return;
    marca('Paso_la_intro'); if (b.classList.contains('pie')) marca('Camino_por_el_proyecto'); if (b.classList.contains('sol')) marca('Miro_el_sol');
    if ($('#ficha').classList.contains('on')) marca('Abrio_datos');
  };
  new MutationObserver(mira).observe(b, { attributes: true, attributeFilter: ['class'] });
  for (const e of [car, $('#ficha')]) new MutationObserver(mira).observe(e, { attributes: true, attributeFilter: ['class'] });
  // un lote cuenta si se queda 2 segundos en él (no cuando solo pasa con las flechas)
  new MutationObserver(() => {
    clearTimeout(tl); const m = /^Lote (\d+)$/.exec(h1.textContent);
    if (m) tl = setTimeout(() => marca('ViewContent', { content_name: 'Lote ' + m[1], content_category: 'La Virginia' }, true), 2000);
  }).observe(h1, { childList: true, characterData: true, subtree: true });
  document.addEventListener('click', e => {
    if (e.target.closest('a[href*="wa.me"]')) marca('Contact', {}, true);
    const v = e.target.closest('nav [data-v]'); if (v && (v.dataset.v === 'dentro' || v.dataset.v === 'terraza')) marca('Entro_a_la_casa');
  }, true);
  mira();
})();
