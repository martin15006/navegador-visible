// QUÉ HACE: contesta "no" a todos los permisos que pide la página: ubicación, cámara, micrófono,
//   avisos y portapapeles. Es lo mismo que recibe la app cuando la persona toca "Bloquear".
// CÓMO SE USA: agent-browser --init-script "<carpeta de la skill>/personajes/sin-permisos.js" --headed … open <url>
// QUÉ ENSEÑA: sin esto, Chrome deja la pregunta en pantalla y la app espera para siempre, que es otra prueba.
(() => {
  const negado = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  const cambiar = (objeto, nombre, valor) => {
    if (objeto && nombre in objeto) Object.defineProperty(objeto, nombre, { value: valor, configurable: true });
  };
  const sinUbicacion = (_bien, mal) => {
    if (mal) setTimeout(() => mal({ code: 1, message: 'User denied Geolocation', PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }), 300);
    return 0;
  };
  cambiar(navigator.geolocation, 'getCurrentPosition', sinUbicacion);
  cambiar(navigator.geolocation, 'watchPosition', sinUbicacion);
  cambiar(navigator.mediaDevices, 'getUserMedia', negado);
  cambiar(navigator.mediaDevices, 'getDisplayMedia', negado);
  cambiar(navigator.clipboard, 'readText', negado);
  if (window.Notification) {
    Object.defineProperty(Notification, 'permission', { get: () => 'denied', configurable: true });
    cambiar(Notification, 'requestPermission', (avisar) => { if (avisar) avisar('denied'); return Promise.resolve('denied'); });
  }
  const consultar = navigator.permissions && navigator.permissions.query.bind(navigator.permissions);
  const negables = ['geolocation', 'camera', 'microphone', 'notifications', 'clipboard-read'];
  if (consultar) cambiar(navigator.permissions, 'query', async (que) => {
    if (!negables.includes(que && que.name)) return consultar(que);
    return Object.assign(new EventTarget(), { name: que.name, state: 'denied', onchange: null });
  });
})();
