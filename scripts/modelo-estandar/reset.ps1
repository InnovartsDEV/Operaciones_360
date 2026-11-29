# Deja la base de pruebas exactamente en el punto de partida del ensayo y aplica las migraciones de la rama.
# Uso (desde la raíz del repo):  powershell -File scripts/modelo-estandar/reset.ps1 [-NoMigrate]
param(
  [string]$Dump = 'estandar-con-casos-2026-11-24.dump',
  [switch]$NoMigrate
)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Push-Location $root
try {
  # Borrar el schema entero evita choques entre tablas nuevas y las del dump.
  docker compose exec -T postgres-estandar psql -U estandar -d estandar -v ON_ERROR_STOP=1 -qc `
    'drop schema public cascade; create schema public;'
  docker compose exec -T postgres-estandar pg_restore -U estandar -d estandar --no-owner --no-acl "/dumps/$Dump"
  if ($LASTEXITCODE -ne 0) { throw "pg_restore falló ($LASTEXITCODE)" }
  if (-not $NoMigrate) {
    Push-Location apps\api
    $env:DATABASE_URL = 'postgresql://estandar:estandar@localhost:5433/estandar?schema=public'
    pnpm exec prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy falló' }
    Pop-Location
  }
  docker compose exec -T postgres-estandar psql -U estandar -d estandar -v ON_ERROR_STOP=1 -qc `
    "update users set role = 'superadmin' where email = 'qa.estandar@local.test';"
  docker compose exec -T postgres-estandar psql -U estandar -d estandar -tAc 'select count(*) || '' migraciones'' from _prisma_migrations'
} finally {
  Pop-Location
}
