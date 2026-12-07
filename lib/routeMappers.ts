import type {
  CheckInDetail,
  ResidentialComplex,
  RouteAssignment,
  ScheduleDay,
  ScheduledComplex,
  ScheduledRoute,
  RouteComplexRef,
  RouteDetail,
  RouteSummary,
} from '~/types/route'

/**
 * Mapeo de las respuestas de /staff/scheduling/* y /inventory a los tipos de
 * la app. Aisladas del store para poder ejercitarlas sin Nuxt ni Pinia.
 */

/** Fila de _fetch_route_complexes: ya viene ordenada por visit_order. */
export function normalizeComplexRef(raw: any): RouteComplexRef {
  return {
    complexId: Number(raw.complex_id),
    name: raw.name,
    visitOrder: raw.visit_order != null ? Number(raw.visit_order) : null,
    address: raw.address ?? null,
    isActive: raw.is_active !== false,
  }
}

export function normalizeRouteSummary(raw: any): RouteSummary {
  return {
    id: Number(raw.id),
    name: raw.name,
    notes: raw.notes ?? null,
    isActive: raw.is_active !== false,
    complexCount: Number(raw.complex_count ?? 0),
    assignmentCount: Number(raw.assignment_count ?? 0),
  }
}

export function normalizeRouteDetail(raw: any): RouteDetail {
  // El backend ya aplica ORDER BY visit_order NULLS LAST, rc.id
  const complexes: RouteComplexRef[] = (raw.complexes ?? []).map(normalizeComplexRef)

  return {
    ...normalizeRouteSummary(raw),
    // staff_get_route no devuelve complex_count. Se recalcula con la misma
    // semantica del listado: solo conjuntos activos.
    complexCount: complexes.filter(c => c.isActive).length,
    complexes,
  }
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function normalizeScheduledComplex(raw: any): ScheduledComplex {
  return {
    complexId: Number(raw.complex_id),
    name: raw.name ?? `Conjunto ${raw.complex_id}`,
    address: raw.address ?? null,
    latitude: toNumberOrNull(raw.latitude),
    longitude: toNumberOrNull(raw.longitude),
    visitOrder: toNumberOrNull(raw.visit_order),
    checkInId: toNumberOrNull(raw.check_in_id),
    visitedAt: raw.visited_at ?? null,
    inRoute: raw.in_route !== false,
  }
}

function normalizeScheduledRoute(raw: any): ScheduledRoute {
  return {
    assignmentId: Number(raw.assignment_id),
    routeId: Number(raw.route_id),
    routeName: raw.route_name,
    notes: raw.notes ?? null,
    priority: Number(raw.priority ?? 0),
    assignmentActive: raw.assignment_active !== false,
    complexes: (raw.complexes ?? []).map(normalizeScheduledComplex),
  }
}

/**
 * Agenda de la semana actual de un asesor: [{ day_of_week, date, routes }].
 * El backend ya ordena dias, rutas (priority) y conjuntos (visit_order).
 */
export function normalizeAdvisorWeek(payload: any): ScheduleDay[] {
  const days = Array.isArray(payload) ? payload : []
  return days.map(day => ({
    dayOfWeek: Number(day.day_of_week),
    date: String(day.date ?? ''),
    routes: (day?.routes ?? []).map(normalizeScheduledRoute),
  }))
}

/**
 * Fila de GET /staff/scheduling/route-assignments (solo activas, sin importar
 * la vigencia) o de la respuesta del POST.
 */
export function normalizeAssignment(raw: any): RouteAssignment {
  return {
    id: Number(raw.id),
    routeId: Number(raw.route_id),
    routeName: raw.route_name,
    advisorId: String(raw.advisor_id),
    advisorName: raw.advisor_name?.trim() || null,
    dayOfWeek: Number(raw.day_of_week),
    priority: Number(raw.priority ?? 0),
    startDate: raw.start_date ?? null,
  }
}

export function normalizeCheckIn(raw: any): CheckInDetail {
  const distance = toNumberOrNull(raw.distance_m)
  return {
    id: Number(raw.id),
    assignmentId: Number(raw.assignment_id),
    complexId: Number(raw.complex_id),
    complexName: raw.complex_name ?? null,
    advisorId: String(raw.advisor_id),
    visitDate: String(raw.visit_date ?? ''),
    visitedAt: raw.visited_at,
    latitude: Number(raw.latitude),
    longitude: Number(raw.longitude),
    accuracyM: toNumberOrNull(raw.accuracy_m),
    // 0 = el conjunto no tenia coordenadas, la distancia no es valida
    distanceM: distance ? distance : null,
    complexLatitude: toNumberOrNull(raw.complex_latitude),
    complexLongitude: toNumberOrNull(raw.complex_longitude),
    notes: raw.notes || null,
    photoUrl: raw.photo_url ?? null,
    photoContentType: raw.photo_content_type ?? null,
    photoUrlExpiresAt: raw.photo_url_expires_at ?? null,
  }
}

/** Fila de GET /inventory/residential-complexes (SELECT *). */
export function normalizeComplex(raw: any): ResidentialComplex {
  return {
    id: Number(raw.id),
    name: raw.name ?? `Conjunto ${raw.id}`,
    address: raw.address ?? null,
  }
}
