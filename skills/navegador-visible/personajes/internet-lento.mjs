// QUÉ HACE: mientras corre, cada pedido de la ventana tarda 3 segundos más: páginas, formularios,
//   imágenes y llamadas a la API. Se apaga solo al cerrar la ventana.
// CÓMO SE USA (en segundo plano, con la ventana ya abierta):
//   node "<carpeta de la skill>/personajes/internet-lento.mjs" "$(agent-browser get cdp-url)"
//   node "<carpeta de la skill>/personajes/internet-lento.mjs" "$(agent-browser get cdp-url)" 8000   (8 segundos)
//   Pararlo devuelve la velocidad normal. Hay que pararlo ANTES de `set offline on`: mientras corre, no corta la red.
// QUÉ ENSEÑA: Chrome se deja manejar por un WebSocket (el protocolo de sus herramientas de desarrollo),
//   y ahí tiene un freno de red propio. Necesita Node 22 o más nuevo, que ya trae WebSocket.
const [direccion, demora = '3000'] = process.argv.slice(2);
if (!/^wss?:/.test(direccion || '') || !(Number(demora) > 0)) {
  console.error('Falta la dirección de la ventana. Uso: node internet-lento.mjs "$(agent-browser get cdp-url)" [milisegundos]');
  process.exit(2);
}
if (typeof WebSocket === 'undefined') { console.error(`Hace falta Node 22 o más nuevo (este es ${process.version}).`); process.exit(2); }

const ws = new WebSocket(direccion);
const esperando = new Map();
let numero = 0, conectado = false;
const pedir = (method, params = {}, sessionId) => new Promise((bien, mal) => {
  esperando.set(++numero, { bien, mal });
  ws.send(JSON.stringify({ id: numero, method, params, sessionId }));
});

async function frenar({ targetId, type, url }) {
  if (type !== 'page' || url.startsWith('chrome')) return;
  try {
    const { sessionId } = await pedir('Target.attachToTarget', { targetId, flatten: true });
    await pedir('Network.enable', {}, sessionId);
    await pedir('Network.emulateNetworkConditions', { offline: false, latency: Number(demora), downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
    console.log(`internet lento: ${demora} ms por pedido en ${new URL(url).host || url}`);
  } catch (e) { console.error(`No pude frenar esa pestaña: ${e.message}`); }
}

ws.onopen = () => { conectado = true; pedir('Target.setDiscoverTargets', { discover: true }); };
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const { bien, mal } = esperando.get(m.id);
    esperando.delete(m.id);
    if (m.error) mal(new Error(m.error.message)); else bien(m.result);
  } else if (m.method === 'Target.targetCreated') frenar(m.params.targetInfo);
};
// Cerrar la ventana corta la conexión de golpe: si ya estábamos conectados, es el final esperado y no un error.
ws.onerror = ws.onclose = () => {
  console.log(conectado ? 'La ventana se cerró: internet lento terminado.' : 'No pude conectarme a la ventana. ¿Está abierta?');
  process.exit(conectado ? 0 : 1);
};
