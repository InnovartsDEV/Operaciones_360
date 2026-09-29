CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT public.unaccent('public.unaccent', $1) $$;

CREATE INDEX "parameters_name_trgm_idx" ON "parameters" USING gin (f_unaccent("name") gin_trgm_ops);
CREATE INDEX "parameters_code_trgm_idx" ON "parameters" USING gin (f_unaccent("code") gin_trgm_ops);
