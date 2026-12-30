-- Se agrega el proyecto de una carga aceptada, nunca una segunda visita.
-- No hay claves foráneas, triggers ni escrituras en el circuito de atribución.
create table private.visualizaciones_proyecto_v1 (
  request_id uuid primary key,
  proyecto_id uuid not null,
  vista_en timestamptz not null,
  prueba_qa boolean not null default false
);
create index visualizaciones_proyecto_fecha_v1
  on private.visualizaciones_proyecto_v1 (proyecto_id, vista_en);
alter table private.visualizaciones_proyecto_v1 enable row level security;
revoke all on table private.visualizaciones_proyecto_v1 from public, anon, authenticated, service_role;

-- Sólo el ID de una navegación reciente y ya aceptada permite completar el dato.
-- La fecha viene del registro aceptado. Sólo escribe el servidor de QA.
create function public.rpc_registrar_visualizacion_proyecto_v1(
  p_request_id uuid, p_slug text, p_prueba_qa boolean
) returns boolean
language plpgsql volatile security definer set search_path = ''
as $fn$
begin
  insert into private.visualizaciones_proyecto_v1 (request_id, proyecto_id, vista_en, prueba_qa)
  select n.request_id, p.id, n.created_at, p_prueba_qa is true
    from private.qr_navegaciones_v1 n
    join public.visitas v on v.id = n.visita_id and v.pagina = '/proyecto-mini'
    join public.proyectos_publicos_v1 p on p.slug = p_slug
   where n.request_id = p_request_id
     and n.created_at between statement_timestamp() - interval '5 minutes' and statement_timestamp()
     and n.resultado in ('pageview_direct','pageview_tracked') and n.http_status = 200
     and v.propiedad_id is null and v.canal_via is null
  on conflict (request_id) do nothing;
  return found or exists (
    select 1 from private.visualizaciones_proyecto_v1 x
    join public.proyectos p on p.id = x.proyecto_id
    where x.request_id = p_request_id and p.slug = p_slug
  );
end
$fn$;
revoke all on function public.rpc_registrar_visualizacion_proyecto_v1(uuid,text,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.rpc_registrar_visualizacion_proyecto_v1(uuid,text,boolean)
  to service_role;

-- El desarrollador sólo recibe cantidades por día de su proyecto. La fecha
-- efectiva se fija al instalar esta versión, independientemente del entorno.
do $instalar$
begin
execute format($lector$
create function public.rpc_desarrollador_visualizaciones_proyecto_v1()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_tz constant text := 'America/Argentina/Buenos_Aires';
  v_id uuid;
  v_slug text;
  v_alta timestamptz;
  v_dias jsonb;
  v_total bigint;
begin
  if private.l1_es_desarrollador_vivo_v1(v_uid) is not true then
    raise exception using errcode = '42501', message = 'DESARROLLADOR_NO_AUTORIZADO';
  end if;
  select p.id, p.slug, p.created_at into strict v_id, v_slug, v_alta
    from auth.users u
    join public.proyectos p on p.slug = nullif(btrim(u.raw_app_meta_data->>'proyecto_slug'), '')
   where u.id = v_uid;

  with vistas as (
    -- El clic solo no acredita que el navegador haya mostrado el destino.
    select a.created_at as instante, false as prueba
      from private.qr_ingresos_v1 i
      join private.qr_aterrizajes_v1 a on a.ingreso_id = i.id
       and a.path = '/proyecto-mini' and a.proyecto_slug_snapshot = i.proyecto_slug_snapshot
      join private.qr_navegaciones_v1 n on n.request_id = a.pageview_request_id
       and n.ingreso_id = i.id and n.resultado = 'landing_absorbed'
     where i.proyecto_id = v_id and i.pagina = '/proyecto-mini'
    union all
    -- Navegación y recargas. Un aterrizaje nunca se escribe en esta tabla.
    select x.vista_en, x.prueba_qa from private.visualizaciones_proyecto_v1 x where x.proyecto_id = v_id
    union all
    -- El registro antiguo guardaba el slug exacto. No inferir por canal ni por la ruta común.
    select v.created_at, false from public.visitas v
     where v.pagina = v_slug and left(v.pagina,1) <> '/' and v.created_at >= v_alta
       and not exists (select 1 from private.qr_ingresos_v1 i where i.visita_id = v.id)
  ), diarios as (
    select (instante at time zone v_tz)::date dia, count(*) filter (where not prueba) n,
           count(*) filter (where prueba) ensayos from vistas
     where instante <= statement_timestamp() group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('dia',dia,'n',n,'ensayos',ensayos) order by dia),'[]'::jsonb),
         coalesce(sum(n),0)::bigint into v_dias, v_total from diarios;

  return jsonb_build_object('proyecto_id',v_id,'alta',(v_alta at time zone v_tz)::date,
    'inicio_medicion',%L::date,
    'total',v_total,'dias',v_dias);
exception when no_data_found or too_many_rows then
  raise exception using errcode = '42501', message = 'DESARROLLADOR_SIN_PROYECTO_UNICO';
end
$fn$;
$lector$, (statement_timestamp() at time zone 'America/Argentina/Buenos_Aires')::date);
end
$instalar$;
revoke all on function public.rpc_desarrollador_visualizaciones_proyecto_v1()
  from public, anon, authenticated, service_role;
grant execute on function public.rpc_desarrollador_visualizaciones_proyecto_v1() to authenticated;

do $check$
declare
  v_leer regprocedure := 'public.rpc_desarrollador_visualizaciones_proyecto_v1()'::regprocedure;
  v_anotar regprocedure := 'public.rpc_registrar_visualizacion_proyecto_v1(uuid,text,boolean)'::regprocedure;
begin
  if has_function_privilege('anon',v_leer,'execute')
     or has_function_privilege('service_role',v_leer,'execute')
     or not has_function_privilege('authenticated',v_leer,'execute')
     or has_function_privilege('anon',v_anotar,'execute')
     or has_function_privilege('authenticated',v_anotar,'execute')
     or not has_function_privilege('service_role',v_anotar,'execute')
     or has_table_privilege('anon','private.visualizaciones_proyecto_v1','select,insert,update,delete')
     or has_table_privilege('authenticated','private.visualizaciones_proyecto_v1','select,insert,update,delete') then
    raise exception 'PRIVACIDAD_VISUALIZACIONES_INVALIDA';
  end if;
end
$check$;
