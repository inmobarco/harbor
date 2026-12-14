// Inventarios de inspeccion que los asesores levantan en la app y sincronizan
// con la API propia. Harbor solo los consulta: GET /staff/inspections y
// GET /staff/inspections/{id}. No hay endpoints para modificarlos.

/** /staff/inspections exige admin o manager. */
export const INSPECTION_ROLES = ['admin', 'manager']

export const INSPECTION_REPORT_TYPES = [
  { value: 'move_in', label: 'Entrega del inmueble' },
  { value: 'move_out', label: 'Recepción del inmueble' },
  { value: 'periodic', label: 'Revisión periódica' },
] as const

export function reportTypeLabel(value: string): string {
  return INSPECTION_REPORT_TYPES.find(t => t.value === value)?.label ?? value
}

/**
 * receiving: el asesor esta sincronizando (pueden faltar fotos).
 * submitted: entregado e inmutable.
 */
export const INSPECTION_STATUSES = [
  { value: 'receiving', label: 'Sincronizando' },
  { value: 'submitted', label: 'Entregado' },
] as const

export type InspectionStatus = typeof INSPECTION_STATUSES[number]['value']

export function inspectionStatusLabel(value: string): string {
  return INSPECTION_STATUSES.find(s => s.value === value)?.label ?? value
}

/** Estado de un elemento. Regular y Malo son novedades: exigen nota y foto. */
export const INSPECTION_CONDITIONS = [
  { value: 'good', label: 'Bueno' },
  { value: 'fair', label: 'Regular' },
  { value: 'poor', label: 'Malo' },
  { value: 'na', label: 'N.A.' },
] as const

export type InspectionCondition = typeof INSPECTION_CONDITIONS[number]['value']

export function conditionLabel(value: string | null): string {
  if (!value) return 'Sin revisar'
  return INSPECTION_CONDITIONS.find(c => c.value === value)?.label ?? value
}

export function isDefect(condition: string | null): boolean {
  return condition === 'fair' || condition === 'poor'
}

export interface InspectionAdvisor {
  id: number
  name: string | null
}

/** Fila de GET /staff/inspections. */
export interface InspectionSummary {
  id: string
  reportType: string
  status: string
  propertyLabel: string
  propertyReference: string | null
  unitLabel: string | null
  advisor: InspectionAdvisor | null
  totalMedia: number
  confirmedMedia: number
  /** 0 = anterior al checklist: sin elementos, llaves ni servicios. */
  checklistVersion: number
  /** Elementos en Regular o Malo. */
  defectsCount: number
  deviceCompletedAt: string | null
  /** null mientras esta en receiving. */
  submittedAt: string | null
  createdAt: string
}

export interface InspectionFilters {
  /** Vacio = todos. */
  status: InspectionStatus[]
  advisorId: number | null
  q: string
  /** YYYY-MM-DD, hora Colombia, sobre la fecha de recepcion. */
  from: string
  to: string
}

/**
 * Foto de una seccion. Solo las confirmed traen url y downloadUrl (firmadas,
 * vencen en expiresAt del detalle): no se guardan, se vuelve a pedir el detalle.
 */
export interface InspectionMedia {
  id: string
  kind: string
  mime: string | null
  width: number | null
  height: number | null
  sizeBytes: number | null
  position: number
  label: string | null
  caption: string | null
  /** UTC. Sumar tzOffsetMinutes para la hora del telefono. */
  capturedAt: string | null
  tzOffsetMinutes: number | null
  latitude: number | null
  longitude: number | null
  accuracyM: number | null
  /** Foto de ese elemento. */
  itemId: string | null
  /** Toma guiada (pano_door, pano_opposite). */
  shotSlot: string | null
  uploadStatus: string
  confirmedAt: string | null
  url: string | null
  downloadUrl: string | null
}

export interface InspectionItem {
  id: string
  itemSlug: string
  position: number
  condition: string | null
  notes: string | null
  mediaIds: string[]
}

export interface InspectionArea {
  id: string
  areaType: string
  areaTypeName: string | null
  instanceNumber: number
  displayName: string
  position: number
  isRequired: boolean
  notes: string | null
  items: InspectionItem[]
  media: InspectionMedia[]
}

export interface InspectionEvent {
  id: number
  eventType: string
  fromStatus: string | null
  toStatus: string | null
  note: string | null
  metadata: Record<string, unknown> | null
  actorUserId: number | null
  actorLabel: string | null
  actorName: string | null
  createdAt: string
}

/** Fotos de una seccion, en el orden de pantalla. */
export interface AreaPhotoGroups {
  /** Tomas guiadas (pano_door, pano_opposite). */
  panos: InspectionMedia[]
  /** Fotos de cada elemento, por item id. */
  byItem: Map<string, InspectionMedia[]>
  /** Sin elemento ni toma guiada. */
  general: InspectionMedia[]
}

/** Foto con su contexto, para el visor. */
export interface PhotoEntry {
  media: InspectionMedia
  areaName: string
  /** Nombre del elemento, de la toma guiada o "Foto general". */
  context: string
  item: InspectionItem | null
}

/** GET /staff/inspections/{id}. */
export interface InspectionDetail {
  id: string
  reportType: string
  status: string
  propertyIdWasi: string | null
  propertyReference: string | null
  propertyLabel: string
  unitLabel: string | null
  contractNumber: string | null
  generalNotes: string | null
  advisor: InspectionAdvisor | null
  deviceCreatedAt: string | null
  deviceCompletedAt: string | null
  /** Veces que el asesor reenvio el inventario antes de entregarlo. */
  revision: number
  checklistVersion: number
  /** null si no se diligencio (siempre null con checklistVersion 0). */
  keysCount: number | null
  remotesCount: number | null
  cardsCount: number | null
  accessNotes: string | null
  hasWater: boolean
  hasEnergy: boolean
  hasGas: boolean
  submittedAt: string | null
  retentionUntil: string | null
  createdAt: string
  updatedAt: string
  totalMedia: number
  confirmedMedia: number
  /** Vencimiento de las URL de las fotos (15 min). */
  expiresAt: string | null
  areas: InspectionArea[]
  events: InspectionEvent[]
}
