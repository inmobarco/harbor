import type {
  LeaseContractDraft,
  LeaseContractPayload,
  LeaseDocument,
  LeasePersonDraft,
  LeasePersonPayload,
  LeaseResult,
} from '~/types/contract'

// ---------------------------------------------------------------------------
// Formulario
// ---------------------------------------------------------------------------

export function emptyPersonDraft(): LeasePersonDraft {
  return {
    firstNames: '',
    lastNames: '',
    idType: 'CC',
    idNumber: '',
    phone: '',
    email: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  }
}

export function emptyLeaseDraft(): LeaseContractDraft {
  return {
    contractNumber: '',
    contractSuffix: '',
    residentialComplexId: '',
    apartment: '',
    parking: '',
    storageRoom: '',
    rentAmount: '',
    insurer: '',
    insuranceStudyNumber: '',
    startDate: '',
    termMonths: '12',
    cutoffDay: '',
    tenant: emptyPersonDraft(),
    coDebtor: emptyPersonDraft(),
  }
}

/** Solo los digitos: "2.300.000" y "$ 2300000" dan 2300000. Vacio da null. */
export function parseDigits(value: string): number | null {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

/** String() porque un <input type="number"> con v-model entrega numero. */
function parseInteger(value: string | number): number | null {
  const text = String(value ?? '').trim()
  const n = Number(text)
  return text && Number.isInteger(n) ? n : null
}

function personPayload(p: LeasePersonDraft): LeasePersonPayload {
  const payload: LeasePersonPayload = {
    first_names: p.firstNames.trim(),
    last_names: p.lastNames.trim(),
    id_type: p.idType,
    id_number: p.idNumber.trim(),
    phone: p.phone.trim(),
    email: p.email.trim(),
  }
  // Opcionales: si estan vacios no se envian
  if (p.emergencyContactName.trim()) payload.emergency_contact_name = p.emergencyContactName.trim()
  if (p.emergencyContactPhone.trim()) payload.emergency_contact_phone = p.emergencyContactPhone.trim()
  return payload
}

/** Cuerpo de POST /staff/contracts/lease. La API valida y es la fuente de verdad. */
export function buildLeasePayload(d: LeaseContractDraft): LeaseContractPayload {
  return {
    contract_number: d.contractNumber.trim(),
    contract_suffix: d.contractSuffix.trim().toUpperCase(),
    residential_complex_id: parseInteger(d.residentialComplexId),
    apartment: d.apartment.trim(),
    parking: d.parking.trim(),
    storage_room: d.storageRoom.trim(),
    rent_amount: parseDigits(d.rentAmount),
    insurer: d.insurer.trim(),
    insurance_study_number: d.insuranceStudyNumber.trim(),
    start_date: d.startDate,
    term_months: parseInteger(d.termMonths),
    cutoff_day: parseInteger(d.cutoffDay),
    tenant: personPayload(d.tenant),
    // Etapa 1: un solo codeudor
    co_debtors: [personPayload(d.coDebtor)],
  }
}

// ---------------------------------------------------------------------------
// Respuesta
// ---------------------------------------------------------------------------

function normalizeDocument(raw: any): LeaseDocument {
  return {
    kind: raw.kind === 'cover_letter' ? 'cover_letter' : 'contract',
    format: raw.format === 'pdf' ? 'pdf' : 'docx',
    filename: String(raw.filename ?? ''),
    url: String(raw.url ?? ''),
    urlExpiresAt: raw.url_expires_at ?? null,
  }
}

export function normalizeLeaseResult(raw: any): LeaseResult {
  return {
    contractId: Number(raw.contract_id),
    generationId: Number(raw.generation_id),
    expiresAt: raw.expires_at ?? null,
    documents: Array.isArray(raw.documents) ? raw.documents.map(normalizeDocument) : [],
    warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w: unknown) => typeof w === 'string' && w) : [],
  }
}

export const DOCUMENT_KIND_LABELS: Record<LeaseDocument['kind'], string> = {
  contract: 'Contrato de arrendamiento',
  cover_letter: 'Carta de presentación',
}

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

const CONTRACT_FIELD_LABELS: Record<string, string> = {
  contract_number: 'Número de contrato',
  contract_suffix: 'Sufijo',
  residential_complex_id: 'Conjunto',
  apartment: 'Apartamento',
  parking: 'Parqueadero',
  storage_room: 'Cuarto útil',
  rent_amount: 'Canon',
  insurer: 'Aseguradora',
  insurance_study_number: 'Número de estudio',
  start_date: 'Fecha de inicio',
  term_months: 'Plazo',
  cutoff_day: 'Día de corte',
}

const PERSON_FIELD_LABELS: Record<string, string> = {
  first_names: 'Nombres',
  last_names: 'Apellidos',
  id_type: 'Tipo de documento',
  id_number: 'Número de documento',
  phone: 'Celular',
  email: 'Correo',
  emergency_contact_name: 'Contacto de emergencia',
  emergency_contact_phone: 'Celular de emergencia',
}

/**
 * Llave de campo a partir del loc de FastAPI: ["body", "tenant", "phone"] da
 * "tenant.phone"; ["body", "co_debtors", 0, "phone"] da "co_debtors.0.phone".
 */
export function fieldKey(loc: unknown): string {
  if (!Array.isArray(loc)) return ''
  const path = loc[0] === 'body' ? loc.slice(1) : loc
  return path.map(String).join('.')
}

/** Nombre legible del campo para mostrarlo fuera del formulario. */
export function describeFieldKey(key: string): string {
  const parts = key.split('.')
  if (parts[0] === 'tenant') {
    return ['Arrendatario', PERSON_FIELD_LABELS[parts[1]] ?? parts.slice(1).join(' ')].filter(Boolean).join(' · ')
  }
  if (parts[0] === 'co_debtors') {
    const n = Number(parts[1])
    const who = Number.isInteger(n) ? `Codeudor ${n + 1}` : 'Codeudores'
    const rest = Number.isInteger(n) ? parts.slice(2) : parts.slice(1)
    return [who, PERSON_FIELD_LABELS[rest[0]] ?? rest.join(' ')].filter(Boolean).join(' · ')
  }
  return CONTRACT_FIELD_LABELS[parts[0]] ?? key
}

export class ContractApiError extends Error {
  constructor(
    message: string,
    readonly status: number | undefined,
    /** Errores por campo (llave de fieldKey), para mostrarlos junto al input. */
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message)
    this.name = 'ContractApiError'
  }
}

function cleanMsg(msg: unknown): string {
  return typeof msg === 'string' ? msg.replace(/^\s*Value error,\s*/, '').trim() : ''
}

/**
 * Traduce el error de la API al mensaje que ve el admin. detail casi siempre
 * es texto listo; el 422 de validacion trae una lista y el 409 de conflicto de
 * nombre un objeto (en la etapa 1 basta con su message).
 */
export function toContractApiError(err: any, fallback: string): ContractApiError {
  const status: number | undefined = err?.response?.status ?? err?.statusCode ?? err?.status
  if (status === undefined) {
    return new ContractApiError('No hubo respuesta del servidor. Revisa la conexión e intenta de nuevo: no se guardó nada.', undefined)
  }

  const detail = err?.data?.detail

  if (status === 422 && Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {}
    for (const d of detail) {
      const key = fieldKey(d?.loc)
      const msg = cleanMsg(d?.msg)
      if (!msg) continue
      const k = key || '_'
      fieldErrors[k] = fieldErrors[k] ? `${fieldErrors[k]} ${msg}` : msg
    }
    return new ContractApiError('Revisa los campos marcados.', status, fieldErrors)
  }

  if (status === 409 && detail && typeof detail === 'object' && !Array.isArray(detail)) {
    return new ContractApiError(String(detail.message || 'Un documento ya existe con otro nombre.'), status)
  }

  const text = typeof detail === 'string' && detail ? detail : ''

  // El CTO repetido se muestra junto al numero de contrato
  if (status === 409 && /^Ya existe un contrato/i.test(text)) {
    return new ContractApiError(text, status, { contract_number: text })
  }

  switch (status) {
    case 401:
      return new ContractApiError('Tu sesión venció. Vuelve a iniciar sesión.', status)
    case 403:
      return new ContractApiError('Solo un administrador puede elaborar contratos.', status)
    case 409:
      return new ContractApiError(text ? `${text} Intenta de nuevo.` : 'Hubo un conflicto al guardar. Intenta de nuevo.', status)
    case 500:
      return new ContractApiError(`${text || 'Error interno al generar el contrato.'} Avisa a Tecnología: no se arregla reintentando.`, status)
    case 502:
      return new ContractApiError(`${text || 'No se pudo generar el PDF.'} Puedes reintentar: no se guardó nada.`, status)
    case 503:
      return new ContractApiError(`${text || 'Falta configuración en el servidor.'} Avisa a Tecnología.`, status)
    default:
      return new ContractApiError(text || fallback, status)
  }
}
