// Contratos de arrendamiento generados por la API propia (inmobarco-api,
// app/contracts). La API valida, guarda terceros e inmueble, rellena las
// plantillas, convierte a PDF y sube a R2. Harbor captura los datos, precarga
// lo guardado y muestra las descargas.

/** Admin y manager. La API responde 403 a cualquier otro rol. */
export const CONTRACT_ROLES = ['admin', 'manager']

export const CONTRACT_ID_TYPES = ['CC', 'CE', 'NIT', 'PA', 'PPT'] as const
export type ContractIdType = typeof CONTRACT_ID_TYPES[number]

export type PersonKind = 'natural' | 'legal'

export const CONTRACT_CUTOFF_DAYS = [10, 20, 30] as const

export const RENT_MIN = 300_000
export const RENT_MAX = 50_000_000
export const TERM_MIN = 1
export const TERM_MAX = 60
export const MAX_CO_DEBTORS = 3
/** La API avisa (sin bloquear) si el inicio esta a mas de estos dias de hoy. */
export const START_WARN_DAYS = 60
/** Tamaño de pagina del listado. Sin total: "Cargar mas" mientras venga llena. */
export const CONTRACTS_PAGE_SIZE = 50

// ---------------------------------------------------------------------------
// Cuerpo del POST / PUT
// ---------------------------------------------------------------------------

/** Arrendatario o codeudor: los dos llevan los mismos campos. */
export interface LeasePersonPayload {
  kind: PersonKind
  first_names: string
  last_names: string | null
  id_type: ContractIdType
  id_number: string
  id_check_digit: string | null
  phone: string
  email: string
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
}

/** Los enteros van null si el campo quedo vacio: la API responde 422 con su loc. */
export interface LeaseContractPayload {
  contract_number: string
  contract_suffix: string
  residential_complex_id: number | null
  apartment: string
  /** Solo si la direccion es distinta de la del conjunto; si no, null. */
  address_override: string | null
  parking: string
  storage_room: string
  rent_amount: number | null
  insurer: string
  insurance_study_number: string
  start_date: string
  term_months: number | null
  cutoff_day: number | null
  tenant: LeasePersonPayload
  co_debtors: LeasePersonPayload[]
}

// ---------------------------------------------------------------------------
// Respuestas
// ---------------------------------------------------------------------------

export type LeaseDocumentKind = 'contract' | 'cover_letter'
export type LeaseDocumentFormat = 'docx' | 'pdf'

/** URL firmada de R2: vence a los 15 minutos. No se guarda ni se comparte. */
export interface LeaseDocument {
  kind: LeaseDocumentKind
  format: LeaseDocumentFormat
  filename: string
  url: string
  urlExpiresAt: string | null
}

/** Respuesta de POST, PUT y GET …/documents. */
export interface LeaseDocumentsResult {
  contractId: number
  generationId: number
  /** Cuando R2 borra los archivos (15 dias). Despues la API los regenera. */
  expiresAt: string | null
  documents: LeaseDocument[]
  warnings: string[]
  /** Solo GET …/documents: los archivos se volvieron a generar. */
  regenerated: boolean
}

/** Tercero guardado (lookup, PATCH y dentro del detalle). */
export interface ContractPerson {
  id: number
  kind: PersonKind
  firstNames: string
  lastNames: string | null
  idType: ContractIdType
  idNumber: string
  idCheckDigit: string | null
  phone: string | null
  email: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
}

/** Inmueble guardado (GET /staff/properties/lookup). */
export interface ContractProperty {
  id: number
  residentialComplexId: number
  apartment: string
  address: string | null
  /** La direccion solo si es distinta de la del conjunto. */
  addressOverride: string | null
  parking: string | null
  storageRoom: string | null
}

export type ContractStatus = 'pending' | 'active' | 'auto_renewal' | 'terminated'

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  pending: 'Por iniciar',
  active: 'Vigente',
  auto_renewal: 'Renovación automática',
  terminated: 'Terminado',
}

/** Fila de GET /staff/contracts. Del arrendatario solo viene el nombre. */
export interface ContractListItem {
  id: number
  cto: string
  residentialComplexName: string | null
  apartment: string
  startDate: string
  endDate: string | null
  status: ContractStatus
  tenantName: string | null
  createdByName: string | null
  createdAt: string
  filesAvailable: boolean
}

export interface ContractListFilters {
  q: string
  from: string
  to: string
}

/** GET /staff/contracts/{id}: el cuerpo del POST mas ids y estado. */
export interface ContractDetail {
  id: number
  cto: string
  contractNumber: string
  contractSuffix: string
  residentialComplexId: number
  residentialComplexName: string | null
  apartment: string
  address: string | null
  addressOverride: string | null
  parking: string | null
  storageRoom: string | null
  rentAmount: number
  insurer: string
  insuranceStudyNumber: string | null
  startDate: string
  termMonths: number
  cutoffDay: number
  status: ContractStatus
  tenant: ContractPerson | null
  coDebtors: ContractPerson[]
}

/** Un elemento de detail.persons en el 409 person_name_mismatch. */
export interface NameConflict {
  role: 'tenant' | 'co_debtor'
  /** 1 para el arrendatario; 1..3 para los codeudores, en orden. */
  position: number
  submitted: { firstNames: string, lastNames: string | null }
  stored: ContractPerson
}

// ---------------------------------------------------------------------------
// Formulario en edicion
// ---------------------------------------------------------------------------

/** Todo texto, como lo dan los inputs. */
export interface LeasePersonDraft {
  /** Unico en la pagina: llave de v-for. */
  localId: string
  kind: PersonKind
  firstNames: string
  lastNames: string
  idType: ContractIdType
  idNumber: string
  idCheckDigit: string
  phone: string
  email: string
  emergencyContactName: string
  emergencyContactPhone: string
  /** Tercero guardado que coincide con el documento: nombre y documento quedan de solo lectura. */
  storedId: number | null
}

export interface LeaseContractDraft {
  contractNumber: string
  contractSuffix: string
  residentialComplexId: string
  apartment: string
  address: string
  parking: string
  storageRoom: string
  rentAmount: string
  insurer: string
  insuranceStudyNumber: string
  startDate: string
  termMonths: string
  cutoffDay: string
  tenant: LeasePersonDraft
  coDebtors: LeasePersonDraft[]
}
