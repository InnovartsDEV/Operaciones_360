DO $$
DECLARE
  v_a uuid;
BEGIN
  SELECT id INTO v_a
  FROM parameter_types
  WHERE code = 'DOCUMENTO_REQUERIDO'
    AND organization_id IS NULL
    AND is_system = true
    AND deleted_at IS NULL
  LIMIT 1;

  IF v_a IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM parameter_type_attributes
    WHERE parameter_type_id = v_a AND name = 'url'
  ) THEN
    INSERT INTO parameter_type_attributes (id, parameter_type_id, name, label, type, required, display_order, options)
    VALUES (
      uuidv7(),
      v_a,
      'url',
      'Archivo para descargar y firmar (opcional)',
      'FILE'::"AttributeValueType",
      false,
      2,
      NULL
    );
  END IF;
END $$;
