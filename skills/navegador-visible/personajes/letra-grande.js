// QUÉ HACE: agranda SOLO el texto de la página al 200 %, como quien sube el tamaño de letra del celular.
// CÓMO SE USA: agent-browser --init-script "<carpeta de la skill>/personajes/letra-grande.js" --headed … open <url>
//   y después `set device` y `open`: sin un celular simulado, Chrome ignora este ajuste.
//   Para probar otro tamaño sin reabrir: agent-browser eval "letraGrande(130)"
// QUÉ ENSEÑA: un script de inicio corre antes que la página y se repite solo en cada recarga.
(() => {
  window.letraGrande = (porcentaje) => {
    let hoja = document.getElementById('nv-letra-grande');
    if (!hoja) {
      hoja = document.createElement('style');
      hoja.id = 'nv-letra-grande';
      (document.head || document.documentElement).append(hoja);
    }
    // Va en todos los elementos porque muchas hojas de estilo ponen 100 % en <html> o en <body>.
    hoja.textContent = `* { -webkit-text-size-adjust: ${porcentaje}% !important; text-size-adjust: ${porcentaje}% !important; }`;
    return porcentaje;
  };
  const poner = () => window.letraGrande(200);
  if (document.documentElement) poner();
  document.addEventListener('DOMContentLoaded', poner);
})();
