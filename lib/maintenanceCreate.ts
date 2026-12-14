import {
  MAX_ATTACHMENTS_PER_ISSUE,
  MAX_ISSUES,
  UPLOAD_IMAGE_TYPES,
  UPLOAD_MAX_IMAGE_BYTES,
  UPLOAD_MAX_VIDEO_BYTES,
  UPLOAD_VIDEO_TYPES,
} from '~/types/maintenance'
import type {
  ClientType,
  MaintenanceCategory,
  MaintenanceCreateIssue,
  MaintenanceCreatePayload,
  MaintenancePriority,
} from '~/types/maintenance'

/**
 * Formulario de "Nueva solicitud": borrador, validacion y cuerpo de
 * POST /staff/maintenance/requests. Funciones puras salvo newSubmissionId.
 * Las reglas replican las de la API para dar el error antes del envio; la API
 * sigue siendo la que decide.
 */

// ─── Borrador ───────────────────────────────────────────────────────────────

export interface DraftAttachment {
  localId: string
  /** Se conserva para reintentar la subida. */
  file: File
  name: string
  size: number
  contentType: string
  status: 'uploading' | 'done' | 'error'
  /** 0 a 1. */
  progress: number
  /** Llave en R2: es lo que se envia con la solicitud. */
  key: string | null
  error: string | null
  /** Object URL para la miniatura; null si el navegador no la puede pintar. */
  previewUrl: string | null
}

export interface DraftIssue {
  localId: string
  category: string | null
  subcategory: string | null
  description: string
  isHappeningNow: boolean
  /** Texto tal como lo escribe la persona ("160.000"). */
  estimatedCost: string
  attachments: DraftAttachment[]
}

export interface MaintenanceDraft {
  /** Une los adjuntos con la solicitud y hace seguro reintentar. */
  submissionId: string
  clientType: ClientType | null
  reporterName: string
  reporterDocument: string
  reporterEmail: string
  reporterPhone: string
  contractNumber: string
  city: string | null
  unit: string
  aptNum: string
  propertyAddress: string
  issues: DraftIssue[]
  availableDays: string[]
  timeSlot: string | null
  availabilityNotes: string
  /** null = aun no se pregunto. La API lo exige. */
  entryAuthorization: boolean | null
}

let localSeq = 0
export function localId(): string {
  return `l${++localSeq}`
}

/** crypto.randomUUID solo existe en contexto seguro (https o localhost). */
export function newSubmissionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function emptyIssue(): DraftIssue {
  return {
    localId: localId(),
    category: null,
    subcategory: null,
    description: '',
    isHappeningNow: false,
    estimatedCost: '',
    attachments: [],
  }
}

export function emptyDraft(): MaintenanceDraft {
  return {
    submissionId: newSubmissionId(),
    clientType: null,
    reporterName: '',
    reporterDocument: '',
    reporterEmail: '',
    reporterPhone: '',
    contractNumber: '',
    city: null,
    unit: '',
    aptNum: '',
    propertyAddress: '',
    issues: [emptyIssue()],
    availableDays: [],
    timeSlot: null,
    availabilityNotes: '',
    entryAuthorization: null,
  }
}

// ─── Costos ─────────────────────────────────────────────────────────────────

const groupFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })

/** 160000 → "160.000", para el campo de texto. */
export function formatCostInput(value: number | null): string {
  return value === null ? '' : groupFormat.format(value)
}

/**
 * Texto del campo a pesos enteros. Acepta "160000", "160.000" y "$ 160.000".
 * Rechaza decimales ("160000,50"): la API solo guarda enteros.
 * undefined = vacio; NaN = invalido.
 */
export function parseCost(text: string): number | undefined {
  const t = text.trim()
  if (!t) return undefined
  if (/,\d*$/.test(t) || /\.\d{1,2}$/.test(t) || /-/.test(t)) return Number.NaN
  const digits = t.replace(/[\s$.]/g, '')
  if (!/^\d+$/.test(digits)) return Number.NaN
  const n = Number(digits)
  return Number.isSafeInteger(n) ? n : Number.NaN
}

// ─── Prioridad ──────────────────────────────────────────────────────────────

const PRIORITY_UP: Record<string, MaintenancePriority> = {
  baja: 'media', media: 'alta', alta: 'urgente', urgente: 'urgente',
}

/** Prioridad con la que nacera el ticket; "ocurre ahora" la sube un nivel. */
export function expectedPriority(defaultPriority: string | null, happeningNow: boolean): string | null {
  if (!defaultPriority) return null
  return happeningNow ? PRIORITY_UP[defaultPriority] ?? defaultPriority : defaultPriority
}

// ─── Archivos ───────────────────────────────────────────────────────────────

const EXTENSION_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
}

/** Atributo accept del input de archivos. */
export const UPLOAD_ACCEPT = [
  ...UPLOAD_IMAGE_TYPES, ...UPLOAD_VIDEO_TYPES,
  ...Object.keys(EXTENSION_TYPES).map(ext => `.${ext}`),
].join(',')

/**
 * Tipo que se firma. Chrome en Windows entrega HEIC sin tipo (''), y algunos
 * navegadores usan image/jpg: se resuelve por la extension.
 */
export function uploadContentType(file: { name: string; type: string }): string | null {
  const type = file.type.toLowerCase()
  if (type === 'image/jpg') return 'image/jpeg'
  if (UPLOAD_IMAGE_TYPES.includes(type) || UPLOAD_VIDEO_TYPES.includes(type)) return type
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSION_TYPES[ext] ?? null
}

const MB = 1024 * 1024

/** null si el archivo se puede subir; si no, el motivo. */
export function uploadFileError(file: { name: string; type: string; size: number }): string | null {
  const type = uploadContentType(file)
  if (!type) return `«${file.name}»: solo se admiten fotos (JPG, PNG, WEBP, HEIC) y videos (MP4, MOV, WEBM)`
  const isVideo = UPLOAD_VIDEO_TYPES.includes(type)
  const max = isVideo ? UPLOAD_MAX_VIDEO_BYTES : UPLOAD_MAX_IMAGE_BYTES
  if (file.size > max) return `«${file.name}» pesa ${(file.size / MB).toFixed(1)} MB: el maximo para ${isVideo ? 'videos' : 'fotos'} es ${max / MB} MB`
  if (file.size === 0) return `«${file.name}» esta vacio`
  return null
}

/** HEIC y HEIF no se pintan fuera de Safari: no se les crea miniatura. */
export function canPreview(contentType: string): boolean {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(contentType)
}

export function formatSize(bytes: number): string {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / MB).toFixed(1)} MB`
}

// ─── Validacion ─────────────────────────────────────────────────────────────

/** Llaves: nombre del campo del borrador, o issues.<i>.<campo>. */
export type DraftErrors = Record<string, string>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const DOCUMENT_RE = /^[\p{L}\d.\- ]+$/u
const PHONE_RE = /^[\d+\s\-()]+$/
const CONTRACT_RE = /^[A-Za-z0-9-]+$/

function lengthError(value: string, min: number, max: number, what: string): string | null {
  if (value.length < min) return min <= 1 ? `Indica ${what}` : `${capitalize(what)}: minimo ${min} caracteres`
  if (value.length > max) return `${capitalize(what)}: maximo ${max} caracteres`
  return null
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function validateDraft(d: MaintenanceDraft, categories: MaintenanceCategory[]): DraftErrors {
  const errors: DraftErrors = {}
  const set = (key: string, msg: string | null) => { if (msg) errors[key] = msg }

  if (!d.clientType) errors.clientType = 'Elige si es arrendatario o propietario'
  set('reporterName', lengthError(d.reporterName.trim(), 2, 120, 'el nombre'))

  const doc = d.reporterDocument.trim()
  set('reporterDocument', lengthError(doc, 5, 20, 'el documento')
    ?? (DOCUMENT_RE.test(doc) ? null : 'Documento: solo letras, numeros, puntos, guiones y espacios'))

  const email = d.reporterEmail.trim()
  if (!email) errors.reporterEmail = 'Indica el correo: ahi llega el radicado'
  else if (!EMAIL_RE.test(email)) errors.reporterEmail = 'Correo no valido'

  const phone = d.reporterPhone.trim()
  set('reporterPhone', lengthError(phone, 7, 20, 'el telefono')
    ?? (PHONE_RE.test(phone) ? null : 'Telefono: solo numeros, +, espacios, guiones y parentesis'))

  const contract = d.contractNumber.trim()
  if (contract) {
    if (contract.length > 20) errors.contractNumber = 'Contrato: maximo 20 caracteres'
    else if (!CONTRACT_RE.test(contract)) errors.contractNumber = 'Contrato: solo letras, numeros y guiones'
  }

  if (!d.city) errors.city = 'Elige el municipio'
  set('unit', lengthError(d.unit.trim(), 1, 120, 'el conjunto o unidad'))
  set('aptNum', lengthError(d.aptNum.trim(), 1, 40, 'el apartamento o local'))
  if (d.propertyAddress.trim().length > 160) errors.propertyAddress = 'Direccion: maximo 160 caracteres'

  if (!d.issues.length) errors.issues = 'Agrega al menos un daño'
  if (d.issues.length > MAX_ISSUES) errors.issues = `Maximo ${MAX_ISSUES} daños por solicitud`

  d.issues.forEach((issue, i) => {
    const k = (field: string) => `issues.${i}.${field}`
    const category = categories.find(c => c.code === issue.category)
    if (!issue.category) errors[k('category')] = 'Elige la categoria'
    else if (!category) errors[k('category')] = 'Esta categoria ya no esta activa: elige otra'
    else if (issue.subcategory && !category.subcategories.some(s => s.code === issue.subcategory)) {
      errors[k('subcategory')] = 'Esta subcategoria ya no esta activa: elige otra'
    }

    set(k('description'), lengthError(issue.description.trim(), 5, 2000, 'la descripcion'))

    const cost = parseCost(issue.estimatedCost)
    if (Number.isNaN(cost)) errors[k('estimatedCost')] = 'Costo en pesos, sin decimales (ej.: 160.000)'

    if (issue.attachments.length > MAX_ATTACHMENTS_PER_ISSUE) {
      errors[k('attachments')] = `Maximo ${MAX_ATTACHMENTS_PER_ISSUE} archivos por daño`
    } else if (issue.attachments.some(a => a.status === 'error')) {
      errors[k('attachments')] = 'Hay archivos que no se subieron: reintenta o quitalos'
    }
  })

  if (d.availabilityNotes.trim().length > 500) errors.availabilityNotes = 'Indicaciones: maximo 500 caracteres'
  if (d.entryAuthorization === null) errors.entryAuthorization = 'Indica si el cliente autoriza el ingreso del tecnico'

  return errors
}

export function isUploading(d: MaintenanceDraft): boolean {
  return d.issues.some(i => i.attachments.some(a => a.status === 'uploading'))
}

// ─── Cuerpo ─────────────────────────────────────────────────────────────────

/** Supone un borrador valido (validateDraft sin errores). Omite los opcionales vacios. */
export function buildCreatePayload(d: MaintenanceDraft): MaintenanceCreatePayload {
  const optional = (value: string) => value.trim() || undefined

  const issues: MaintenanceCreateIssue[] = d.issues.map((issue) => {
    const cost = parseCost(issue.estimatedCost)
    return {
      category: issue.category!,
      ...(issue.subcategory ? { subcategory: issue.subcategory } : {}),
      description: issue.description.trim(),
      is_happening_now: issue.isHappeningNow,
      ...(cost !== undefined && !Number.isNaN(cost) ? { estimated_cost: cost } : {}),
      attachments: issue.attachments
        .filter(a => a.status === 'done' && a.key)
        .map(a => ({ key: a.key!, name: a.name })),
    }
  })

  const payload: MaintenanceCreatePayload = {
    submission_id: d.submissionId,
    reporter_name: d.reporterName.trim(),
    reporter_document: d.reporterDocument.trim(),
    reporter_email: d.reporterEmail.trim(),
    reporter_phone: d.reporterPhone.trim(),
    client_type: d.clientType!,
    city: d.city!,
    unit: d.unit.trim(),
    apt_num: d.aptNum.trim(),
    issues,
    entry_authorization: d.entryAuthorization === true,
  }
  const contract = optional(d.contractNumber)
  if (contract) payload.contract_number = contract.toUpperCase()
  const address = optional(d.propertyAddress)
  if (address) payload.property_address = address
  if (d.availableDays.length) payload.available_days = [...new Set(d.availableDays)]
  if (d.timeSlot) payload.time_slot = d.timeSlot
  const notes = optional(d.availabilityNotes)
  if (notes) payload.availability_notes = notes
  return payload
}

// ─── Errores de la API ──────────────────────────────────────────────────────

export class MaintenanceApiError extends Error {
  /** undefined = no hubo respuesta (red caida, CORS). */
  status: number | undefined
  constructor(message: string, status: number | undefined) {
    super(message)
    this.name = 'MaintenanceApiError'
    this.status = status
  }

  /** 502 o sin respuesta: reintentar con el mismo submission_id no duplica nada. */
  get retryable(): boolean {
    return this.status === undefined || this.status === 502 || this.status === 504
  }
}

const FIELD_NAMES: Record<string, string> = {
  submission_id: 'envio',
  reporter_name: 'nombre',
  reporter_document: 'documento',
  reporter_email: 'correo',
  reporter_phone: 'telefono',
  client_type: 'tipo de cliente',
  contract_number: 'contrato',
  city: 'municipio',
  property_address: 'direccion',
  unit: 'conjunto o unidad',
  apt_num: 'apartamento o local',
  issues: 'daños',
  available_days: 'dias disponibles',
  time_slot: 'franja horaria',
  availability_notes: 'indicaciones',
  entry_authorization: 'autorizacion de ingreso',
  category: 'categoria',
  subcategory: 'subcategoria',
  description: 'descripcion',
  is_happening_now: 'ocurre ahora',
  estimated_cost: 'costo estimado',
  attachments: 'adjuntos',
  content_type: 'tipo de archivo',
  size: 'tamaño',
}

/** loc de FastAPI (["body", "issues", 1, "description"]) a "Daño 2 · descripcion". */
export function describeLoc(loc: unknown): string {
  if (!Array.isArray(loc)) return ''
  const parts: string[] = []
  const path = loc[0] === 'body' ? loc.slice(1) : loc
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    if (p === 'issues' && typeof path[i + 1] === 'number') {
      parts.push(`Daño ${(path[i + 1] as number) + 1}`)
      i++
    } else if (p === 'attachments' && typeof path[i + 1] === 'number') {
      parts.push(`adjunto ${(path[i + 1] as number) + 1}`)
      i++
    } else if (typeof p === 'string') {
      parts.push(FIELD_NAMES[p] ?? p)
    }
  }
  return parts.join(' · ')
}

/** detail de la API: texto listo para mostrar, o la lista de errores de FastAPI. */
export function apiErrorMessage(err: any, fallback: string): string {
  const detail = err?.data?.detail
  if (typeof detail === 'string' && detail) return detail
  if (Array.isArray(detail)) {
    const lines = detail
      .map((d: any) => {
        const where = describeLoc(d?.loc)
        const msg = typeof d?.msg === 'string' ? d.msg.replace(/^Value error, /, '') : ''
        return [where, msg].filter(Boolean).join(': ')
      })
      .filter(Boolean)
    if (lines.length) return lines.join('\n')
  }
  return err?.data?.message || fallback
}

export function toMaintenanceApiError(err: any, fallback: string): MaintenanceApiError {
  const status: number | undefined = err?.response?.status ?? err?.statusCode ?? err?.status
  if (status === undefined) {
    return new MaintenanceApiError('No hubo respuesta del servidor. Revisa la conexion e intenta de nuevo.', undefined)
  }
  const messages: Record<number, string> = {
    401: 'Tu sesion vencio. Vuelve a iniciar sesion.',
    403: 'Tu rol no puede crear solicitudes de mantenimiento.',
    502: 'El sistema no alcanzo a registrar la solicitud. Intenta de nuevo: no se duplicara.',
    503: 'La creacion de solicitudes no esta configurada en el servidor. Avisa a soporte.',
  }
  return new MaintenanceApiError(
    status === 422 || status === 409 || status === 413 ? apiErrorMessage(err, fallback) : messages[status] ?? apiErrorMessage(err, fallback),
    status,
  )
}
