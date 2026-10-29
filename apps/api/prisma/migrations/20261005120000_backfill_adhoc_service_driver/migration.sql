WITH single_driver AS (
    SELECT
        va.organization_id,
        va.vehicle_id::text AS vehicle_id,
        MIN(va.driver_id::text)::uuid AS driver_id
    FROM vehicle_assigned va
    JOIN drivers d ON d.id = va.driver_id AND d.is_active AND d.deleted_at IS NULL
    WHERE va.is_active AND va.deleted_at IS NULL
    GROUP BY va.organization_id, va.vehicle_id
    HAVING COUNT(*) = 1
)
UPDATE scheduled_services ss
SET driver_id = sd.driver_id,
    driver_name = COALESCE(ss.driver_name, d.name)
FROM single_driver sd
JOIN drivers d ON d.id = sd.driver_id
WHERE ss.source_type = 'AD_HOC'
  AND ss.driver_id IS NULL
  AND ss.organization_id = sd.organization_id
  AND ss.vehicle_id = sd.vehicle_id
  AND (ss.driver_name IS NULL OR LOWER(TRIM(ss.driver_name)) = LOWER(TRIM(d.name)));

UPDATE scheduled_services ss
SET driver_id = d.id
FROM drivers d
WHERE ss.source_type = 'AD_HOC'
  AND ss.driver_id IS NULL
  AND ss.driver_name IS NOT NULL
  AND d.organization_id = ss.organization_id
  AND d.is_active
  AND d.deleted_at IS NULL
  AND LOWER(TRIM(d.name)) = LOWER(TRIM(ss.driver_name))
  AND (
    SELECT COUNT(*) FROM drivers d2
    WHERE d2.organization_id = ss.organization_id
      AND d2.is_active
      AND d2.deleted_at IS NULL
      AND LOWER(TRIM(d2.name)) = LOWER(TRIM(ss.driver_name))
  ) = 1;
