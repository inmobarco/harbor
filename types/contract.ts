// Contratos de arrendamiento generados por la API propia (POST /staff/contracts/lease).
// La API valida, guarda terceros e inmueble, rellena las plantillas, convierte a
// PDF y sube a R2. Harbor solo captura los datos y muestra las descargas.

/** Solo admin. La API responde 403 a cualquier otro rol. */
export const CONTRACT_ROLES = ['admin']

export const CONTRACT_ID_TYPES = ['CC', 'CE', 'NIT', 'PA', 'PPT'] as const
export type ContractIdType = typeof CONTRACT_ID_TYPES[number]

export const CONTRACT_CUTOFF_DAYS = [10, 20, 30] as const

export const RENT_MIN = 300_000
export const RENT_MAX = 50_000_000
export const TERM_MIN = 1
export const TERM_MAX = 60

/** Arrendatario o codeudor: los dos llevan los mismos campos. */
export interface LeasePersonPayload {
  first_names: string
  last_names: string
  id_type: ContractIdType
  id_number: string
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

export interface LeaseResult {
  contractId: number
  generationId: number
  /** Cuando R2 borra los archivos (15 dias). Despues la API los regenera. */
  expiresAt: string | null
  documents: LeaseDocument[]
  warnings: string[]
}

/** Formulario en edicion: todo texto, como lo dan los inputs. */
export interface LeasePersonDraft {
  firstNames: string
  lastNames: string
  idType: ContractIdType
  idNumber: string
  phone: string
  email: string
  emergencyContactName: string
  emergencyContactPhone: string
}

export interface LeaseContractDraft {
  contractNumber: string
  contractSuffix: string
  residentialComplexId: string
  apartment: string
  parking: string
  storageRoom: string
  rentAmount: string
  insurer: string
  insuranceStudyNumber: string
  startDate: string
  termMonths: string
  cutoffDay: string
  tenant: LeasePersonDraft
  coDebtor: LeasePersonDraft
}
