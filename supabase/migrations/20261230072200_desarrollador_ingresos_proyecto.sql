-- Panel del desarrollador. Solo lectura de aperturas del proyecto de la sesión.
-- Se conserva el contrato de grupos por fecha, referencia propia y vía.
-- Requiere la función previa para conservar propietario y permisos al reemplazarla.
do $precheck$
begin
  if to_regprocedure('public.rpc_desarrollador_aperturas_proyecto_v1(timestamptz)') is null then
    raise exception 'PANEL_DEV_APERTURAS_PREVIA_INEXISTENTE';
  end if;
  if to_regclass('private.qr_ingresos_v1') is null then
    raise exception 'PANEL_DEV_REGISTRO_DE_INGRESOS_INEXISTENTE';
  end if;
end
$precheck$;

create or replace function public.rpc_desarrollador_aperturas_proyecto_v1(
  p_corte timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_slug text;
  v_proyecto_id uuid;
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_corte timestamptz := coalesce(p_corte, statement_timestamp());
  v_inicio_horario timestamptz;
  v_total bigint;
  v_grupos jsonb;
begin
  if not private.l1_es_desarrollador_vivo_v1(v_uid) then
    raise exception using errcode = '42501', message = 'L1_DESARROLLADOR_NO_AUTORIZADO';
  end if;

  select nullif(btrim(u.raw_app_meta_data->>'proyecto_slug'), '')
    into v_slug
  from auth.users u
  where u.id = v_uid;

  v_proyecto_id := (select p.id from public.proyectos p where p.slug = v_slug);
  if v_proyecto_id is null then
    raise exception using errcode = '42501', message = 'L1_DESARROLLADOR_PROYECTO_INEXISTENTE';
  end if;

  if p_corte is not null and p_corte > statement_timestamp() then
    raise exception using errcode = '22023', message = 'L1_DESARROLLADOR_CORTE_FUTURO';
  end if;

  -- Tramos horarios desde el inicio de ayer (hora argentina); antes, tramos diarios.
  v_inicio_horario := (date_trunc('day', v_corte at time zone v_tz) - interval '1 day') at time zone v_tz;

  with propios as (
    select r.codigo
    from public.referencias r
    where r.proyecto_slug = v_slug and r.codigo is not null
    union
    select c.codigo
    from public.canales c
    where c.codigo is not null
      and c.id in (select r.canal_id from public.referencias r where r.proyecto_slug = v_slug)
  ), entradas as (
    -- Histórico: las aperturas anteriores al registro protegido guardaban el slug.
    select v.created_at, v.canal_ref, v.canal_via
    from public.visitas v
    where v.pagina = v_slug and v.pagina not like '/%'
      and v.created_at <= v_corte
      and not exists (select 1 from private.qr_ingresos_v1 i where i.visita_id = v.id)
    union all
    -- El destino efectivo se fijó al abrir. Cada ingreso tiene una visita única.
    -- Una navegación posterior, una consulta o el destino actual no acreditan la apertura.
    -- La identidad es el UUID del desarrollo, aunque luego cambie su nombre público.
    select i.created_at, i.codigo, i.via
    from private.qr_ingresos_v1 i
    join public.visitas v on v.id = i.visita_id
      and v.pagina = i.pagina and v.canal_ref = i.codigo and v.canal_via = i.via
    where i.proyecto_id = v_proyecto_id
      and i.pagina = '/proyecto-mini' and i.via in ('qr', 'link')
      and i.created_at <= v_corte and v.created_at <= v_corte
  ), aperturas as (
    select
      case when v.created_at >= v_inicio_horario
        then date_trunc('hour', v.created_at at time zone v_tz) at time zone v_tz
        else date_trunc('day', v.created_at at time zone v_tz) at time zone v_tz
      end as desde,
      case when v.canal_ref in (select p.codigo from propios p) then v.canal_ref end as canal_ref,
      case
        when v.canal_via = 'qr' then 'qr'
        when v.canal_via = 'link' then 'link'
        when v.canal_via in ('directo', 'directa') or v.canal_ref is null then 'directo'
        else 'no_identificado'
      end as clase
    from entradas v
  ), grupos as (
    select a.desde, a.canal_ref, a.clase, count(*)::bigint as aperturas
    from aperturas a
    group by a.desde, a.canal_ref, a.clase
  )
  select
    coalesce(sum(g.aperturas), 0)::bigint,
    coalesce(jsonb_agg(jsonb_build_object(
      'desde', g.desde,
      'canal_ref', g.canal_ref,
      'clase', g.clase,
      'aperturas', g.aperturas
    ) order by g.desde, g.canal_ref nulls first, g.clase), '[]'::jsonb)
    into v_total, v_grupos
  from grupos g;

  return jsonb_build_object(
    'corte_created_at', v_corte,
    'inicio_horario', v_inicio_horario,
    'total_aperturas', v_total,
    'grupos', v_grupos
  );
end
$function$;

do $postcheck$
declare
  v_fn regprocedure := 'public.rpc_desarrollador_aperturas_proyecto_v1(timestamptz)'::regprocedure;
begin
  if not exists (select 1 from pg_proc p where p.oid = v_fn and p.prosecdef
                 and p.provolatile = 's' and p.proconfig @> array['search_path=""'])
     or not has_function_privilege('authenticated', v_fn, 'EXECUTE')
     or has_function_privilege('anon', v_fn, 'EXECUTE')
     or has_function_privilege('service_role', v_fn, 'EXECUTE') then
    raise exception 'PANEL_DEV_APERTURAS_CONTRATO_INESPERADO';
  end if;
end
$postcheck$;
