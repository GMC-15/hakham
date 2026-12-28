-- Hakham · Esquema de comentarios/recomendaciones (Postgres: Neon o Supabase)
-- Ejecutar UNA vez en el SQL Editor / consola de tu Postgres (ver DEPLOY.md).
-- Idempotente: puede ejecutarse varias veces sin borrar datos.

CREATE TABLE IF NOT EXISTS feedback_messages (
  id BIGSERIAL PRIMARY KEY,
  -- Idempotencia: un envío offline reintentado no duplica filas.
  client_request_id UUID NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (
    category IN ('Mejora o idea', 'Reportar un error', 'Planes o Biblias', 'Otro')
  ),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 10 AND 1500),
  contact TEXT CHECK (contact IS NULL OR char_length(contact) <= 120),
  -- Solo metadatos anónimos opt-in (app/plataforma/PWA/plan/Biblia activa).
  meta_json JSONB,
  status TEXT NOT NULL DEFAULT 'unread'
    CHECK (status IN ('unread', 'read', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Paginación por cursor estable (más recientes primero).
CREATE INDEX IF NOT EXISTS idx_feedback_created_id
  ON feedback_messages (created_at DESC, id DESC);

-- Filtros por estado sin recorrer toda la tabla.
CREATE INDEX IF NOT EXISTS idx_feedback_status_created_id
  ON feedback_messages (status, created_at DESC, id DESC);
