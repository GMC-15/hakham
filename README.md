# Hakham 📖

Aplicación web progresiva (PWA) mobile-first para Android e iOS (Safari): plan
bíblico cronológico diario y biblioteca personal de libros en Markdown y PDF,
100% local (IndexedDB) y offline una vez instalada.

## Desarrollo

```bash
npm install
npm run dev     # servidor de desarrollo
npm run build   # typecheck (tsc) + build de producción en dist/
npm run preview # sirve el build para probar la PWA instalada
```

## Stack

- Vite 8 + React 19 + TypeScript + Tailwind CSS 3
- `vite-plugin-pwa` (manifest + service worker, `manifest.json`, theme `#1c1917`)
- `dexie` (IndexedDB) · `lucide-react` (iconos) · `marked` (Markdown)
- `pdfjs-dist` (lector PDF con worker incluido en el precache)

## Estructura

| Ruta | Descripción |
| --- | --- |
| `src/db/hakhamDB.ts` | Dexie: tablas `biblePlan`, `books`, `settings` |
| `src/data/chronologicalPlan.ts` | Primeros 30 días (Génesis y Job) + importador del JSON de 365 días |
| `src/components/Layout/` | Header con área segura + barra inferior (Hoy, Biblia, Libros, Progreso) |
| `src/components/InstallPrompt.tsx` | Aviso iOS Safari: Compartir → Añadir a pantalla de inicio |
| `src/pages/TodayView.tsx` | Lectura del día, racha y meta diaria del libro activo |
| `src/pages/BibleView.tsx` | Plan día a día, notas e importación del plan completo |
| `src/pages/BooksView.tsx` | Importar .md/.txt/.pdf (con fecha meta) y biblioteca |
| `src/pages/ProgressView.tsx` | Estadísticas, mapa de días y progreso de libros |
| `src/pages/ReaderView.tsx` | Lector MD (páginas virtuales) y PDF, con temas claro/sepia/carbón/OLED |

## Datos

Al arrancar, la app siembra en IndexedDB los ajustes de lectura y los primeros
30 días del plan cronológico. El plan completo de 365 días se importa desde la
pestaña **Biblia** con un JSON como:

```json
[
  { "day": 1, "passages": ["Génesis 1:1–2:25"] },
  { "day": 2, "passages": ["Génesis 3:1–4:26"] }
]
```

Los libros importados (Markdown como texto, PDF como `Blob`) viven solo en el
dispositivo; nada sale del navegador.
