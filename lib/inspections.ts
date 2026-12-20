import { itemName, shotSlotLabel, shotSlotOrder } from '~/lib/inspectionChecklist'
import { inspectionStatusLabel } from '~/types/inspection'
import type {
  AreaPhotoGroups,
  InspectionAdvisor,
  InspectionArea,
  InspectionDetail,
  InspectionEvent,
  InspectionFilters,
  InspectionItem,
  InspectionMedia,
  InspectionPdfInfo,
  InspectionPdfLink,
  InspectionSigner,
  InspectionSummary,
  PhotoEntry,
} from '~/types/inspection'

// ─── Normalizacion (snake_case de la API → camelCase) ─────────────────────────

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function normalizeAdvisor(raw: any): InspectionAdvisor | null {
  if (!raw || typeof raw.id !== 'number') return null
  return { id: raw.id, name: str(raw.name) }
}

export function normalizeInspectionSummary(raw: any): InspectionSummary {
  return {
    id: String(raw.id),
    reportType: raw.report_type,
    status: raw.status,
    propertyLabel: raw.property_label ?? '',
    propertyReference: str(raw.property_reference),
    unitLabel: str(raw.unit_label),
    advisor: normalizeAdvisor(raw.advisor),
    totalMedia: num(raw.total_media) ?? 0,
    confirmedMedia: num(raw.confirmed_media) ?? 0,
    checklistVersion: num(raw.checklist_version) ?? 0,
    defectsCount: num(raw.defects_count) ?? 0,
    signed: raw.signed === true,
    unsignedReason: str(raw.unsigned_reason),
    pdfStatus: str(raw.pdf_status),
    deviceCompletedAt: str(raw.device_completed_at),
    submittedAt: str(raw.submitted_at),
    createdAt: raw.created_at,
  }
}

function normalizeMedia(raw: any): InspectionMedia {
  return {
    id: String(raw.id),
    kind: raw.kind ?? 'photo',
    mime: str(raw.mime),
    width: num(raw.width),
    height: num(raw.height),
    sizeBytes: num(raw.size_bytes),
    position: num(raw.position) ?? 0,
    label: str(raw.label),
    caption: str(raw.caption),
    capturedAt: str(raw.captured_at),
    tzOffsetMinutes: num(raw.tz_offset_minutes),
    latitude: num(raw.latitude),
    longitude: num(raw.longitude),
    accuracyM: num(raw.accuracy_m),
    itemId: str(raw.item_id),
    shotSlot: str(raw.shot_slot),
    uploadStatus: raw.upload_status ?? 'pending',
    confirmedAt: str(raw.confirmed_at),
    url: str(raw.url),
    downloadUrl: str(raw.download_url),
  }
}

function normalizeItem(raw: any): InspectionItem {
  return {
    id: String(raw.id),
    itemSlug: raw.item_slug,
    position: num(raw.position) ?? 0,
    condition: str(raw.condition),
    notes: str(raw.notes),
    mediaIds: Array.isArray(raw.media_ids) ? raw.media_ids.map(String) : [],
  }
}

function normalizeArea(raw: any): InspectionArea {
  return {
    id: String(raw.id),
    areaType: raw.area_type,
    areaTypeName: str(raw.area_type_name),
    instanceNumber: num(raw.instance_number) ?? 1,
    displayName: raw.display_name || raw.area_type_name || raw.area_type,
    position: num(raw.position) ?? 0,
    isRequired: raw.is_required === true,
    notes: str(raw.notes),
    items: (raw.items ?? []).map(normalizeItem).sort((a: InspectionItem, b: InspectionItem) => a.position - b.position),
    media: (raw.media ?? []).map(normalizeMedia).sort((a: InspectionMedia, b: InspectionMedia) => a.position - b.position),
  }
}

function normalizeEvent(raw: any): InspectionEvent {
  return {
    id: raw.id,
    eventType: raw.event_type,
    fromStatus: str(raw.from_status),
    toStatus: str(raw.to_status),
    note: str(raw.note),
    metadata: raw.metadata && typeof raw.metadata === 'object' ? raw.metadata : null,
    actorUserId: num(raw.actor_user_id),
    actorLabel: str(raw.actor_label),
    actorName: str(raw.actor_name),
    createdAt: raw.created_at,
  }
}

function normalizeSigner(raw: any): InspectionSigner | null {
  if (!raw || !raw.full_name) return null
  return {
    fullName: raw.full_name,
    documentType: str(raw.document_type),
    documentNumber: str(raw.document_number),
    phone: str(raw.phone),
    capacity: str(raw.capacity),
    companyName: str(raw.company_name),
    companyNit: str(raw.company_nit),
    signedAt: str(raw.signed_at),
    tzOffsetMinutes: num(raw.tz_offset_minutes),
    latitude: num(raw.latitude),
    longitude: num(raw.longitude),
    accuracyM: num(raw.accuracy_m),
    consentVersion: num(raw.consent_version),
    files: (raw.files ?? []).map((f: any) => ({
      id: String(f.id),
      kind: f.kind,
      uploadStatus: str(f.upload_status),
      purgedAt: str(f.purged_at),
    })),
  }
}

function normalizePdfInfo(raw: any): InspectionPdfInfo {
  return {
    status: str(raw?.status),
    attempts: num(raw?.attempts) ?? 0,
    error: str(raw?.error),
    generatedAt: str(raw?.generated_at),
    sizeBytes: num(raw?.size_bytes),
  }
}

export function normalizeInspectionPdfLink(raw: any): InspectionPdfLink {
  return {
    status: str(raw.pdf_status),
    url: str(raw.url),
    downloadUrl: str(raw.download_url),
    expiresAt: str(raw.expires_at),
    filename: str(raw.filename),
    sizeBytes: num(raw.size_bytes),
    generatedAt: str(raw.generated_at),
    attempts: num(raw.attempts) ?? 0,
    nextAttemptAt: str(raw.next_attempt_at),
    error: str(raw.error),
  }
}

/** El estado del PDF que trae /pdf, en la forma del detalle. */
export function pdfInfoFromLink(link: InspectionPdfLink): InspectionPdfInfo {
  return {
    status: link.status,
    attempts: link.attempts,
    error: link.error,
    generatedAt: link.generatedAt,
    sizeBytes: link.sizeBytes,
  }
}

export function normalizeInspectionDetail(raw: any): InspectionDetail {
  return {
    id: String(raw.id),
    reportType: raw.report_type,
    status: raw.status,
    propertyIdWasi: raw.property_id_wasi != null ? String(raw.property_id_wasi) : null,
    propertyReference: str(raw.property_reference),
    propertyLabel: raw.property_label ?? '',
    unitLabel: str(raw.unit_label),
    contractNumber: str(raw.contract_number),
    generalNotes: str(raw.general_notes),
    advisor: normalizeAdvisor(raw.advisor),
    deviceCreatedAt: str(raw.device_created_at),
    deviceCompletedAt: str(raw.device_completed_at),
    revision: num(raw.revision) ?? 0,
    checklistVersion: num(raw.checklist_version) ?? 0,
    keysCount: num(raw.keys_count),
    remotesCount: num(raw.remotes_count),
    cardsCount: num(raw.cards_count),
    accessNotes: str(raw.access_notes),
    hasWater: raw.has_water === true,
    hasEnergy: raw.has_energy === true,
    hasGas: raw.has_gas === true,
    signer: normalizeSigner(raw.signer),
    unsignedReason: str(raw.unsigned_reason),
    unsignedNotes: typeof raw.unsigned_notes === 'string' ? raw.unsigned_notes.trim() || null : null,
    pdf: normalizePdfInfo(raw.pdf),
    submittedAt: str(raw.submitted_at),
    retentionUntil: str(raw.retention_until),
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
    totalMedia: num(raw.total_media) ?? 0,
    confirmedMedia: num(raw.confirmed_media) ?? 0,
    expiresAt: str(raw.expires_at),
    // La API ya los ordena; se reordena por si acaso
    areas: (raw.areas ?? []).map(normalizeArea).sort((a: InspectionArea, b: InspectionArea) => a.position - b.position),
    events: (raw.events ?? []).map(normalizeEvent),
  }
}

/** Query de GET /staff/inspections. Solo se envia lo que tiene valor. */
export function buildInspectionQuery(f: InspectionFilters, limit: number, offset: number) {
  const query: Record<string, string | number> = { limit, offset }
  if (f.status.length) query.status = f.status.join(',')
  if (f.pdfStatus.length) query.pdf_status = f.pdfStatus.join(',')
  if (f.advisorId !== null) query.advisor_id = f.advisorId
  if (f.q.trim()) query.q = f.q.trim()
  if (f.from) query.from = f.from
  if (f.to) query.to = f.to
  return query
}

// ─── Fotos ────────────────────────────────────────────────────────────────────

/**
 * Reparte las fotos de una seccion. Cada foto va a lo sumo a una cosa:
 * item_id (foto del elemento), shot_slot (toma guiada) o ninguna (general).
 * media_ids del elemento cubre fotos que no traigan item_id.
 */
export function areaPhotoGroups(area: InspectionArea): AreaPhotoGroups {
  const itemIds = new Set(area.items.map(i => i.id))
  const mediaById = new Map(area.media.map(m => [m.id, m]))
  const used = new Set<string>()
  const byItem = new Map<string, InspectionMedia[]>()

  for (const item of area.items) {
    const own = area.media.filter(m => m.itemId === item.id)
    for (const id of item.mediaIds) {
      const m = mediaById.get(id)
      if (m && !own.includes(m)) own.push(m)
    }
    own.forEach(m => used.add(m.id))
    if (own.length) byItem.set(item.id, own)
  }

  const panos = area.media
    .filter(m => !used.has(m.id) && m.shotSlot)
    .sort((a, b) => shotSlotOrder(a.shotSlot!) - shotSlotOrder(b.shotSlot!) || a.position - b.position)
  panos.forEach(m => used.add(m.id))

  // Fotos con item_id de un elemento que no vino tambien caen en generales
  const general = area.media.filter(m => !used.has(m.id) && (!m.itemId || !itemIds.has(m.itemId)))
  return { panos, byItem, general }
}

/** Todas las fotos del inventario en orden de pantalla, para pasar de una a otra en el visor. */
export function photoEntries(areas: InspectionArea[]): PhotoEntry[] {
  const out: PhotoEntry[] = []
  for (const area of areas) {
    const groups = areaPhotoGroups(area)
    for (const m of groups.panos) {
      out.push({ media: m, areaName: area.displayName, context: shotSlotLabel(m.shotSlot!), item: null })
    }
    for (const item of area.items) {
      for (const m of groups.byItem.get(item.id) ?? []) {
        out.push({ media: m, areaName: area.displayName, context: itemName(area.areaType, item.itemSlug), item })
      }
    }
    for (const m of groups.general) {
      out.push({ media: m, areaName: area.displayName, context: 'Foto general', item: null })
    }
  }
  return out
}

export function isPhotoReady(m: InspectionMedia): boolean {
  return m.uploadStatus === 'confirmed' && !!m.url
}

// ─── Formato ──────────────────────────────────────────────────────────────────

// La oficina y la API trabajan en hora Colombia (los filtros from/to tambien)
const dateTimeFormat = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  timeZone: 'America/Bogota',
})

const dateFormat = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'America/Bogota',
})

export function formatDateTime(value: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? value : dateTimeFormat.format(d)
}

export function formatDay(value: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? value : dateFormat.format(d)
}

const phoneTimeFormat = new Intl.DateTimeFormat('es-CO', {
  day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  timeZone: 'UTC',
})

/**
 * Hora del telefono al tomar la foto: captured_at viene en UTC y se le suma
 * tz_offset_minutes. Se formatea en UTC para no aplicar la zona del navegador.
 */
export function formatPhoneTime(capturedAt: string | null, offsetMinutes: number | null): string {
  if (!capturedAt) return '—'
  const t = Date.parse(capturedAt)
  if (Number.isNaN(t)) return capturedAt
  if (offsetMinutes === null) return dateTimeFormat.format(new Date(t))
  const text = phoneTimeFormat.format(new Date(t + offsetMinutes * 60_000))
  const sign = offsetMinutes < 0 ? '-' : '+'
  const abs = Math.abs(offsetMinutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${text} (UTC${sign}${h}${m ? `:${String(m).padStart(2, '0')}` : ''})`
}

/** "hace 3 h", "hace 2 d". Para ver cuanto lleva una subida en curso. */
export function formatAgo(value: string | null, now: number): string {
  if (!value) return ''
  const minutes = Math.max(0, Math.round((now - Date.parse(value)) / 60_000))
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `hace ${hours} h`
  return `hace ${Math.round(hours / 24)} d`
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

/** "INM-1203 · Unidad 301", sin las partes que vengan vacias. */
export function referenceLine(r: { propertyReference: string | null; unitLabel: string | null }): string {
  return [r.propertyReference, r.unitLabel ? `Unidad ${r.unitLabel}` : null].filter(Boolean).join(' · ')
}

/** Fotos que siguen sin subir. */
export function pendingMedia(r: { totalMedia: number; confirmedMedia: number }): number {
  return Math.max(0, r.totalMedia - r.confirmedMedia)
}

/** Fecha de hoy en Colombia como YYYY-MM-DD, para los filtros de fecha. */
export function todayInBogota(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
}

// ─── Historial ────────────────────────────────────────────────────────────────

const EVENT_LABELS: Record<string, string> = {
  received: 'Recibido',
  updated: 'Actualizado',
  media_confirmed: 'Fotos confirmadas',
  submitted: 'Entregado',
  pdf_generated: 'PDF generado',
  pdf_failed: 'No se pudo generar el PDF',
  pdf_retry: 'PDF puesto de nuevo en cola',
  deleted: 'Eliminado',
}

/** Quien hizo el evento. El worker del PDF no es un usuario: viene solo con actor_label. */
export function eventActor(e: InspectionEvent): string {
  if (e.actorLabel === 'pdf-worker' && e.actorUserId === null) return 'Servidor (generador de PDF)'
  return e.actorName || e.actorLabel || (e.actorUserId !== null ? `Usuario ${e.actorUserId}` : 'Sistema')
}

export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type
}

const METADATA_LABELS: Record<string, string> = {
  revision: 'Revisión',
  areas: 'Secciones',
  media: 'Fotos',
  removed_media: 'Fotos retiradas',
  items: 'Elementos',
  requested: 'Solicitadas',
  confirmed: 'Confirmadas',
  already_confirmed: 'Ya confirmadas',
  missing: 'Faltantes',
  size_mismatch: 'Tamaño distinto',
  total_media: 'Fotos',
  attempt: 'Intento',
  attempts: 'Intentos',
  size_bytes: 'Tamaño',
  previous_attempts: 'Intentos previos',
  previous_status: 'Estado anterior',
  signer_files: 'Archivos del firmante',
  had_pdf: 'Tenía PDF',
  r2_objects: 'Archivos borrados',
}

/** Textos largos (errores): se muestran aparte, no como etiqueta. */
const METADATA_TEXT: Record<string, string> = {
  error: 'Error',
  previous_error: 'Error anterior',
}

export function eventMetadataText(metadata: Record<string, unknown> | null): { key: string; label: string; value: string }[] {
  if (!metadata) return []
  return Object.entries(METADATA_TEXT)
    .filter(([key]) => typeof metadata[key] === 'string' && metadata[key])
    .map(([key, label]) => ({ key, label, value: metadata[key] as string }))
}

/**
 * Metadata del evento como pares legibles. Las listas (p. ej. ids faltantes)
 * se muestran por cantidad; los objetos anidados se omiten.
 */
export function eventMetadata(metadata: Record<string, unknown> | null): { key: string; label: string; value: string; warn: boolean }[] {
  if (!metadata) return []
  const out: { key: string; label: string; value: string; warn: boolean }[] = []
  for (const [key, raw] of Object.entries(metadata)) {
    if (key in METADATA_TEXT) continue
    let value: string
    let count: number | null = null
    if (Array.isArray(raw)) {
      count = raw.length
      value = String(raw.length)
    } else if (typeof raw === 'number') {
      count = raw
      value = key === 'size_bytes' ? formatBytes(raw) : String(raw)
    } else if (typeof raw === 'boolean') {
      value = raw ? 'Sí' : 'No'
    } else if (typeof raw === 'string' && raw) {
      value = key === 'previous_status' ? inspectionStatusLabel(raw) : raw
    } else {
      continue
    }
    const warn = (key === 'missing' || key === 'size_mismatch') && (count ?? 0) > 0
    out.push({ key, label: METADATA_LABELS[key] ?? key.replace(/_/g, ' '), value, warn })
  }
  return out
}

// ─── Errores ──────────────────────────────────────────────────────────────────

/** Mensaje para la persona a partir del error de la API. */
export function inspectionErrorMessage(err: any, fallback: string): string {
  const status = err?.response?.status ?? err?.statusCode
  const detail = err?.data?.detail
  if (status === 403) return (typeof detail === 'string' && detail) || 'Tu rol no tiene permiso para esta acción.'
  if (status === 404) return 'Este inventario no existe o fue dado de baja.'
  if (status === 503) return 'El almacenamiento de fotos no está configurado en el servidor. Avísale al equipo técnico.'
  // Errores de validacion de FastAPI: [{ loc, msg, type }, ...]. Pydantic
  // antepone "Value error, " a los mensajes de los validadores.
  if (Array.isArray(detail)) {
    return detail.map(d => String(d?.msg ?? '').replace(/^Value error, /, '')).filter(Boolean).join('. ') || fallback
  }
  return (typeof detail === 'string' && detail) || err?.data?.message || fallback
}
