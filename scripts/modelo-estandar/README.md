# Base de pruebas del modelo estándar

Postgres aislado para ensayar la migración al modelo estándar con una copia de QA.
No comparte datos ni puerto con la base de desarrollo (`postgres`, puerto 5432).

| Dato | Valor |
|---|---|
| Servicio compose | `postgres-estandar` (perfil `estandar`) |
| Puerto en el host | `5433` |
| Usuario / clave / base | `estandar` / `estandar` / `estandar` |
| URL desde el host | `postgresql://estandar:estandar@localhost:5433/estandar` |
| Dumps | `scripts/modelo-estandar/dumps/` (ignorado por git, montado en `/dumps` solo lectura) |

## Levantar y apagar

```bash
docker compose --profile estandar up -d postgres-estandar
docker compose --profile estandar stop postgres-estandar
```

## Traer la copia de QA

1. Generar el dump en el servidor de QA (formato custom, sin dueños ni permisos):

   ```bash
   docker compose -f compose.prod.qa.yml exec -T postgres \
     pg_dump -U authmodule -d authmodule -Fc --no-owner --no-acl > qa.dump
   ```

2. Copiar `qa.dump` a `scripts/modelo-estandar/dumps/qa.dump` en esta máquina.
   Los dumps nunca se suben al repositorio.

3. Restaurar en la base de pruebas:

   ```bash
   docker compose exec -T postgres-estandar \
     pg_restore -U estandar -d estandar --no-owner --no-acl --clean --if-exists /dumps/qa.dump
   ```

4. Confirmar que QA está en la misma migración que la rama:

   ```bash
   DATABASE_URL=postgresql://estandar:estandar@localhost:5433/estandar \
     pnpm --filter api exec prisma migrate status
   ```

   Si faltan migraciones, aplicarlas con `prisma migrate deploy` antes de tomar la foto inicial.

## Usar la base local de desarrollo en lugar de QA (lo que se hizo el 2026-11-24)

```bash
export MSYS_NO_PATHCONV=1   # solo en Git Bash de Windows
docker exec authmodule-postgres-1 pg_dump -U authmodule -d authmodule -Fc --no-owner --no-acl -f /tmp/local.dump
docker cp authmodule-postgres-1:/tmp/local.dump scripts/modelo-estandar/dumps/local-2026-11-24.dump
docker exec authmodule-postgres-1 rm /tmp/local.dump
```

La base local tenía aplicadas las 2 migraciones de `feat/liquidacion-clientes`, que esta rama no tiene.
Después de restaurar, se quitaron **solo en la base de pruebas** (`liquidations`, `liquidation_lines`,
los enums `Liquidation*` y sus 2 filas en `_prisma_migrations`).

## Controles

```bash
# Foto de datos
docker compose exec -T postgres-estandar psql -U estandar -d estandar -tA < scripts/modelo-estandar/baseline.sql \
  > scripts/modelo-estandar/out/baseline-before.txt

# Índices parciales y CHECK (control G7), comparar con out/indices-before.txt
docker compose exec -T postgres-estandar psql -U estandar -d estandar -AtF '|' < scripts/modelo-estandar/indices-check.sql \n  > scripts/modelo-estandar/out/indices-after.txt

# API de la rama contra la base de pruebas (puerto 3001, Redis /1 para no compartir la cola de correos)
cd apps/api && DATABASE_URL=postgresql://estandar:estandar@localhost:5433/estandar?schema=public \
  REDIS_URL=redis://localhost:6379/1 PORT=3001 pnpm exec nest start

# Foto de la API (con sesión del usuario de prueba qa.estandar@local.test en out/cookies.txt)
bash scripts/modelo-estandar/api-snapshot.sh scripts/modelo-estandar/out/snapshots/before
diff -r scripts/modelo-estandar/out/snapshots/before scripts/modelo-estandar/out/snapshots/after
```

## Volver al punto de partida

Cada ensayo de migración se repite desde cero restaurando el mismo dump (paso 3).
Para borrar todo, incluido el volumen:

```bash
docker compose --profile estandar down -v
```
