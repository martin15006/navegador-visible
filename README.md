# 🪟 navegador-visible

Una skill para **Claude Code** que hace la automatización del navegador **transparente**: en vez de trabajar oculto, abre una **ventana de Chrome real** que mirás en vivo, **narra** cada paso en español, **verifica** que cada acción haya funcionado, y te pide **confirmación con botones** antes de cualquier acción irreversible.

Envuelve a [`agent-browser`](https://github.com/vercel-labs/agent-browser) (el CLI de automatización de Vercel) y le agrega una capa de **observabilidad y control** pensada para que veas y entiendas todo lo que hace el navegador.

> Ideal para quien no quiere que la IA "haga cosas por detrás" en sus cuentas, y para aprender mirando el paso a paso.

## ✨ Qué hace

| Regla | Comportamiento |
|---|---|
| 🪟 **Ventana real** | Abre Chrome con `--headed` en tu escritorio. Vos mirás esa ventana en vivo (no headless, no capturas en el chat). |
| 🗣️ **Narra paso a paso** | Antes de cada acción importante, dice en una línea qué va a hacer. |
| ✅ **Verifica** | Después de acciones cuyo éxito no es obvio (reproducir, loguear, guardar), comprueba que de verdad funcionó (`eval`/`wait`), no lo asume. |
| 🛑 **Confirma lo irreversible** | Antes de enviar formularios, comprar, borrar o mandar mensajes, pide confirmación con botones **Sí / No** y no avanza hasta que elijas. |
| 🎭 **Prueba con personajes** (si se lo pedís) | Usa tu app como gente distinta: alguien con la letra al 200 %, un apurado que toca dos veces, alguien sin señal, uno que niega los permisos y una que solo usa el teclado. Te deja un reporte con lo que frenó a cada uno. |
| 🔑 **Nunca escribe contraseñas** | Para entrar como un usuario de prueba carga una sesión ya iniciada (`state load`), y para cambiar de rol carga otra. El formulario de login lo probás vos. |

Por defecto **no manda imágenes al chat** (vos ves la ventana; la IA navega leyendo la página como texto). Opcionalmente puede grabar un **video** de la sesión o usar el **dashboard** de agent-browser.

## 📋 Requisitos

Esta skill **necesita el CLI `agent-browser` instalado** (es lo que maneja el navegador):

```bash
npm i -g agent-browser
```

- Node.js y npm.
- Google Chrome instalado (agent-browser usa tu Chrome del sistema).
- Probada con agent-browser **0.45.1**. Si tenés una versión vieja: `npm i -g agent-browser@latest`.

### ⚠️ Problemas de agent-browser que la skill esquiva

| Problema | Qué hace la skill |
|---|---|
| Hasta la 0.39.2, en Windows, pasar la salida del primer comando por un tubo (`\| tail`, `$(…)`) lo dejaba colgado ([#1407](https://github.com/vercel-labs/agent-browser/issues/1407), arreglado en la 0.39.3) | Pide la 0.45.1 o más nueva |
| Un `alert()` o un `confirm()` de la app frena la página, y los comandos siguientes se cuelgan 30 s o más sin decir por qué | Abre con `--no-auto-dialog`, que avisa del diálogo al instante, y lo contesta antes de seguir. Si es un "¿Borrar?", primero te pregunta |
| Cortar un comando a la mitad no lo cancela: agent-browser lo sigue haciendo y los siguientes hacen fila | Deja que cada comando termine solo |
| Si la página de la app deja de responder (un script en bucle), agent-browser contesta `page_wedged` y a la segunda la cambia por una pestaña en blanco | Reabre una sola vez y, si se repite, lo reporta como posible bug de la app |
| Si la PC está cargada y Chrome tarda más de 3 s en contestar, agent-browser abre otro en blanco y se pierde la sesión | Reabre una sola vez y pide bajar la carga, en vez de reintentar en bucle |
| En un celular simulado, si la página se corre de costado, `click "#id"` toca otra cosa y dice que salió bien | Toca siempre con las referencias de la pantalla (`@eN`), que sí aciertan |
| Con la ventana maximizada, `set viewport` responde `EOF … daemon may be busy` aunque el tamaño se aplica ([#1981](https://github.com/vercel-labs/agent-browser/issues/1981)) | Comprueba el tamaño con `eval` en vez de reintentar |

## 📥 Instalación

En Claude Code (PowerShell / terminal):

```bash
claude plugin marketplace add martin15006/navegador-visible
claude plugin install navegador-visible@navegador-visible
```

Reiniciá Claude Code para que la skill quede disponible.

## 🚀 Uso

No hace falta nombrar la skill: se activa sola cuando pedís algo de navegador y querés verlo. Por ejemplo:

> *"Buscá 'tal canción' en YouTube y reproducila, quiero verlo paso a paso."*

> *"Probá mi app con personajes."*

La skill abrirá una ventana real, irá narrando cada paso (abrir, buscar, escribir, click), verificará que el video esté sonando, y solo te frenará con un botón si hubiera algo irreversible.

## 🔬 ¿Cómo sé que sigue funcionando?

`pruebas/probar.mjs` abre una ventana real y comprueba una por una las cosas que la skill da por ciertas (cómo se carga una sesión, qué pasa con un diálogo abierto o con una página trabada…). Corrélo cada vez que actualices agent-browser:

```bash
node pruebas/probar.mjs
```

Si dice `CAMBIO` en algún renglón, agent-browser cambió ahí y hay que revisar esa parte de la skill. También se le puede pedir solo un grupo: `node pruebas/probar.mjs dialogos personajes`. `pruebas/turnos.mjs` es una app de mentira con fallas puestas a propósito, para comprobar que los personajes las encuentran.

## 🧩 ¿Cómo funciona por dentro?

Es una skill de **Claude Code**: un `SKILL.md` con instrucciones, más unos scripts chicos para las condiciones de los personajes. En su mayor parte es un "manual" que Claude carga y sigue, usando los comandos de `agent-browser` (`--headed open`, `snapshot -i`, `click`, `fill`, `screenshot`, `record`, etc.).

```
navegador-visible/
├── .claude-plugin/
│   ├── marketplace.json   # para "claude plugin marketplace add"
│   └── plugin.json        # manifiesto del plugin
└── skills/
    └── navegador-visible/
        ├── SKILL.md        # la skill en sí
        ├── personajes.md   # cómo se prueba con personajes (se lee solo cuando hace falta)
        └── personajes/     # letra grande, sin permisos, internet lento y el revisor de pantalla
```

## 📄 Licencia

[MIT](LICENSE) © 2026 Juan Sebastián Martín Moncada

## 🙌 Créditos

Construida sobre [`agent-browser`](https://github.com/vercel-labs/agent-browser) (Vercel). Hecha con [Claude Code](https://claude.com/claude-code) y su `skill-creator`.
