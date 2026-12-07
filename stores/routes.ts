import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { useAgendaStore } from '~/stores/agenda'
import {
  normalizeAdvisorWeek,
  normalizeAssignment,
  normalizeCheckIn,
  normalizeComplex,
  normalizeRouteDetail,
  normalizeRouteSummary,
} from '~/lib/routeMappers'
import type {
  CheckInDetail,
  CreateAssignmentPayload,
  CreateRoutePayload,
  ResidentialComplex,
  RouteAssignment,
  RouteDetail,
  RouteSummary,
  ScheduleDay,
  UpdateRoutePayload,
} from '~/types/route'

function errorMessage(err: any, fallback: string): string {
  return err?.data?.detail || err?.data?.message || err?.message || fallback
}

export const useRoutesStore = defineStore('routes', () => {
  // ─── State ────────────────────────────────────────────────────────────────
  const routes = ref<RouteSummary[]>([])
  const routesLoading = ref(false)
  const routesError = ref<string | null>(null)

  const details = ref<Record<number, RouteDetail>>({})
  const detailLoading = ref(false)
  const detailError = ref<string | null>(null)
  const selectedRouteId = ref<number | null>(null)

  const complexes = ref<ResidentialComplex[]>([])
  const complexesLoading = ref(false)
  const complexesError = ref<string | null>(null)

  const assignments = ref<RouteAssignment[]>([])
  const assignmentsLoading = ref(false)
  const assignmentsError = ref<string | null>(null)

  /** Agenda de la semana cargada por asesor (con check-ins), clave = advisorId. */
  const weeks = ref<Record<string, ScheduleDay[]>>({})
  /** Lunes (YYYY-MM-DD) de la semana cargada en weeks; null = semana actual. */
  const weekStart = ref<string | null>(null)
  const weekLoading = ref(false)
  const weekError = ref<string | null>(null)
  /** Descarta respuestas de una semana que ya no es la pedida (clics rapidos). */
  let weekRequestId = 0
  /** Asesores cuya agenda fallo en la ultima carga. */
  const failedAdvisorIds = ref<string[]>([])
  const weekLoadedAt = ref<Date | null>(null)

  // ─── Computed ─────────────────────────────────────────────────────────────
  const selectedRoute = computed<RouteDetail | null>(() => {
    if (selectedRouteId.value === null) return null
    return details.value[selectedRouteId.value] ?? null
  })

  const assignmentsBySelectedRoute = computed(() => {
    if (selectedRouteId.value === null) return []
    return assignments.value
      .filter(a => a.routeId === selectedRouteId.value)
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.priority - b.priority)
  })

  /** Asignaciones de un asesor en un dia, para calcular la priority siguiente. */
  function assignmentsFor(advisorId: string, dayOfWeek: number) {
    return assignments.value
      .filter(a => a.advisorId === advisorId && a.dayOfWeek === dayOfWeek)
      .sort((a, b) => a.priority - b.priority)
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────
  function requestContext() {
    const config = useRuntimeConfig()
    const authStore = useAuthStore()
    if (!authStore.isAuthenticated) return null
    return { base: config.public.apiBaseUrl }
  }

  // ─── Actions ──────────────────────────────────────────────────────────────
  async function fetchRoutes() {
    const ctx = requestContext()
    if (!ctx) {
      routesError.value = 'No hay sesion activa'
      return
    }

    routesLoading.value = true
    routesError.value = null
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/scheduling/routes`)
      routes.value = data.map(normalizeRouteSummary)

      // Si la ruta seleccionada desaparecio (borrada en otra sesion), soltarla
      if (selectedRouteId.value !== null && !routes.value.some(r => r.id === selectedRouteId.value)) {
        selectedRouteId.value = null
      }
    } catch (err: any) {
      console.error('Error cargando rutas:', err)
      routesError.value = errorMessage(err, 'Error al cargar las rutas')
    } finally {
      routesLoading.value = false
    }
  }

  async function fetchRoute(routeId: number) {
    const ctx = requestContext()
    if (!ctx) {
      detailError.value = 'No hay sesion activa'
      return
    }

    detailLoading.value = true
    detailError.value = null
    try {
      const data = await apiFetch<any>(`${ctx.base}/staff/scheduling/routes/${routeId}`)
      details.value = { ...details.value, [routeId]: normalizeRouteDetail(data) }
    } catch (err: any) {
      console.error('Error cargando la ruta:', err)
      detailError.value = errorMessage(err, 'Error al cargar el detalle de la ruta')
    } finally {
      detailLoading.value = false
    }
  }

  async function selectRoute(routeId: number | null) {
    selectedRouteId.value = routeId
    if (routeId === null) return
    // Siempre refresca: la composicion se edita desde esta misma vista
    await fetchRoute(routeId)
  }

  async function fetchComplexes() {
    if (complexes.value.length) return
    const ctx = requestContext()
    if (!ctx) {
      complexesError.value = 'No hay sesion activa'
      return
    }

    complexesLoading.value = true
    complexesError.value = null
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/inventory/residential-complexes`)
      complexes.value = data
        .filter(c => c.is_active !== false)
        .map(normalizeComplex)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    } catch (err: any) {
      console.error('Error cargando conjuntos:', err)
      complexesError.value = errorMessage(err, 'Error al cargar los conjuntos residenciales')
    } finally {
      complexesLoading.value = false
    }
  }

  /**
   * Agenda de una semana para todos los asesores (null = la actual), para el
   * tablero. No hay agenda de todos en una sola llamada, asi que se consulta
   * la de cada asesor. allSettled: uno que falle no deja la vista sin los demas.
   *
   * Respeta la vigencia (start_date / end_date): una asignacion creada hoy
   * para un dia que ya paso no sale en esta semana. La gestion usa
   * fetchAssignments, que no depende de la vigencia.
   */
  async function fetchWeek(start: string | null = null) {
    const ctx = requestContext()
    if (!ctx) {
      weekError.value = 'No hay sesion activa'
      return
    }

    const agendaStore = useAgendaStore()
    if (!agendaStore.advisors.length) await agendaStore.fetchAdvisors()

    const requestId = ++weekRequestId
    weekStart.value = start
    weekLoading.value = true
    weekError.value = null
    try {
      const advisors = [...agendaStore.advisors]
      const query = start ? { week_start: start } : undefined
      const results = await Promise.allSettled(
        advisors.map(async advisor => {
          const data = await apiFetch<any>(
            `${ctx.base}/staff/scheduling/advisors/${advisor.id}/routes`,
            { query }
          )
          return { advisorId: advisor.id, days: normalizeAdvisorWeek(data) }
        })
      )
      // Clics rapidos entre semanas: solo cuenta la ultima pedida
      if (requestId !== weekRequestId) return

      const nextWeeks: Record<string, ScheduleDay[]> = {}
      const failed: string[] = []
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') nextWeeks[result.value.advisorId] = result.value.days
        else failed.push(advisors[index].id)
      })

      weeks.value = nextWeeks
      failedAdvisorIds.value = failed
      weekLoadedAt.value = new Date()
      weekError.value = failed.length
        ? `No se pudieron cargar las rutas de ${failed.length} asesor(es)`
        : null
    } catch (err: any) {
      if (requestId !== weekRequestId) return
      console.error('Error cargando la semana:', err)
      weekError.value = errorMessage(err, 'Error al cargar las rutas de la semana')
    } finally {
      if (requestId === weekRequestId) weekLoading.value = false
    }
  }

  /**
   * Asignaciones activas de todos los asesores, sin importar la vigencia: es
   * el mismo conjunto contra el que la API responde 409 por duplicado.
   */
  async function fetchAssignments() {
    const ctx = requestContext()
    if (!ctx) {
      assignmentsError.value = 'No hay sesion activa'
      return
    }

    assignmentsLoading.value = true
    assignmentsError.value = null
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/scheduling/route-assignments`)
      assignments.value = data.map(normalizeAssignment)
    } catch (err: any) {
      console.error('Error cargando asignaciones:', err)
      assignmentsError.value = errorMessage(err, 'Error al cargar las asignaciones')
    } finally {
      assignmentsLoading.value = false
    }
  }

  /** Check-ins ya consultados; la foto es una URL firmada que caduca. */
  const checkIns = ref<Record<number, CheckInDetail>>({})

  /** Margen para no mostrar una foto cuya URL esta a punto de caducar. */
  const PHOTO_URL_MARGIN_MS = 60_000

  async function fetchCheckIn(checkInId: number): Promise<CheckInDetail> {
    const cached = checkIns.value[checkInId]
    if (cached) {
      const expires = cached.photoUrlExpiresAt ? Date.parse(cached.photoUrlExpiresAt) : Infinity
      if (expires - Date.now() > PHOTO_URL_MARGIN_MS) return cached
    }

    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any>(`${ctx.base}/staff/scheduling/check-ins/${checkInId}`)
      const detail = normalizeCheckIn(data)
      checkIns.value = { ...checkIns.value, [checkInId]: detail }
      return detail
    } catch (err: any) {
      console.error('Error cargando el check-in:', err)
      throw new Error(errorMessage(err, 'No se pudo cargar el detalle de la visita'))
    }
  }

  async function createRoute(payload: CreateRoutePayload): Promise<RouteDetail> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    const data = await apiFetch<any>(`${ctx.base}/staff/scheduling/routes`, {
      method: 'POST',
      body: {
        name: payload.name,
        notes: payload.notes,
        complex_ids: payload.complexIds,
      },
    })

    const detail = normalizeRouteDetail(data)
    details.value = { ...details.value, [detail.id]: detail }
    await fetchRoutes()
    return detail
  }

  async function updateRoute(routeId: number, payload: UpdateRoutePayload): Promise<RouteDetail> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    // exclude_unset en el backend: solo enviar lo que realmente cambia
    const body: Record<string, unknown> = {}
    if (payload.name !== undefined) body.name = payload.name
    if (payload.notes !== undefined) body.notes = payload.notes
    if (payload.complexIds !== undefined) body.complex_ids = payload.complexIds

    const data = await apiFetch<any>(`${ctx.base}/staff/scheduling/routes/${routeId}`, {
      method: 'PATCH',
      body,
    })

    const detail = normalizeRouteDetail(data)
    details.value = { ...details.value, [detail.id]: detail }
    await fetchRoutes()
    return detail
  }

  async function deleteRoute(routeId: number) {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    await apiFetch(`${ctx.base}/staff/scheduling/routes/${routeId}`, {
      method: 'DELETE',
    })

    // El backend desactiva en cascada las asignaciones de la ruta
    assignments.value = assignments.value.filter(a => a.routeId !== routeId)
    const nextDetails = { ...details.value }
    delete nextDetails[routeId]
    details.value = nextDetails
    if (selectedRouteId.value === routeId) selectedRouteId.value = null
    await fetchRoutes()
  }

  async function createAssignment(payload: CreateAssignmentPayload) {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    const data = await apiFetch<any>(`${ctx.base}/staff/scheduling/route-assignments`, {
      method: 'POST',
      body: {
        route_id: payload.routeId,
        advisor_id: Number(payload.advisorId),
        day_of_week: payload.dayOfWeek,
        priority: payload.priority,
      },
    })

    assignments.value = [...assignments.value, normalizeAssignment(data)]
    await fetchRoutes()
  }

  async function deleteAssignment(assignmentId: number) {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    await apiFetch(`${ctx.base}/staff/scheduling/route-assignments/${assignmentId}`, {
      method: 'DELETE',
    })

    assignments.value = assignments.value.filter(a => a.id !== assignmentId)
    await fetchRoutes()
  }

  return {
    // State
    routes,
    routesLoading,
    routesError,
    details,
    detailLoading,
    detailError,
    selectedRouteId,
    complexes,
    complexesLoading,
    complexesError,
    assignments,
    assignmentsLoading,
    assignmentsError,
    weeks,
    weekStart,
    weekLoading,
    weekError,
    failedAdvisorIds,
    weekLoadedAt,
    // Computed
    selectedRoute,
    assignmentsBySelectedRoute,
    assignmentsFor,
    // Actions
    fetchRoutes,
    fetchRoute,
    selectRoute,
    fetchComplexes,
    fetchAssignments,
    fetchWeek,
    fetchCheckIn,
    createRoute,
    updateRoute,
    deleteRoute,
    createAssignment,
    deleteAssignment,
  }
})
