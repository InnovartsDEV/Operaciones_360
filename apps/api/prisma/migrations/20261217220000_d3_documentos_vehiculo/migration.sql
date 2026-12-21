DO $$
DECLARE
  v_type UUID;
BEGIN
  SELECT id INTO v_type
  FROM parameter_types
  WHERE code = 'DOCUMENTO_VEHICULO'
    AND organization_id IS NULL
    AND is_system
    AND deleted_at IS NULL
  ORDER BY created_at
  LIMIT 1;

  IF v_type IS NULL THEN
    INSERT INTO parameter_types (id, code, name, description, organization_id, is_system, created_at, updated_at)
    VALUES (
      uuidv7(),
      'DOCUMENTO_VEHICULO',
      'Documentos de vehículo',
      'Documentos que exige la empresa para sus vehículos y equipos.',
      NULL,
      true,
      now(),
      now()
    )
    RETURNING id INTO v_type;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM parameter_type_attributes
    WHERE parameter_type_id = v_type AND name = 'requiresExpiry'
  ) THEN
    INSERT INTO parameter_type_attributes (id, parameter_type_id, name, label, type, required, display_order, options)
    VALUES (uuidv7(), v_type, 'requiresExpiry', 'Exige fecha de vencimiento', 'BOOLEAN'::"AttributeValueType", false, 0, NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM parameter_type_attributes
    WHERE parameter_type_id = v_type AND name = 'required'
  ) THEN
    INSERT INTO parameter_type_attributes (id, parameter_type_id, name, label, type, required, display_order, options)
    VALUES (uuidv7(), v_type, 'required', 'Obligatorio', 'BOOLEAN'::"AttributeValueType", false, 1, NULL);
  END IF;

  INSERT INTO parameters (parameter_type_id, organization_id, code, name, description, active, attributes, created_at, updated_at)
  SELECT
    v_type,
    o.id,
    'SOAT',
    'SOAT',
    NULL,
    true,
    '{"requiresExpiry": true, "required": true}'::jsonb,
    now(),
    now()
  FROM organization o
  WHERE NOT EXISTS (
    SELECT 1 FROM parameters p
    WHERE p.organization_id = o.id
      AND p.parameter_type_id = v_type
      AND p.code = 'SOAT'
      AND p.deleted_at IS NULL
  );

  INSERT INTO parameters (parameter_type_id, organization_id, code, name, description, active, attributes, created_at, updated_at)
  SELECT
    v_type,
    o.id,
    'TECNOMECANICA',
    'Revisión técnico-mecánica',
    NULL,
    true,
    '{"requiresExpiry": true, "required": true}'::jsonb,
    now() + interval '1 millisecond',
    now()
  FROM organization o
  WHERE NOT EXISTS (
    SELECT 1 FROM parameters p
    WHERE p.organization_id = o.id
      AND p.parameter_type_id = v_type
      AND p.code = 'TECNOMECANICA'
      AND p.deleted_at IS NULL
  );

  INSERT INTO parameters (parameter_type_id, organization_id, code, name, description, active, attributes, created_at, updated_at)
  SELECT
    v_type,
    o.id,
    'POLIZA_AMBIENTAL',
    'Póliza ambiental',
    NULL,
    true,
    '{"requiresExpiry": true, "required": true}'::jsonb,
    now() + interval '2 milliseconds',
    now()
  FROM organization o
  WHERE EXISTS (
    SELECT 1 FROM organization_modules m
    WHERE m.organization_id = o.id
      AND m.module = 'WASTE'
      AND m.enabled
  )
  AND NOT EXISTS (
    SELECT 1 FROM parameters p
    WHERE p.organization_id = o.id
      AND p.parameter_type_id = v_type
      AND p.code = 'POLIZA_AMBIENTAL'
      AND p.deleted_at IS NULL
  );
END
$$;
