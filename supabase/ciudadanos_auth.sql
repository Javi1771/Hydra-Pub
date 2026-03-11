-- ============================================================
-- Migración: Auth del Portal Ciudadano
-- Ejecutar en el editor SQL de Supabase
-- NOTA: La columna `folio` en `citizens` YA EXISTE — no se toca.
-- ============================================================

-- ─── 1. Agregar auth_user_id a citizens ──────────────────────────────────────
-- Vincula el registro de citizen con su cuenta en auth.users.
-- Se rellena la primera vez que el ciudadano hace login en el portal.
ALTER TABLE citizens ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE;

COMMENT ON COLUMN citizens.auth_user_id IS
  'UUID del usuario en auth.users. Permite resolver el citizen desde el JWT sin depender '
  'del patrón de email sintético. Se rellena en el primer login del portal ciudadano.';

CREATE INDEX IF NOT EXISTS idx_citizens_auth_user_id
  ON citizens (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- ─── 2. Agregar password_temp a profiles ─────────────────────────────────────
-- Indica si el ciudadano tiene contraseña temporal asignada por un admin.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS password_temp BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN profiles.password_temp IS
  'Si TRUE, el ciudadano debe cambiar su contraseña en el próximo inicio de sesión.';

-- ─── 3. Función para resolver citizen desde email de auth ────────────────────
-- Soporta tanto email real como email sintético de folio (@bunker.local).
-- Ejemplo: 'ciu001@bunker.local' → citizen con folio sanitizado 'ciu001'
CREATE OR REPLACE FUNCTION resolve_citizen_by_auth_email(p_email TEXT)
RETURNS TABLE (
  id         UUID,
  nombre     TEXT,
  apellidos  TEXT,
  email      TEXT,
  telefono   TEXT,
  curp       TEXT,
  folio      TEXT,
  auth_user_id UUID
)
LANGUAGE plpgsql STABLE
AS $$
DECLARE
  v_sanitized TEXT;
BEGIN
  -- 1. Buscar por email real
  RETURN QUERY
    SELECT c.id, c.nombre, c.apellidos, c.email, c.telefono, c.curp, c.folio, c.auth_user_id
    FROM citizens c
    WHERE c.email = p_email
    LIMIT 1;

  IF FOUND THEN RETURN; END IF;

  -- 2. Email sintético: {folio_sanitizado}@bunker.local
  IF p_email LIKE '%@bunker.local' THEN
    v_sanitized := split_part(p_email, '@', 1);
    RETURN QUERY
      SELECT c.id, c.nombre, c.apellidos, c.email, c.telefono, c.curp, c.folio, c.auth_user_id
      FROM citizens c
      WHERE lower(regexp_replace(c.folio, '[^a-zA-Z0-9]', '', 'g')) = v_sanitized
      LIMIT 1;
  END IF;
END;
$$;

-- Permisos para que el service role pueda ejecutarla
GRANT EXECUTE ON FUNCTION resolve_citizen_by_auth_email(TEXT) TO service_role;
