/*
  QUÉ HACE
    Una app de mentira, "Turnos San Roque", con fallas puestas a propósito (marcadas FALLA) y con cosas
    bien hechas que se parecen a una falla (marcadas BIEN). Sirve para ver si la prueba con personajes
    encuentra las primeras y no acusa a las segundas. Los datos son inventados y viven en la memoria.

  CÓMO SE USA
    node "C:\Users\Usuario\Desktop\navegador-visible\pruebas\turnos.mjs"          (abre http://127.0.0.1:4795)
    node "C:\Users\Usuario\Desktop\navegador-visible\pruebas\turnos.mjs" 5000     (en otro puerto)
    probar.mjs también la usa, con el grupo "personajes".

  QUÉ ENSEÑA
    Un revisor se prueba con errores conocidos: si no encuentra los que pusiste, no sirve; si acusa a lo
    que está bien, nadie le va a hacer caso.
*/
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const pagina = (turnos) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Turnos San Roque</title><style>
  html { -webkit-text-size-adjust: 100% } /* como hacen Tailwind y normalize */
  body { font: 16px/1.4 system-ui, sans-serif; margin: 0; color: #17324d; background: #f7f9fb }
  header { display: flex; justify-content: space-between; align-items: center; background: #0d5c63; color: #fff; padding: 8px 16px }
  main { padding: 16px; max-width: 640px } h1 { font-size: 20px } section { margin: 0 0 24px }
  label { display: block; margin: 12px 0 4px } input, select { font-size: 16px; padding: 10px; width: 100%; box-sizing: border-box }
  button { font: inherit; min-height: 44px; padding: 8px 16px; border: 0; border-radius: 8px; background: #0d5c63; color: #fff }
  #menu { width: 26px; height: 26px; min-height: 0; padding: 0; background: #ffffff33 }
  #pedir { height: 44px; width: 210px; overflow: hidden; padding: 10px 16px }
  #aviso { white-space: nowrap }
  #documento { font-size: 14px }
  #ayuda { display: inline-block; padding: 12px; background: #dfe9ec; border-radius: 8px; cursor: pointer }
  .nombre { max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
  .fila { display: flex; gap: 12px; overflow-x: auto } .fila div { flex: 0 0 170px; background: #fff; padding: 12px; border-radius: 8px }
  .oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
  .acordeon { height: 0; overflow: hidden }
</style></head><body>
<header><strong>Turnos San Roque</strong><button id="menu"><svg width="16" height="16"><path d="M0 3h16M0 8h16M0 13h16" stroke="#fff"/></svg></button><!-- FALLA: chico y sin nombre --></header>
<main>
  <section><h1>Pedir un turno</h1>
    <form method="post" action="/turnos"><!-- FALLA: dos toques seguidos crean dos turnos -->
      <label for="nombre">Nombre completo</label><input id="nombre" name="nombre" required>
      <label for="documento">Documento</label><input id="documento" name="documento" inputmode="numeric"><!-- FALLA: 14px hace zoom en iPhone -->
      <p><button id="pedir">Pedir mi turno ahora</button><!-- FALLA: con letra grande se corta --></p>
    </form></section>
  <section><h1>Mis turnos (<span id="cuantos">${turnos.length}</span>)</h1>
    ${turnos.map((t, i) => `<p class="nombre">${i + 1}. ${t}</p>`).join('') || '<p>Todavía no pediste ninguno.</p>'}<!-- BIEN: puntos suspensivos a propósito -->
    <p id="aviso">Llegá 15 minutos antes con tu documento.</p><!-- FALLA: con letra grande se sale de la pantalla -->
    <button id="cancelar">Cancelar el último</button> <span id="estado" role="status"></span><!-- FALLA: sin internet se queda en "Cancelando…" --></section>
  <section><h1>Sede más cercana</h1><button id="sede">Usar mi ubicación</button> <span id="cual"></span><!-- FALLA: si no doy permiso busca para siempre -->
    <p><span id="ayuda" onclick="cual.textContent='Llamá al 123'">Necesito ayuda</span></p><!-- FALLA: con el teclado no se llega --></section>
  <section><h1>Sedes</h1><div class="fila" tabindex="0" role="region" aria-label="Sedes"><div>Sede Norte, calle 80</div><div>Sede Centro, carrera 7</div><div>Sede Sur, avenida 1</div></div><!-- BIEN: se corre de costado con su propio scroll -->
    <div class="acordeon">Texto de un acordeón cerrado, que no se tiene que ver.</div><!-- BIEN --><span class="oculto">Texto para lectores de pantalla</span><!-- BIEN -->
    <p>Si tenés dudas, escribinos desde la <a href="/contacto">página de contacto</a> cuando quieras.</p><!-- BIEN: enlace dentro de un párrafo --></section>
</main><script>
  cancelar.onclick = async () => { estado.textContent = 'Cancelando…'; const r = await fetch('/cancelar'); if (r.ok) location.reload(); };
  sede.onclick = () => { cual.textContent = 'Buscando tu sede…'; navigator.geolocation.getCurrentPosition(() => { cual.textContent = 'Sede Norte'; }); };
</script></body></html>`;

export function crearTurnos() {
  const turnos = [];
  return createServer(async (pedido, r) => {
    r.setHeader('content-type', 'text/html; charset=utf-8');
    if (pedido.method === 'POST') {
      let cuerpo = '';
      for await (const parte of pedido) cuerpo += parte;
      const nombre = (new URLSearchParams(cuerpo).get('nombre') || '').slice(0, 80).replace(/[<>&"]/g, '');
      turnos.push(nombre || 'Sin nombre');
      r.writeHead(303, { location: '/' });
      return r.end();
    }
    if (pedido.url === '/cancelar') { turnos.pop(); return r.end('listo'); }
    if (pedido.url === '/cuantos') return r.end(String(turnos.length));
    r.end(pagina(turnos));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const puerto = Number(process.argv[2]) || 4795;
  crearTurnos().listen(puerto, '127.0.0.1', () => console.log(`Turnos San Roque en http://127.0.0.1:${puerto}`));
}
