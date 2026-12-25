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

## Variables de entorno (opcionales)

Son variables de **build-time** de Vite: quedan incrustadas en el bundle al
compilar, así que cambiarlas requiere un nuevo despliegue. Sin ellas, la app
funciona igual (modo usuario por defecto; catálogo con las versiones incluidas
y bible.helloao.org).

| Variable | Para qué | Ejemplo |
| --- | --- | --- |
| `VITE_ADMIN_PIN_HASH` | SHA-256 en hex del PIN que protege el modo administrador (nunca el PIN en texto plano). Si no está definida (desarrollo local), el admin se activa tras un aviso, sin contraseña. | `VITE_ADMIN_PIN_HASH=ab12…` (64 hex) |
| `VITE_BIBLE_CATALOG_URL` | URL de tu propio `catalog.json` (array o `{ "translations": [...] }`) con entradas `{id, name, shortName, language, licenseInfo, format: "structured-json", url}`. Acepta JSON tipo YouVersion o el formato compacto `.json.gz` de la app. | `https://tu-cdn.com/catalog.json` |

Generar el hash del PIN:

```powershell
# PowerShell
$b = [Text.Encoding]::UTF8.GetBytes('TU_PIN')
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)).ToLower()
```

```bash
# Node
node -e "console.log(require('crypto').createHash('sha256').update('TU_PIN').digest('hex'))"
```

Copia `.env.example` a `.env` en local para probarlas (`.env*` está en
`.gitignore`, salvo `.env.example`). En Netlify/Vercel defínelas en
*Settings → Environment Variables* del proyecto.

> Nota de seguridad: al ser una PWA 100 % local sin backend, el PIN solo
> controla qué controles de administración se muestran en el dispositivo; no
> sustituye la seguridad de un servidor. El estado admin vive solo en
> `sessionStorage` (se cierra al terminar la sesión del navegador).

## Notas

- `vite.config.ts` usa `base: '/'`, `start_url/scope: '/'` y
  Workbox `navigateFallback: '/index.html'` (denylist para `/assets/`), de modo
  que la navegación SPA no interfiere con el worker de pdf.js.
- Cada despliegue genera hashes nuevos en `assets/`; el SW viejo se reemplaza
  solo (`registerType: autoUpdate`) gracias a `max-age=0` en `sw.js`.
- Los respaldos JSON exportados y cualquier PDF/Biblia personal están en
  `.gitignore`: no se suben al repositorio por accidente.
