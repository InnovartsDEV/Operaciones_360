DO $$
DECLARE
  v_a uuid;
  v_b uuid;
  v_quote uuid[];
  v_form uuid[];
  v_policy uuid[];
  v_approval uuid[];
  v_signable uuid[];
  v_b_sources uuid[];
  v_conflicts text;
  v_row record;
  v_attr record;
  v_required boolean;
  v_support boolean;
  v_visible boolean;
  v_cuando text;
  v_lossy boolean;
  v_count integer;
  v_a_name constant text := 'Documentos que pide al cliente';
  v_a_description constant text := 'Documentos que el cliente sube: al solicitar el servicio, al autorizar la cotización, o que carga el personal internamente.';
  v_b_name constant text := 'Documentos que entrega al cliente';
  v_b_description constant text := 'Documentos que la empresa entrega al cliente: formatos descargables, política de datos, anexos de la cotización o documentos por solicitud (ej. contrato).';
  v_valid_cuando constant text[] := ARRAY['SOLICITUD_OBLIGATORIO', 'SOLICITUD_OPCIONAL', 'COTIZACION_OBLIGATORIO', 'COTIZACION_OPCIONAL', 'AMBOS_OPCIONAL', 'INTERNO'];
  v_cuando_options constant jsonb := '[
    {"value": "SOLICITUD_OBLIGATORIO", "label": "Obligatorio para clientes nuevos al solicitar"},
    {"value": "SOLICITUD_OPCIONAL", "label": "Opcional al solicitar el servicio"},
    {"value": "COTIZACION_OBLIGATORIO", "label": "Obligatorio para autorizar la cotización"},
    {"value": "COTIZACION_OPCIONAL", "label": "Opcional al autorizar la cotización"},
    {"value": "AMBOS_OPCIONAL", "label": "Opcional al solicitar y al autorizar"},
    {"value": "INTERNO", "label": "Lo carga el personal, no se pide al cliente"}
  ]'::jsonb;
  v_donde_options constant jsonb := '[
    {"value": "FORMULARIO", "label": "Formato descargable en el formulario"},
    {"value": "POLITICA_DATOS", "label": "Política que el cliente acepta en el formulario"},
    {"value": "COTIZACION", "label": "Se envía con la cotización (correo y portal)"},
    {"value": "POR_SOLICITUD", "label": "Lo sube el personal en cada solicitud (ej. contrato)"}
  ]'::jsonb;
BEGIN
  SELECT id INTO v_a
  FROM parameter_types
  WHERE code = 'DOCUMENTO_REQUERIDO' AND organization_id IS NULL AND is_system AND deleted_at IS NULL
  ORDER BY created_at
  LIMIT 1;

  IF v_a IS NULL THEN
    INSERT INTO parameter_types (id, code, name, description, organization_id, is_system, created_at, updated_at)
    VALUES (uuidv7(), 'DOCUMENTO_REQUERIDO', v_a_name, v_a_description, NULL, true, now(), now())
    RETURNING id INTO v_a;
  ELSE
    UPDATE parameter_types
    SET name = v_a_name, description = v_a_description, updated_at = now()
    WHERE id = v_a
      AND (name IS DISTINCT FROM v_a_name OR description IS DISTINCT FROM v_a_description);
  END IF;

  SELECT id INTO v_b
  FROM parameter_types
  WHERE code = 'DOCUMENTO_ENTREGABLE' AND organization_id IS NULL AND is_system AND deleted_at IS NULL
  ORDER BY created_at
  LIMIT 1;

  IF v_b IS NULL THEN
    INSERT INTO parameter_types (id, code, name, description, organization_id, is_system, created_at, updated_at)
    VALUES (uuidv7(), 'DOCUMENTO_ENTREGABLE', v_b_name, v_b_description, NULL, true, now(), now())
    RETURNING id INTO v_b;
  ELSE
    UPDATE parameter_types
    SET name = v_b_name, description = v_b_description, updated_at = now()
    WHERE id = v_b
      AND (name IS DISTINCT FROM v_b_name OR description IS DISTINCT FROM v_b_description);
  END IF;

  DELETE FROM parameter_type_attributes
  WHERE parameter_type_id = v_a
    AND name IN ('requiredAtIntake', 'supportDocument', 'visibleInQuote');

  FOR v_attr IN
    SELECT *
    FROM (VALUES
      (v_a, 'cuando', '¿Cuándo se pide?', 'SELECT', true, 0, v_cuando_options),
      (v_a, 'maxFiles', 'Máximo de archivos permitidos', 'NUMBER', false, 1, NULL::jsonb),
      (v_b, 'dondeSeVe', '¿Dónde se ve?', 'SELECT', true, 0, v_donde_options),
      (v_b, 'url', 'Archivo', 'FILE', false, 1, NULL::jsonb),
      (v_b, 'maxFiles', 'Máximo de archivos permitidos', 'NUMBER', false, 2, NULL::jsonb)
    ) AS t(type_id, name, label, value_type, required, display_order, options)
  LOOP
    IF EXISTS (
      SELECT 1 FROM parameter_type_attributes
      WHERE parameter_type_id = v_attr.type_id AND name = v_attr.name
    ) THEN
      UPDATE parameter_type_attributes
      SET label = v_attr.label,
          type = v_attr.value_type::"AttributeValueType",
          required = v_attr.required,
          display_order = v_attr.display_order,
          options = v_attr.options
      WHERE parameter_type_id = v_attr.type_id
        AND name = v_attr.name
        AND (
          label IS DISTINCT FROM v_attr.label
          OR type IS DISTINCT FROM v_attr.value_type::"AttributeValueType"
          OR required IS DISTINCT FROM v_attr.required
          OR display_order IS DISTINCT FROM v_attr.display_order
          OR options IS DISTINCT FROM v_attr.options
        );
    ELSE
      INSERT INTO parameter_type_attributes (id, parameter_type_id, name, label, type, required, display_order, options)
      VALUES (
        uuidv7(),
        v_attr.type_id,
        v_attr.name,
        v_attr.label,
        v_attr.value_type::"AttributeValueType",
        v_attr.required,
        v_attr.display_order,
        v_attr.options
      );
    END IF;
  END LOOP;

  SELECT coalesce(array_agg(id), '{}') INTO v_quote
  FROM parameter_types
  WHERE code = 'DOCUMENTO_REQUERIDO_COTIZACION' AND organization_id IS NULL AND is_system AND deleted_at IS NULL;
  SELECT coalesce(array_agg(id), '{}') INTO v_form
  FROM parameter_types
  WHERE code = 'FORMATO_DESCARGABLE' AND organization_id IS NULL AND is_system AND deleted_at IS NULL;
  SELECT coalesce(array_agg(id), '{}') INTO v_policy
  FROM parameter_types
  WHERE code = 'POLITICA_DATOS' AND organization_id IS NULL AND is_system AND deleted_at IS NULL;
  SELECT coalesce(array_agg(id), '{}') INTO v_approval
  FROM parameter_types
  WHERE code = 'DOCUMENTO_APROBACION' AND organization_id IS NULL AND is_system AND deleted_at IS NULL;
  SELECT coalesce(array_agg(id), '{}') INTO v_signable
  FROM parameter_types
  WHERE code = 'DOCUMENTO_PARA_FIRMA' AND organization_id IS NULL AND is_system AND deleted_at IS NULL;
  v_b_sources := v_form || v_policy || v_approval || v_signable;

  SELECT string_agg(DISTINCT s.organization_id || ':' || s.code, ', ') INTO v_conflicts
  FROM parameters s
  JOIN parameters d
    ON d.organization_id = s.organization_id AND d.code = s.code AND d.id <> s.id
  WHERE s.deleted_at IS NULL
    AND d.deleted_at IS NULL
    AND s.parameter_type_id = ANY(v_quote)
    AND (d.parameter_type_id = v_a OR d.parameter_type_id = ANY(v_quote));
  IF v_conflicts IS NOT NULL THEN
    RAISE EXCEPTION 'document_catalogs: códigos repetidos al unir DOCUMENTO_REQUERIDO_COTIZACION en DOCUMENTO_REQUERIDO (organización:código): %', v_conflicts;
  END IF;

  SELECT string_agg(DISTINCT s.organization_id || ':' || s.code, ', ') INTO v_conflicts
  FROM parameters s
  JOIN parameters d
    ON d.organization_id = s.organization_id AND d.code = s.code AND d.id <> s.id
  WHERE s.deleted_at IS NULL
    AND d.deleted_at IS NULL
    AND s.parameter_type_id = ANY(v_b_sources)
    AND (d.parameter_type_id = v_b OR d.parameter_type_id = ANY(v_b_sources));
  IF v_conflicts IS NOT NULL THEN
    RAISE EXCEPTION 'document_catalogs: códigos repetidos al unir FORMATO_DESCARGABLE, POLITICA_DATOS, DOCUMENTO_APROBACION y DOCUMENTO_PARA_FIRMA en DOCUMENTO_ENTREGABLE (organización:código): %', v_conflicts;
  END IF;

  FOR v_row IN
    SELECT id, organization_id, code,
           CASE WHEN jsonb_typeof(attributes) = 'object' THEN attributes ELSE '{}'::jsonb END AS attributes
    FROM parameters
    WHERE parameter_type_id = v_a
      AND NOT (
        coalesce(jsonb_typeof(attributes -> 'cuando'), '') = 'string'
        AND (attributes ->> 'cuando') = ANY(v_valid_cuando)
      )
  LOOP
    v_required := NOT coalesce(v_row.attributes -> 'requiredAtIntake' = 'false'::jsonb, false);
    v_support := coalesce(v_row.attributes -> 'supportDocument' = 'true'::jsonb, false);
    v_visible := coalesce(v_row.attributes -> 'visibleInQuote' = 'true'::jsonb, false);
    v_lossy := false;

    IF v_row.code = 'COTIZACION' THEN
      v_cuando := 'INTERNO';
    ELSIF v_required THEN
      v_cuando := 'SOLICITUD_OBLIGATORIO';
      v_lossy := v_support OR v_visible;
    ELSIF v_support AND v_visible THEN
      v_cuando := 'AMBOS_OPCIONAL';
    ELSIF v_support THEN
      v_cuando := 'SOLICITUD_OPCIONAL';
    ELSIF v_visible THEN
      v_cuando := 'COTIZACION_OPCIONAL';
    ELSE
      v_cuando := 'INTERNO';
    END IF;

    IF v_row.code = 'RUT' AND v_cuando NOT IN ('SOLICITUD_OBLIGATORIO', 'SOLICITUD_OPCIONAL') THEN
      v_cuando := 'SOLICITUD_OBLIGATORIO';
      v_lossy := true;
    END IF;

    IF v_lossy THEN
      RAISE NOTICE 'document_catalogs: el parámetro % (organización %, código %) se mapeó a % con pérdida; atributos originales: %',
        v_row.id, v_row.organization_id, v_row.code, v_cuando, v_row.attributes;
    END IF;

    UPDATE parameters
    SET attributes = v_row.attributes || jsonb_build_object('cuando', v_cuando),
        updated_at = now()
    WHERE id = v_row.id;
  END LOOP;

  UPDATE parameters
  SET parameter_type_id = v_a,
      attributes = CASE WHEN jsonb_typeof(attributes) = 'object' THEN attributes ELSE '{}'::jsonb END
        || '{"cuando": "COTIZACION_OBLIGATORIO"}'::jsonb,
      updated_at = now()
  WHERE parameter_type_id = ANY(v_quote);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count > 0 THEN
    RAISE NOTICE 'document_catalogs: % parámetros movidos de DOCUMENTO_REQUERIDO_COTIZACION a DOCUMENTO_REQUERIDO', v_count;
  END IF;

  FOR v_row IN
    SELECT *
    FROM (VALUES
      (v_form, 'FORMULARIO', 'FORMATO_DESCARGABLE'),
      (v_policy, 'POLITICA_DATOS', 'POLITICA_DATOS'),
      (v_approval, 'COTIZACION', 'DOCUMENTO_APROBACION'),
      (v_signable, 'POR_SOLICITUD', 'DOCUMENTO_PARA_FIRMA')
    ) AS t(source_ids, donde_se_ve, source_code)
  LOOP
    UPDATE parameters
    SET parameter_type_id = v_b,
        attributes = CASE WHEN jsonb_typeof(attributes) = 'object' THEN attributes ELSE '{}'::jsonb END
          || jsonb_build_object('dondeSeVe', v_row.donde_se_ve),
        updated_at = now()
    WHERE parameter_type_id = ANY(v_row.source_ids);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count > 0 THEN
      RAISE NOTICE 'document_catalogs: % parámetros movidos de % a DOCUMENTO_ENTREGABLE (%)', v_count, v_row.source_code, v_row.donde_se_ve;
    END IF;
  END LOOP;

  UPDATE parameter_types
  SET deleted_at = now(), updated_at = now()
  WHERE code IN ('DOCUMENTO_REQUERIDO_COTIZACION', 'FORMATO_DESCARGABLE', 'POLITICA_DATOS', 'DOCUMENTO_APROBACION', 'DOCUMENTO_PARA_FIRMA')
    AND organization_id IS NULL
    AND is_system
    AND deleted_at IS NULL;
END
$$;
