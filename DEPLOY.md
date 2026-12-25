# Despliegue de Hakham (Netlify / Vercel)

Hakham es una SPA + PWA: se compila con Vite a `dist/` y se sirve por HTTPS
(obligatorio para Service Workers e instalación). Los datos del usuario
(libros, Biblias, progreso, resaltados) viven **en su dispositivo**
(IndexedDB): nunca se suben al servidor.

## Antes de desplegar

- Node **22 LTS** (ver `.nvmrc`).
- Dependencias: esto se instala solo en el build (`npm install` lo hace la
  plataforma si detecta el proyecto; en local ejecútalo tú antes de probar).

## Opción A: Netlify

1. En [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project**.
2. Elige tu repositorio (el que contiene `hakham/`).
3. Configura:
   - **Base directory:** `hakham` (si el repo es el completo `theological-pdf-manager`).
     Si `hakham/` es un repo independiente, déjalo vacío.
   - **Build command:** `npm run build` (ya viene en `netlify.toml`, Netlify lo lee solo).
   - **Publish directory:** `dist` (relativo a la base; también viene en el toml).
4. **Deploy site.** Netlify aplica automáticamente `netlify.toml`:
   - Redirección SPA `/* → /index.html` (200, sin forzar: no tapa archivos reales).
   - `Cache-Control: max-age=0, must-revalidate` para `/sw.js`, `/registerSW.js`,
     `/manifest.json` e `/index.html` (el SW se actualiza siempre).
   - `Cache-Control: ... immutable` (1 año) para `/assets/*` (nombres con hash),
     con `Content-Type` explícito para `.mjs` (worker de pdf.js) y `.wasm`.

## Opción B: Vercel

1. En [vercel.com](https://vercel.com) → **Add New → Project** e importa tu repositorio.
2. Configura:
   - **Root Directory:** `hakham` (si el repo es el completo).
   - Framework/Build/Output: `vercel.json` ya define **framework `vite`**,
     `buildCommand: npm run build` y `outputDirectory: dist`.
3. **Deploy.** `vercel.json` aporta:
   - Rewrite SPA a `/index.html` **excluyendo** archivos reales
     (`assets/`, `icons/`, `sw.js`, `manifest.json`, `workbox-*`, `registerSW.js`,
     `.mjs`, `.wasm`, `.png`, `.svg`, `.ico`, `.json`, `.js`, `.css`).
   - Mismas cabeceras de caché y tipos que en Netlify.

## Verificación tras desplegar

1. Abre la URL de producción y confirma que carga la app (HTTPS ✓).
2. Comprueba en el navegador (DevTools → *Application → Service Workers*) que
   `sw.js` está **activado** y que en *Cache Storage* existe el precaché.
3. Recarga con el móvil sin conexión: la app debe abrir igual (offline).
4. Instálala: Android/Chrome → «Instalar app»; iPhone/Safari → **Compartir →
   Añadir a pantalla de inicio** (es el aviso que la propia app muestra en iOS).

## Notas

- `vite.config.ts` usa `base: '/'`, `start_url/scope: '/'` y
  Workbox `navigateFallback: '/index.html'` (denylist para `/assets/`), de modo
  que la navegación SPA no interfiere con el worker de pdf.js.
- Cada despliegue genera hashes nuevos en `assets/`; el SW viejo se reemplaza
  solo (`registerType: autoUpdate`) gracias a `max-age=0` en `sw.js`.
- Los respaldos JSON exportados y cualquier PDF/Biblia personal están en
  `.gitignore`: no se suben al repositorio por accidente.
