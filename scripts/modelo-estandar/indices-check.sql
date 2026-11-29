SELECT 'index' AS kind, t.relname AS table_name, i.relname AS name, pg_get_indexdef(ix.indexrelid) AS definition
FROM pg_index ix
JOIN pg_class i ON i.oid = ix.indexrelid
JOIN pg_class t ON t.oid = ix.indrelid
WHERE t.relnamespace = 'public'::regnamespace
  AND (ix.indpred IS NOT NULL OR ix.indexprs IS NOT NULL)
UNION ALL
SELECT 'check', conrelid::regclass::text, conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE contype = 'c' AND connamespace = 'public'::regnamespace
ORDER BY 1, 2, 3;
