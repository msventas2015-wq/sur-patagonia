-- Solo Administración. Corrobora la apertura de cada página sin cambiar visitas ni exponer el recorrido.
CREATE FUNCTION public.rpc_admin_navegacion_pasiva_v1(p_visitas uuid[])
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
BEGIN
  IF private.e2_es_admin_vivo_v6() IS NOT TRUE THEN
    RAISE EXCEPTION 'E2_ADMIN_VIVO_REQUERIDO' USING ERRCODE = '42501';
  END IF;
  IF p_visitas IS NULL OR cardinality(p_visitas) > 400 THEN
    RAISE EXCEPTION 'LOTE_VISITAS_INVALIDO' USING ERRCODE = '22023';
  END IF;

  -- El ingreso puede ser anterior al período de la visita. Sin evidencia, no se infiere la vía.
  RETURN (
    SELECT coalesce(jsonb_object_agg(v.id::text, i.via), '{}'::jsonb)
    FROM public.visitas v
    JOIN private.qr_navegaciones_v1 n ON n.visita_id = v.id AND n.resultado = 'pageview_tracked'
    JOIN private.qr_ingresos_v1 i ON i.id = n.ingreso_id AND i.codigo = v.canal_ref
    JOIN public.canales c ON c.id = i.canal_id AND c.tipo = 'punto_venta'
    JOIN public.referencias r ON r.id = i.referencia_id AND r.canal_id = c.id AND r.codigo = i.codigo
    JOIN public.visitas entrada ON entrada.id = i.visita_id
      AND entrada.canal_ref = i.codigo AND entrada.canal_via = i.via
    WHERE v.id = ANY(p_visitas) AND v.canal_via IS NULL AND i.via IN ('qr','link')
      AND v.id <> entrada.id AND v.created_at >= i.created_at AND v.created_at < i.handoff_expira
  );
END
$fn$;

REVOKE ALL ON FUNCTION public.rpc_admin_navegacion_pasiva_v1(uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_navegacion_pasiva_v1(uuid[]) TO authenticated;
NOTIFY pgrst, 'reload schema';
