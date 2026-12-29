// El tipo vigente pertenece a Auth. Una sesión previa puede tener otro permiso.
export async function sesionColaborador(supabase) {
  const denegada = { data: { session: null }, error: true }
  try {
    const local = await supabase.auth.getSession()
    if (local.error) return denegada
    if (!local.data?.session) return local
    const id = local.data.session.user?.id
    if (!id) return denegada
    const leer = user => {
      const m = user?.app_metadata || {}
      return JSON.stringify([m.rol, m.tipo_acceso, m.proyecto_slug])
    }
    const previa = leer(local.data.session.user)
    const consulta = await supabase.auth.getUser()
    const usuario = consulta.data?.user
    if (consulta.error || usuario?.id !== id) return denegada
    const m = usuario.app_metadata || {}
    const vigente = leer(usuario)
    const incompleta = m.rol === 'colaborador' && !m.tipo_acceso
    if (!incompleta && previa === vigente) return local
    const nueva = await supabase.auth.refreshSession()
    const actual = nueva.data?.session?.user
    if (nueva.error || actual?.id !== id || (!incompleta && leer(actual) !== vigente)) return denegada
    return nueva
  } catch {
    return denegada
  }
}
