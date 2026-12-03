CREATE OR REPLACE FUNCTION "tariffs_assert_unique_item_unit"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  tariff UUID;
  duplicated INT;
BEGIN
  EXECUTE format('SELECT ($1).%I', TG_ARGV[0]) INTO tariff USING NEW;
  SELECT count(*) INTO duplicated
  FROM "tariffs" t LEFT JOIN "tariff_waste_dimensions" d ON d."tariff_id" = t."id",
       "tariffs" o LEFT JOIN "tariff_waste_dimensions" od ON od."tariff_id" = o."id"
  WHERE t."id" = tariff AND t."basis" = 'ITEM_UNIT' AND t."deleted_at" IS NULL
    AND o."id" <> t."id" AND o."basis" = 'ITEM_UNIT' AND o."deleted_at" IS NULL
    AND o."organization_id" = t."organization_id" AND o."item_type_id" = t."item_type_id"
    AND o."measurement_unit_id" = t."measurement_unit_id"
    AND od."treatment_id" IS NOT DISTINCT FROM d."treatment_id";
  IF duplicated > 0 THEN
    RAISE EXCEPTION 'Ya existe una tarifa vigente para el mismo item, tratamiento y unidad (%)', tariff
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NULL;
END;
$$;
