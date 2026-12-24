// Contratos de arrendamiento generados por la API propia (inmobarco-api,
// app/contracts). La API valida, guarda terceros e inmueble, rellena las
// plantillas, convierte a PDF y sube a R2. Harbor captura los datos, precarga
// lo guardado y muestra las descargas.

/** Admin y manager. La API responde 403 a cualquier otro rol. */
export const CONTRACT_ROLES = ['admin', 'manager']

export const CONTRACT_ID_TYPES = ['CC', 'CE', 'TI', 'NIT', 'PA', 'PPT'] as const
export type ContractIdType = typeof CONTRACT_ID_TYPES[number]

export type PersonKind = 'natural' | 'legal'

/** Dia de pago de un contrato nuevo. Al corregir se acepta de 1 a 31 (importados). */
export const CONTRACT_CUTOFF_DAYS = [10, 20, 30] as const
export const CUTOFF_DAY_MIN = 1
export const CUTOFF_DAY_MAX = 31

export const RENT_MIN = 300_000
export const RENT_MAX = 50_000_000
export const TERM_MIN = 1
export const TERM_MAX = 60
export const MAX_CO_DEBTORS = 3
/** Un contrato nuevo lleva al menos un codeudor; al corregir pueden quedar 0. */
export const MIN_CO_DEBTORS_NEW = 1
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

/**
 * Campos que el PUT reescribe y el formulario no muestra (vienen de los
 * contratos importados). Se devuelven tal como los trajo el detalle: omitirlos
 * los borraria.
 */
export interface LeasePreservedFields {
  property_type_id: number | null
  advisor_user_id: number | null
  arrendasoft_code: string | null
  notes: string | null
  security_deposit_amount: number | null
  security_deposit_returned_on: string | null
  ending_notice_on: string | null
  terminated_on: string | null
}

/** Cuerpo del PUT /staff/contracts/{id}/lease: solo guarda, no genera documentos. */
export interface LeaseContractUpdatePayload extends LeaseContractPayload, LeasePreservedFields {
  /** Fin guardado de un importado que no sigue inicio + plazo; null: lo calcula la API. */
  end_date: string | null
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

/** Respuesta de POST …/lease, POST …/{id}/documents y GET …/{id}/documents. */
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

export type ContractStatus = 'pending' | 'active' | 'auto_renewal' | 'ending' | 'terminated'

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  pending: 'Por iniciar',
  active: 'Vigente',
  auto_renewal: 'Renovación automática',
  ending: 'Terminando',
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
  /** Tiene al menos una generacion. Los importados pueden no tener documentos. */
  hasDocuments: boolean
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
  /** null en una casa importada sin conjunto (va por unitName). */
  residentialComplexId: number | null
  residentialComplexName: string | null
  unitName: string | null
  apartment: string
  address: string | null
  addressOverride: string | null
  parking: string | null
  storageRoom: string | null
  rentAmount: number
  insurer: string
  insuranceStudyNumber: string | null
  startDate: string
  endDate: string | null
  termMonths: number
  cutoffDay: number
  status: ContractStatus
  tenant: ContractPerson | null
  coDebtors: ContractPerson[]
  preserved: LeasePreservedFields
  latestGeneration: { id: number, createdAt: string, filesAvailable: boolean } | null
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
  /** Solo al corregir: lo que el PUT reescribe y el formulario no muestra. */
  preserved: LeasePreservedFields | null
  /**
   * Solo al corregir: inicio, plazo y fin guardados. Si el fin no sigue la
   * regla (importados), se conserva mientras no cambien inicio ni plazo.
   */
  storedPeriod: { startDate: string, termMonths: number, endDate: string | null } | null
}

// ---------------------------------------------------------------------------
// Ficha completa (GET /staff/contracts/{id}/overview), solo lectura
// ---------------------------------------------------------------------------

/** Tercero con todos sus datos guardados (lookup, PATCH y ficha). */
export interface ContractPersonFull extends ContractPerson {
  legalRepresentativeId: number | null
  /** Retencion sobre la comision, en puntos (8.5 = 8,5 %). */
  withholdingPct: number | null
  address: string | null
  city: string | null
  notes: string | null
  isActive: boolean
}

export interface RentChange {
  effectiveFrom: string
  amount: number
  notes: string | null
}

/** Campos comunes al contrato de arrendatario y al de propietario. */
interface OverviewContractBase {
  id: number
  cto: string
  arrendasoftCode: string | null
  startDate: string
  endDate: string | null
  termMonths: number
  status: ContractStatus
  /** Fin del periodo en curso (tras las renovaciones). null si esta terminado. */
  currentPeriodEnd: string | null
  daysToPeriodEnd: number | null
  endingNoticeOn: string | null
  terminatedOn: string | null
  advisorName: string | null
  notes: string | null
  createdAt: string
  updatedAt: string | null
  rentHistory: RentChange[]
}

export interface OverviewLease extends OverviewContractBase {
  residentialComplexName: string | null
  /** Nombre original de la unidad cuando el conjunto es TEMPORAL o no hay conjunto. */
  unitName: string | null
  apartment: string
  address: string | null
  city: string | null
  parking: string | null
  storageRoom: string | null
  propertyTypeName: string | null
  wasiPropertyId: number | null
  epmContractNumber: string | null
  rentAmount: number
  cutoffDay: number
  insurer: string
  insuranceStudyNumber: string | null
  securityDepositAmount: number | null
  securityDepositReturnedOn: string | null
  createdByName: string | null
  /** Tiene al menos una generacion de documentos. */
  hasDocuments: boolean
  /** null en importados sin arrendatario. */
  tenant: ContractPersonFull | null
  /** Vacio en los importados del Excel. */
  coDebtors: ContractPersonFull[]
}

export type OwnerPartyRole = 'owner' | 'attorney'

export interface OwnerParty extends ContractPersonFull {
  role: OwnerPartyRole
}

export interface OwnerPayee {
  bankAccountId: number
  bank: string
  accountType: string
  /** Texto: puede empezar por cero. */
  accountNumber: string
  /** En puntos (50 = 50 %). */
  sharePct: number
  holderName: string
  holderIdType: string | null
  holderIdNumber: string | null
}

/** -1 descuenta del giro; 1 suma. */
export type AdjustmentDirection = -1 | 1

/** Descuento fijo mensual. Los periodos son el dia 1 del mes. */
export interface RecurringAdjustment {
  id: number
  concept: string
  direction: AdjustmentDirection
  description: string | null
  amount: number
  firstPeriod: string
  /** null: sin fin. */
  lastPeriod: string | null
  notes: string | null
  /** Con fecha: anulado. */
  cancelledAt: string | null
}

/** Novedad, en una o varias cuotas. */
export interface OwnerAdjustment {
  id: number
  concept: string
  direction: AdjustmentDirection
  description: string | null
  totalAmount: number
  installments: number
  installmentsApplied: number
  firstPeriod: string
  notes: string | null
  cancelledAt: string | null
}

export type PayoutStatus = 'draft' | 'closed' | 'paid'

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  draft: 'Borrador',
  closed: 'Cerrado',
  paid: 'Pagado',
}

export interface OwnerPayout {
  id: number
  period: string
  status: PayoutStatus
  netAmount: number | null
  closedAt: string | null
  paidAt: string | null
}

export interface OverviewOwner extends OverviewContractBase {
  ownerRentAmount: number
  /** En puntos (8.5 = 8,5 %). */
  commissionPct: number
  paymentDay: number | null
  /** Exento de 4×1000. */
  gmfExempt: boolean
  parties: OwnerParty[]
  payees: OwnerPayee[]
  recurringAdjustments: RecurringAdjustment[]
  adjustments: OwnerAdjustment[]
  payouts: OwnerPayout[]
}

/**
 * Trae datos personales y cuentas bancarias: vive solo en la pagina (sin
 * store ni almacenamiento del navegador) y no se escribe en consola.
 */
export interface ContractOverview {
  lease: OverviewLease
  /** Contrato de propietario con el mismo CTO; null si no hay. */
  owner: OverviewOwner | null
}
