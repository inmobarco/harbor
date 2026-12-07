/** Solo admin y manager gestionan el rutero (endpoints /staff/scheduling/*). */
export const ROUTE_MANAGE_ROLES = ['admin', 'manager']

/**
 * La API acepta day_of_week de 1 a 6. Domingo (7) queda fuera:
 * GET /scheduling/routes?today=true devuelve lista vacia ese dia.
 */
export const DAYS_OF_WEEK = [
  { value: 1, label: 'Lunes', short: 'Lun' },
  { value: 2, label: 'Martes', short: 'Mar' },
  { value: 3, label: 'Miercoles', short: 'Mie' },
  { value: 4, label: 'Jueves', short: 'Jue' },
  { value: 5, label: 'Viernes', short: 'Vie' },
  { value: 6, label: 'Sabado', short: 'Sab' },
] as const

export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6

export function dayLabel(day: number): string {
  return DAYS_OF_WEEK.find(d => d.value === day)?.label ?? `Dia ${day}`
}

export function dayShortLabel(day: number): string {
  return DAYS_OF_WEEK.find(d => d.value === day)?.short ?? `D${day}`
}

/** Conjunto residencial de inventory.residential_complexes. */
export interface ResidentialComplex {
  id: number
  name: string
  address: string | null
}

/**
 * Conjunto dentro de una ruta, en orden de visita.
 * isActive: el detalle de staff incluye conjuntos inactivos a proposito, para
 * que se vea que se cayeron de la ruta. El asesor ya no los recibe.
 */
export interface RouteComplexRef {
  complexId: number
  name: string
  visitOrder: number | null
  address: string | null
  isActive: boolean
}

export interface RouteSummary {
  id: number
  name: string
  notes: string | null
  isActive: boolean
  complexCount: number
  assignmentCount: number
}

export interface RouteDetail extends RouteSummary {
  /** Incluye los inactivos; complexCount (heredado) cuenta solo los activos. */
  complexes: RouteComplexRef[]
}

export interface RouteAssignment {
  /** id de scheduling.route_assignment, el que recibe el DELETE. */
  id: number
  routeId: number
  routeName: string
  advisorId: string
  /** Nombre que manda la API; respaldo si el asesor no esta en la lista cargada. */
  advisorName: string | null
  dayOfWeek: number
  priority: number
  /** YYYY-MM-DD desde el que cuenta en el historial semanal. */
  startDate: string | null
}

export interface CreateRoutePayload {
  name: string
  notes: string | null
  complexIds: number[]
}

export interface UpdateRoutePayload {
  name?: string
  notes?: string | null
  complexIds?: number[]
}

export interface CreateAssignmentPayload {
  routeId: number
  advisorId: string
  dayOfWeek: number
  priority: number
}

/* ─── Agenda semanal (GET /staff/scheduling/advisors/{id}/routes) ──────────── */

/** Estado de la visita a un conjunto en su dia asignado. */
export type VisitStatus = 'visited' | 'pending' | 'missed'

/** Conjunto de una ruta asignada, con su check-in de la semana actual. */
export interface ScheduledComplex {
  complexId: number
  name: string
  address: string | null
  latitude: number | null
  longitude: number | null
  visitOrder: number | null
  checkInId: number | null
  /** ISO 8601 en UTC; se muestra en hora Colombia. */
  visitedAt: string | null
  /**
   * false: el conjunto ya no esta en la ruta (o esta inactivo) y solo aparece
   * porque tuvo visita esa semana. Llega con visitOrder null.
   */
  inRoute: boolean
}

export interface ScheduledRoute {
  assignmentId: number
  routeId: number
  routeName: string
  notes: string | null
  priority: number
  /**
   * false: la asignacion ya termino o la ruta se elimino. Aparece porque
   * estuvo vigente ese dia o porque tuvo visitas esa semana.
   */
  assignmentActive: boolean
  complexes: ScheduledComplex[]
}

export interface ScheduleDay {
  dayOfWeek: number
  /** YYYY-MM-DD del dia dentro de la semana actual. */
  date: string
  routes: ScheduledRoute[]
}

export interface AdvisorWeek {
  advisorId: string
  days: ScheduleDay[]
}

/** Detalle de un check-in (GET /staff/scheduling/check-ins/{id}). */
export interface CheckInDetail {
  id: number
  assignmentId: number
  complexId: number
  complexName: string | null
  advisorId: string
  visitDate: string
  /** ISO 8601 en UTC. */
  visitedAt: string
  /** Desde donde se marco el check-in (telefono del asesor). */
  latitude: number
  longitude: number
  accuracyM: number | null
  /** Telefono ↔ conjunto en metros. null cuando el conjunto no tenia coordenadas (la API manda 0). */
  distanceM: number | null
  complexLatitude: number | null
  complexLongitude: number | null
  notes: string | null
  /** URL firmada de R2, caduca en photoUrlExpiresAt. */
  photoUrl: string | null
  photoContentType: string | null
  photoUrlExpiresAt: string | null
}
