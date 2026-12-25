/*
  QUÉ HACE
    Abre una ventana real de Chrome con agent-browser y comprueba, una por una, las cosas que la skill
    navegador-visible da por ciertas: que la sesión se carga, que la API se puede simular, que un click
    llega a un botón que no se ve, qué pasa con un confirm() abierto, con una página trabada, etc.
    Al final cierra su ventana y dice qué afirmaciones siguen valiendo.

  CÓMO SE USA
    node "C:\Users\Usuario\Desktop\navegador-visible\pruebas\probar.mjs"
    node "C:\Users\Usuario\Desktop\navegador-visible\pruebas\probar.mjs" fecha dialogos    (solo esos grupos)
    Los grupos tardan: conviene correr dos o tres a la vez, cada uno en su terminal (cada uno abre su ventana).
    Correrlo cada vez que se actualiza agent-browser, ANTES de tocar la skill.

  QUÉ ENSEÑA
    - Una skill también se prueba: si dice "fill no escribe en las fechas", hay que poder comprobarlo.
    - spawn (sin esperar) contra spawnSync (esperando): los servidores de esta página viven en este mismo
      proceso, y con spawnSync el proceso se congela y no podría contestarle a la ventana.
    - Dos servidores en puertos distintos son dos "orígenes": por eso hace falta CORS.
*/
import { spawn, execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const SESION = 'prueba-nv-' + process.pid; // sesión propia: no toca la ventana que esté usando otro chat
const soloGrupos = process.argv.slice(2);

// Se llama al programa directo, sin pasar por cmd: así los acentos y las comillas llegan enteros.
const exe = join(execSync('npm root -g').toString().trim(), 'agent-browser', 'bin', 'agent-browser-win32-x64.exe');
if (!existsSync(exe)) { console.error('No encuentro agent-browser en ' + exe); process.exit(2); }

// Corre un comando y devuelve lo que contestó, cuánto tardó y si hubo que cortarlo.
function ab(args, limite = 35000) {
  return new Promise((listo) => {
    const inicio = Date.now();
    const p = spawn(exe, ['--session', SESION, ...args]);
    let texto = '', cortado = false;
    p.stdout.on('data', (d) => { texto += d; });
    p.stderr.on('data', (d) => { texto += d; });
    const reloj = setTimeout(() => { cortado = true; p.kill(); }, limite);
    p.on('close', (codigo) => {
      clearTimeout(reloj);
      listo({ codigo, cortado, texto: texto.trim(), seg: (Date.now() - inicio) / 1000 });
    });
  });
}
const js = async (codigo) => (await ab(['eval', codigo])).texto.replace(/^"|"$/g, '');

const resultados = [];
function anotar(que, bien, detalle = '') {
  resultados.push({ que, bien });
  console.log(`${bien ? '  bien ' : '  CAMBIO'} ${que}${detalle ? '  →  ' + String(detalle).replace(/\s+/g, ' ').slice(0, 170) : ''}`);
}

// --- Servidores: la app en un puerto y la API en otro (la API, a propósito, no manda permisos de CORS) ---
const pagina = readFileSync(join(aqui, 'pagina.html'));
const app = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(pagina); });
const api = createServer((_, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"rol":"real"}'); });
await Promise.all([app, api].map((s) => new Promise((ok) => s.listen(0, '127.0.0.1', ok))));
const APP = `http://127.0.0.1:${app.address().port}`;
const API = `http://127.0.0.1:${api.address().port}`;
const temporal = mkdtempSync(join(tmpdir(), 'prueba-nv-'));

const grupos = {
  async sesion() {
    const archivo = join(temporal, 'sesion.json');
    const guardar = (origin) => writeFileSync(archivo, JSON.stringify({ cookies: [], origins: [{ origin, localStorage: [{ name: 'token', value: 'token-de-mentira' }] }] }));
    guardar(APP);
    const r = await ab(['state', 'load', archivo]);
    await ab(['open', APP + '/panel']);
    anotar('state load + open deja la sesión puesta', (await js("document.getElementById('token').textContent")) === 'token-de-mentira', r.texto);
    guardar('http://127.0.0.1:9');
    const malo = await ab(['state', 'load', archivo]);
    anotar('state load con otro origen avisa "Skipped storage"', /Skipped storage/i.test(malo.texto), malo.texto);
    await ab(['open', APP]);
  },

  async api() {
    await ab(['open', `${APP}/?api=${API}`]);
    await ab(['network', 'route', API + '/api/me', '--body', '{"rol":"coordinador"}']);
    await ab(['reload']); await ab(['wait', '500']);
    const sin = await js("document.getElementById('rol').textContent");
    anotar('network route sin --allow-origin lo bloquea el navegador', /error/.test(sin), sin);
    await ab(['network', 'unroute']);
    const r = await ab(['network', 'route', API + '/api/me', '--body', '{"rol":"coordinador"}', '--allow-origin', APP]);
    await ab(['reload']); await ab(['wait', '500']);
    const con = await js("document.getElementById('rol').textContent");
    anotar('network route con --allow-origin simula el rol', con === 'coordinador', con + ' ' + r.texto);
    await ab(['network', 'unroute']);
    await ab(['open', APP]);
  },

  async esperas() {
    await ab(['click', '#guardar']);
    const r = await ab(['wait', '--text', 'Guardado con éxito']);
    anotar('click y enseguida wait --text agarra un aviso que se va solo', r.codigo === 0, `${r.seg.toFixed(1)} s`);
    const may = await ab(['wait', '--text', 'ELIMINAR LA EMPRESA', '--timeout', '3000']);
    const min = await ab(['wait', '--text', 'Eliminar la empresa', '--timeout', '3000']);
    anotar('wait --text busca el texto como se ve (mayúsculas por CSS)', may.codigo === 0 && min.codigo !== 0, `MAYUS=${may.codigo} normal=${min.codigo}`);
    const no = await ab(['wait', '--text', 'esto no aparece nunca']);
    anotar('wait corta solo a los 25 s', no.codigo !== 0 && no.seg > 20 && no.seg < 32, `${no.seg.toFixed(1)} s · ${no.texto}`);
  },

  async clicks() {
    const r = await ab(['click', '#lejos']);
    anotar('click en un botón muy abajo de la página, sin scrollintoview', (await js("document.getElementById('tocado').textContent")) === 'tocado', r.texto);
    await js('scrollTo(0,0)');
    await ab(['click', '#abrir']);
    const m = await ab(['click', '#final']);
    anotar('click en un botón al final de un modal con scroll, sin scrollintoview', (await js("document.getElementById('respuesta').textContent")) === 'modal aceptado', m.texto);
    const foto = (await ab(['snapshot', '-i'])).texto;
    const ref = (foto.match(/Guardar.*?ref=(e\d+)/) || [])[1];
    await ab(['reload']);
    const viejo = await ab(['click', '@' + ref]);
    anotar('un @eN de antes de recargar da error en vez de tocar otra cosa', viejo.codigo !== 0, `@${ref}: ${viejo.texto}`);
  },

  async campos() {
    const fijo = await ab(['fill', '#fijo', 'cambiado']);
    anotar('fill en un campo de solo lectura da error', fijo.codigo !== 0, fijo.texto);
    const sel = await ab(['select', '#ciudad', 'Medellín']);
    anotar('select con una opción que no existe da error', sel.codigo !== 0, sel.texto);
    await ab(['fill', '#nombre', 'María José Ñáñez Peña']);
    anotar('fill escribe tildes y ñ', (await js("document.getElementById('nombre').value")) === 'María José Ñáñez Peña');
  },

  async fecha() {
    const valor = () => js("document.getElementById('fecha').value");
    const iso = await ab(['fill', '#fecha', '2026-09-23']);
    anotar('fill en una fecha con formato AAAA-MM-DD la escribe', (await valor()) === '2026-09-23', `${await valor()} ${iso.texto}`);
    await js("document.getElementById('fecha').value=''");
    await ab(['focus', '#fecha']);
    for (const d of '23092026') await ab(['press', d]);
    const v = await valor();
    anotar('focus + un press por dígito escribe la fecha', v === '2026-09-23', v);
  },

  async dialogos() {
    const respuesta = () => js("document.getElementById('respuesta').textContent");
    const a = await ab(['click', '#alerta']);
    anotar('un alert() avisa que está abierto', /alert dialog is blocking/.test(a.texto), a.texto);
    await ab(['dialog', 'accept']);
    const t = await ab(['get', 'title']);
    anotar('después de dialog accept todo sigue normal', t.codigo === 0 && t.seg < 3, `${t.seg.toFixed(1)} s`);
    const c = await ab(['click', '#borrar']);
    anotar('un confirm() avisa con su pregunta', /Borrar el registro/.test(c.texto), c.texto);
    await ab(['dialog', 'dismiss']);
    anotar('dialog dismiss lo cancela', (await respuesta()) === 'cancelado');
    await ab(['click', '#borrar']);
    const g = await ab(['get', 'title'], 60000);
    anotar('con el diálogo abierto, get tarda unos 31 s en rendirse', g.codigo !== 0 && g.seg > 25 && g.seg < 40, `${g.seg.toFixed(1)} s ${g.texto}`);
    await ab(['dialog', 'accept']);
    anotar('y dialog accept lo destraba igual', (await respuesta()) === 'aceptado');
  },

  // Mientras Claude le pregunta a la persona si acepta, el confirm() queda abierto un buen rato.
  async espera_larga() {
    await ab(['click', '#borrar']);
    await new Promise((s) => setTimeout(s, 45000));
    const ok = await ab(['dialog', 'accept']);
    anotar('un confirm() aguanta 45 s abierto y después se contesta', (await js("document.getElementById('respuesta').textContent")) === 'aceptado', `${ok.seg.toFixed(1)} s ${ok.texto}`);
  },

  async sin_guardar() {
    await js("addEventListener('beforeunload', (e) => { e.preventDefault(); e.returnValue = ''; }), 1");
    await ab(['click', '#nombre']); await ab(['press', 'a']); // el navegador solo pregunta si hubo un gesto real
    const r = await ab(['reload'], 70000);
    anotar('reload con cambios sin guardar termina solo, sin cortarlo', !r.cortado, `${r.seg.toFixed(1)} s ${r.texto}`);
    const d = await ab(['dialog', 'accept'], 70000);
    const t = await ab(['get', 'title'], 70000);
    anotar('después la ventana sigue viva', t.codigo === 0 && /Banco/.test(t.texto), `accept: ${d.seg.toFixed(1)} s ${d.texto} / title: ${t.seg.toFixed(1)} s ${t.texto}`);
  },

  async tamano() {
    const r = await ab(['set', 'viewport', '390', '844']);
    const medida = await js("innerWidth+'x'+innerHeight");
    anotar('set viewport deja el tamaño pedido', medida === '390x844', `${medida} · código ${r.codigo} · ${r.texto}`);
    await ab(['set', 'viewport', '1280', '720']);
  },

  async trabada() {
    await ab(['open', APP]);
    await js("localStorage.setItem('token','sigue')");
    ab(['click', '#trabar5']); // sin esperarlo: el que interesa es el comando siguiente
    await new Promise((s) => setTimeout(s, 700));
    const r = await ab(['get', 'url']);
    anotar('página trabada 5 s: la ventana sobrevive y sigue en la app', r.texto.includes(APP), `${r.seg.toFixed(1)} s ${r.texto}`);
    await ab(['open', APP]);
    ab(['click', '#trabar']);
    await new Promise((s) => setTimeout(s, 700));
    // Este eval hace fila detrás del click trabado (33 s cada uno): con menos de 100 s lo cortaríamos nosotros.
    const b = await ab(['eval', '1+1'], 100000);
    const b2 = await ab(['eval', '1+1'], 100000);
    anotar('página trabada para siempre: avisa page_wedged o cambia la pestaña, no se cuelga', !b.cortado && !b2.cortado, `${b.seg.toFixed(1)} s ${b.texto} // ${b2.seg.toFixed(1)} s ${b2.texto}`);
    const vuelve = await ab(['open', APP]);
    anotar('después de trabarse, open recupera la ventana', vuelve.codigo === 0, vuelve.texto);
  },
};

const elegidos = soloGrupos.length ? soloGrupos : Object.keys(grupos);
const desconocido = elegidos.find((g) => !grupos[g]);
let salida = 0;
try {
  if (desconocido) throw new Error(`No existe el grupo "${desconocido}". Hay: ${Object.keys(grupos).join(', ')}`);
  const version = (await ab(['--version'])).texto;
  const abierta = await ab(['--headed', '--no-auto-dialog', 'open', APP]);
  console.log(`${version}\n`);
  anotar('--headed open abre la ventana', abierta.codigo === 0, abierta.texto);
  for (const g of elegidos) { console.log(`\n${g}`); await grupos[g](); }
  const cambios = resultados.filter((r) => !r.bien);
  console.log(`\n${resultados.length - cambios.length} de ${resultados.length} siguen valiendo.`);
  if (cambios.length) { console.log('Revisar en la skill:\n' + cambios.map((c) => '  - ' + c.que).join('\n')); salida = 1; }
} catch (e) {
  console.error(e.message); salida = 2;
} finally {
  await ab(['close'], 15000);
  app.close(); api.close(); app.closeAllConnections(); api.closeAllConnections();
  rmSync(temporal, { recursive: true, force: true });
}
process.exit(salida);
