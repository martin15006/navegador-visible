// QUÉ HACE: mide la pantalla que está abierta y devuelve una lista de problemas que se pueden comprobar:
//   página más ancha que la pantalla, texto cortado, botones chicos, controles sin nombre, "botones" a los
//   que no se llega con el teclado, campos que hacen zoom en iPhone e imágenes rotas. Lista vacía = nada.
// CÓMO SE USA: agent-browser eval --stdin < "<carpeta de la skill>/personajes/revisar.js"
// QUÉ ENSEÑA: medir encuentra lo que el ojo pasa por alto, pero no juzga: cada renglón hay que mirarlo.
(() => {
  const hallazgos = [];
  const tope = {};
  const anotar = (tipo, el, detalle) => {
    tope[tipo] = (tope[tipo] || 0) + 1;
    if (tope[tipo] <= 8) hallazgos.push(`${tipo}: ${nombrar(el)}${detalle ? ' — ' + detalle : ''}`);
  };
  const limpio = (t) => (t || '').replace(/\s+/g, ' ').trim();
  const nombrar = (el) => {
    const texto = limpio(el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('alt')).slice(0, 50);
    const donde = el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.classList[0] ? '.' + el.classList[0] : '');
    return texto ? `"${texto}" (${donde})` : `(${donde})`;
  };
  const seVe = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  };
  const tapa = (v) => v === 'hidden' || v === 'clip';
  const corre = (v) => v === 'auto' || v === 'scroll';
  const ancho = document.documentElement.clientWidth;
  const todos = [...document.body.querySelectorAll('*')].filter(seVe);

  // 1. La página se corre de costado. Se nombra lo que sobresale, salvo lo que está en una zona con su propio scroll.
  if (document.documentElement.scrollWidth > ancho + 1) {
    // El texto que no puede partirse en renglones sobresale de su propia caja: se mide aparte.
    const borde = (el) => Math.max(el.getBoundingClientRect().right, ...[...el.childNodes].filter((n) => n.nodeType === 3 && limpio(n.data)).map((n) => {
      const r = document.createRange();
      r.selectNodeContents(n);
      return r.getBoundingClientRect().right;
    }));
    // Acá cuenta también lo que está transparente esperando que uno baje: ya ocupa su lugar.
    const sobresale = [...document.body.querySelectorAll('*')].filter((el) => {
      if (!el.checkVisibility({ visibilityProperty: true })) return false;
      if (borde(el) <= ancho + 1) return false;
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const { overflowX: x, position } = getComputedStyle(p);
        // Lo fijo no ensancha la página: se estira con ella, así que es consecuencia y no causa.
        if (corre(x) || tapa(x) || position === 'fixed') return false;
      }
      return true;
    });
    const culpables = sobresale.filter((el) => !sobresale.some((otro) => otro !== el && el.contains(otro)));
    for (const el of culpables.slice(0, 4)) anotar('se sale de la pantalla', el, `llega a ${Math.round(borde(el))} px y la pantalla mide ${ancho}`);
    if (!culpables.length) hallazgos.push(`se sale de la pantalla: la página mide ${document.documentElement.scrollWidth} px y la pantalla ${ancho}, pero no encontré qué la ensancha`);
  }

  // 2. Texto cortado por una caja que esconde lo que sobra. No cuenta lo que se corta a propósito
  //    (puntos suspensivos, acordeones cerrados, texto para lectores de pantalla) ni lo que está fuera entero.
  const paseo = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const yaDicho = new Set();
  while (paseo.nextNode()) {
    const nodo = paseo.currentNode, el = nodo.parentElement;
    if (!limpio(nodo.data) || yaDicho.has(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName) || !seVe(el)) continue;
    const rango = document.createRange();
    rango.selectNodeContents(nodo);
    const t = rango.getBoundingClientRect();
    if (t.width < 1) continue;
    for (let caja = el; caja && caja !== document.body; caja = caja.parentElement) {
      const s = getComputedStyle(caja), c = caja.getBoundingClientRect();
      if (corre(s.overflowY) || corre(s.overflowX)) break;
      if (!tapa(s.overflowX) && !tapa(s.overflowY)) continue;
      if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) break;
      if (c.width <= 2 || c.height <= 2) break;
      const fuera = t.bottom <= c.top || t.top >= c.bottom || t.right <= c.left || t.left >= c.right;
      if (fuera) break;
      const alto = tapa(s.overflowY) ? Math.max(t.bottom - c.bottom, c.top - t.top) : 0;
      const lado = tapa(s.overflowX) ? Math.max(t.right - c.right, c.left - t.left) : 0;
      if (alto > parseFloat(getComputedStyle(el).fontSize) * 0.35 || lado > 3) {
        yaDicho.add(el);
        anotar('texto cortado', el, alto > lado ? `le faltan ${Math.round(alto)} px de alto` : `le faltan ${Math.round(lado)} px de ancho`);
        break;
      }
    }
  }

  // 3. Controles: nombre, tamaño para el dedo y zoom de iPhone.
  const SELECTOR = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=switch], [tabindex]:not([tabindex="-1"])';
  const dedo = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  for (const el of todos.filter((e) => e.matches(SELECTOR))) {
    const etiquetas = [...(el.labels || [])];
    const apuntado = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => id && document.getElementById(id)?.textContent).join(' ');
    const interno = [...el.querySelectorAll('img[alt], [aria-label], svg title')].map((x) => x.getAttribute('alt') || x.getAttribute('aria-label') || x.textContent).join(' ');
    const valor = el.tagName !== 'INPUT' ? '' : /^(submit|reset)$/.test(el.type) ? el.value || 'el navegador le pone nombre' : el.type === 'button' ? el.value : '';
    const nombre = limpio([el.textContent, el.getAttribute('aria-label'), apuntado, el.title, el.alt, interno, valor, ...etiquetas.map((l) => l.textContent)].join(' '));
    const campo = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/^(submit|button|reset|image)$/.test(el.type);
    if (campo ? !limpio([el.getAttribute('aria-label'), apuntado, el.title, ...etiquetas.map((l) => l.textContent)].join(' ')) : !nombre) {
      anotar('sin nombre', el, campo ? 'el campo no tiene etiqueta' : 'no dice para qué sirve');
    }
    if (dedo) {
      const enTexto = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && limpio(el.parentElement.textContent).length > limpio(el.textContent).length + 15;
      const cajas = [el, ...etiquetas.filter(seVe)].map((x) => x.getBoundingClientRect());
      const an = Math.max(...cajas.map((c) => c.width)), al = Math.max(...cajas.map((c) => c.height));
      if (!enTexto && Math.min(an, al) < 40) anotar('chico para el dedo', el, `${Math.round(an)}×${Math.round(al)} px, conviene 44`);
      if (campo && !/^(checkbox|radio|range|color|file)$/.test(el.type) && parseFloat(getComputedStyle(el).fontSize) < 16) anotar('zoom en iPhone', el, `letra de ${getComputedStyle(el).fontSize}: con menos de 16px la página se agranda al tocarlo`);
    }
  }

  // 4. Parece un botón (manito o clic propio) pero con el teclado no se llega.
  for (const el of todos) {
    const manito = getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer';
    if (!manito && !el.hasAttribute('onclick')) continue;
    if (el.closest(SELECTOR + ', label') || el.querySelector(SELECTOR)) continue;
    anotar('no se llega con el teclado', el, 'parece un botón, pero Tab lo saltea');
  }

  for (const img of document.images) if (img.complete && !img.naturalWidth && seVe(img)) anotar('imagen rota', img, img.getAttribute('src'));
  for (const [tipo, n] of Object.entries(tope)) if (n > 8) hallazgos.push(`${tipo}: y ${n - 8} más`);
  return hallazgos;
})();
