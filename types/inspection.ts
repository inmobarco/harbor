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

/** Motivo de POST /staff/inspections/{id}/delete: queda en el historial. */
export const DELETE_REASON_MIN = 5
export const DELETE_REASON_MAX = 500

/**
 * Sin entregar lo eliminan admin y manager; entregado, solo admin. La API lo
 * vuelve a validar (403).
 */
export function canDeleteInspection(status: string, role: string | null | undefined): boolean {
  if (!role || !INSPECTION_ROLES.includes(role)) return false
  return status === 'submitted' ? role === 'admin' : true
}

/** Respuesta de POST /staff/inspections/{id}/delete. */
export interface InspectionDeleteResult {
  reportId: string
  deletedAt: string | null
  /** Archivos borrados en R2. */
  r2Objects: number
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

/** Estado del PDF. null = sin entregar o inventario anterior a la firma. */
export const INSPECTION_PDF_STATUSES = [
  { value: 'pending', label: 'En cola' },
  { value: 'generating', label: 'Generando' },
  { value: 'ready', label: 'Listo' },
  { value: 'failed', label: 'Falló' },
] as const

export type InspectionPdfStatus = typeof INSPECTION_PDF_STATUSES[number]['value']

export function pdfStatusLabel(value: string | null): string {
  if (!value) return 'Sin PDF'
  return INSPECTION_PDF_STATUSES.find(s => s.value === value)?.label ?? value
}

/** pending o generating: el servidor lo esta haciendo, vale la pena volver a preguntar. */
export function isPdfInProgress(value: string | null): boolean {
  return value === 'pending' || value === 'generating'
}

/** Filtros rapidos del listado. "En proceso" agrupa pending y generating. */
export const PDF_FILTER_CHIPS: { key: string; label: string; statuses: InspectionPdfStatus[] }[] = [
  { key: 'failed', label: 'Fallido', statuses: ['failed'] },
  { key: 'queue', label: 'En proceso', statuses: ['pending', 'generating'] },
  { key: 'ready', label: 'Listo', statuses: ['ready'] },
]

const UNSIGNED_REASONS: Record<string, { short: string; long: string }> = {
  absent: { short: 'No estuvo', long: 'Quien debía firmar no estuvo presente' },
  refused: { short: 'No quiso firmar', long: 'Quien debía firmar no quiso hacerlo' },
}

export function unsignedReasonLabel(value: string | null, long = false): string {
  if (!value) return 'Sin firma'
  const r = UNSIGNED_REASONS[value]
  return r ? (long ? r.long : r.short) : value
}

const DOCUMENT_TYPES: Record<string, string> = {
  CC: 'Cédula de ciudadanía',
  CE: 'Cédula de extranjería',
  PA: 'Pasaporte',
  PPT: 'Permiso por Protección Temporal',
}

export function documentTypeLabel(value: string | null): string {
  if (!value) return 'Documento'
  return DOCUMENT_TYPES[value] ?? value
}

export function signerCapacityLabel(s: { capacity: string | null; companyName: string | null; companyNit: string | null }): string {
  switch (s.capacity) {
    case 'tenant': return 'Arrendatario'
    case 'authorized': return 'Persona autorizada por el arrendatario'
    case 'legal_representative': {
      const company = s.companyName ? ` de ${s.companyName}` : ''
      const nit = s.companyNit ? ` (NIT ${s.companyNit})` : ''
      return `Representante legal${company}${nit}`
    }
    default: return s.capacity ?? '—'
  }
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
  /** Hay firmante. Si no, unsignedReason dice por que (null en inventarios anteriores a la firma). */
  signed: boolean
  unsignedReason: string | null
  /** null mientras esta en receiving o si es anterior a la firma. */
  pdfStatus: string | null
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
  /** Vacio = todos. */
  pdfStatus: InspectionPdfStatus[]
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

/** Datos de la firma y la foto del firmante. Las imagenes no se pueden ver: solo estan en el PDF. */
export interface InspectionSignerFile {
  id: string
  kind: string
  uploadStatus: string | null
  /** Borrada de R2 al guardar el PDF. */
  purgedAt: string | null
}

export interface InspectionSigner {
  fullName: string
  documentType: string | null
  documentNumber: string | null
  phone: string | null
  capacity: string | null
  companyName: string | null
  companyNit: string | null
  /** UTC. Sumar tzOffsetMinutes para la hora del telefono. */
  signedAt: string | null
  tzOffsetMinutes: number | null
  latitude: number | null
  longitude: number | null
  accuracyM: number | null
  consentVersion: number | null
  files: InspectionSignerFile[]
}

/** Estado del PDF en el detalle. */
export interface InspectionPdfInfo {
  status: string | null
  attempts: number
  error: string | null
  generatedAt: string | null
  sizeBytes: number | null
}

/**
 * GET /staff/inspections/{id}/pdf. Si no esta listo, las URL vienen en null.
 * Las URL vencen en expiresAt (15 min): se piden al hacer clic, no se guardan.
 */
export interface InspectionPdfLink {
  status: string | null
  url: string | null
  downloadUrl: string | null
  expiresAt: string | null
  filename: string | null
  sizeBytes: number | null
  generatedAt: string | null
  attempts: number
  /** pending con attempts > 0: hora del siguiente intento. */
  nextAttemptAt: string | null
  error: string | null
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
  /** null si no firmo nadie. */
  signer: InspectionSigner | null
  /** absent o refused cuando signer es null; null en inventarios anteriores a la firma. */
  unsignedReason: string | null
  unsignedNotes: string | null
  pdf: InspectionPdfInfo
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
