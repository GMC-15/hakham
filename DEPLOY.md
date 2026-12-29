# Despliegue de Hakham (Netlify / Vercel)

Hakham es una SPA + PWA: se compila con Vite a `dist/` y se sirve por HTTPS
(obligatorio para Service Workers e instalación). Los datos del usuario
(libros, Biblias, progreso, resaltados) viven **en su dispositivo**
(IndexedDB): nunca se suben al servidor. Lo único que viaja al servidor son
los comentarios/recomendaciones que envíes desde Progreso (y la validación
del PIN de administrador, que nunca sale en texto plano hacia el cliente).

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

## API de comentarios + PIN en servidor (Neon/Supabase + Vercel)

Las funciones de `api/` (login por PIN, sesión, comentarios y bandeja admin)
se ejecutan en Vercel y usan Postgres vía `DATABASE_URL`. Sin esas variables,
la app sigue funcionando igual: el formulario deja los comentarios en la cola
offline del dispositivo hasta que el servidor esté configurado.

> El **PIN de la app vuelve a validarse en el dispositivo**
> (`VITE_ADMIN_PIN_HASH`, ver «Variables de entorno»): entrar en modo
> administrador, el respaldo y las herramientas de Biblias/planes funcionan
> **sin conexión y sin depender de Vercel**. La sesión del servidor
> (`ADMIN_PIN_HASH` + `ADMIN_SESSION_SECRET`) solo protege los datos de la
> bandeja de comentarios en la API.

### 1. Crear la base de datos y ejecutar el esquema

1. En [neon.tech](https://neon.tech) (o Supabase), crea un proyecto Postgres.
2. En Vercel → tu proyecto → **Storage → Create Database** puedes conectar
   Neon/Supabase al proyecto; Vercel inyecta `DATABASE_URL` automáticamente si
   eliges esa vía.
3. Abre el **SQL Editor** de Neon/Supabase y ejecuta una vez el contenido de
   `api/schema.sql` (idempotente, no borra datos). Crea la tabla
   `feedback_messages` con sus índices de paginación por cursor.

> **Fase 1 (pedidos de oración):** vuelve a ejecutar el `api/schema.sql`
> actualizado en Neon/Supabase una sola vez para crear también
> `prayer_requests` y `monthly_meeting`. No se requieren nuevas variables de
> entorno en Vercel.

### 2. Generar el hash del PIN y el secreto de sesión (en local)

No escribas el PIN en ningún archivo del repo: ejecútalo solo en tu terminal
y pega únicamente el resultado en Vercel.

```bash
# Hash SHA-256 del PIN (sustituye TU_PIN en la terminal, no en un archivo):
node -e "console.log(require('crypto').createHash('sha256').update('TU_PIN').digest('hex'))"

# Secreto largo y aleatorio para firmar la cookie de sesión:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

PowerShell (solo el hash):

```powershell
$b = [Text.Encoding]::UTF8.GetBytes('TU_PIN')
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)).ToLower()
```

### 3. Variables en Vercel y redeploy

En Vercel → **Settings → Environment Variables** define (solo servidor, sin
prefijo `VITE_`):

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | cadena de conexión de Neon/Supabase |
| `ADMIN_PIN_HASH` | salida del comando de hash del paso 2 (64 hex) |
| `ADMIN_SESSION_SECRET` | salida del comando de secreto del paso 2 |

Después haz **Redeploy** (Deployments → ⋯ → Redeploy). Comprobaciones:

1. `GET /api/admin/feedback` sin sesión devuelve `401`.
2. Envía un comentario desde Progreso: aparece confirmación al instante
   («Su comentario ha sido enviado correctamente.») y, con el PIN correcto,
   en la bandeja del administrador.
3. Sin conexión, el comentario queda en la cola offline y se envía una sola
   vez al reconectar (idempotencia por `client_request_id`).

## Verificación tras desplegar

1. Abre la URL de producción y confirma que carga la app (HTTPS ✓).
2. Comprueba en el navegador (DevTools → *Application → Service Workers*) que
   `sw.js` está **activado** y que en *Cache Storage* existe el precaché.
3. Recarga con el móvil sin conexión: la app debe abrir igual (offline).
4. Instálala: Android/Chrome → «Instalar app»; iPhone/Safari → **Compartir →
   Añadir a pantalla de inicio** (es el aviso que la propia app muestra en iOS).

## Variables de entorno

**De servidor (solo Vercel, nunca en el bundle):** `DATABASE_URL`,
`ADMIN_PIN_HASH` y `ADMIN_SESSION_SECRET` — ver la sección anterior
«API de comentarios + PIN en servidor». Son las variables de `.env.example`.

**De build-time (Vite):**

| Variable | Para qué |
| --- | --- |
| `VITE_ADMIN_PIN_HASH` | SHA-256 en hex del PIN que protege el modo administrador **en el dispositivo** (validación local, sin red; funciona offline). Si no está definida (desarrollo local), el admin se activa tras el disparador silencioso, sin pedir PIN. |
| `VITE_BIBLE_CATALOG_URL` | URL de tu propio `catalog.json` (array o `{ "translations": [...] }`) con entradas `{id, name, shortName, language, licenseInfo, format: "structured-json", url}`. Acepta JSON tipo YouVersion o el formato compacto `.json.gz` de la app. Sin ella, el catálogo usa las versiones incluidas + bible.helloao.org. |

Generar el hash del PIN (solo en tu terminal; nunca escribas el PIN en el repo):

```powershell
$b = [Text.Encoding]::UTF8.GetBytes('TU_PIN')
[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)).ToLower()
```

```bash
node -e "console.log(require('crypto').createHash('sha256').update('TU_PIN').digest('hex'))"
```

> Nota de seguridad: como antes, el PIN local solo controla qué controles de
> administración se muestran en el dispositivo (`sessionStorage`, se pierde
> al cerrar la sesión del navegador); no sustituye la seguridad de un
> servidor. Los endpoints de datos de la bandeja exigen la cookie de sesión
> del servidor (401 sin sesión). Tu biblioteca, Biblias, notas y resaltados
> siguen viviendo solo en tu dispositivo: el servidor solo guarda los
> comentarios que envías.

## Notas

- `vite.config.ts` usa `base: '/'`, `start_url/scope: '/'` y
  Workbox `navigateFallback: '/index.html'` (denylist para `/assets/`), de modo
  que la navegación SPA no interfiere con el worker de pdf.js.
- Cada despliegue genera hashes nuevos en `assets/`; el SW viejo se reemplaza
  solo (`registerType: autoUpdate`) gracias a `max-age=0` en `sw.js`.
- Los respaldos JSON exportados y cualquier PDF/Biblia personal están en
  `.gitignore`: no se suben al repositorio por accidente.
