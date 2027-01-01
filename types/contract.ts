// Contratos de arrendamiento generados por la API propia (inmobarco-api,
// app/contracts). La API valida, guarda terceros e inmueble, rellena las
// plantillas, convierte a PDF y sube a R2. Harbor captura los datos, precarga
// lo guardado y muestra las descargas.

/** Admin y manager. La API responde 403 a cualquier otro rol. */
export const CONTRACT_ROLES = ['admin', 'manager']

export const CONTRACT_ID_TYPES = ['CC', 'CE', 'TI', 'NIT', 'PA', 'PPT'] as const
export type ContractIdType = typeof CONTRACT_ID_TYPES[number]

export type PersonKind = 'natural' | 'legal'

/** Dia de pago de un arrendatario nuevo. Al editar se acepta de 1 a 31 (importados). */
export const CONTRACT_CUTOFF_DAYS = [10, 20, 30] as const
export const CUTOFF_DAY_MIN = 1
export const CUTOFF_DAY_MAX = 31

export const RENT_MIN = 300_000
export const RENT_MAX = 50_000_000
export const TERM_MIN = 1
export const TERM_MAX = 60
export const MAX_CO_DEBTORS = 3
/** Un contrato nuevo lleva al menos un codeudor; al editar pueden quedar 0. */
export const MIN_CO_DEBTORS_NEW = 1
/** La API avisa (sin bloquear) si el inicio esta a mas de estos dias de hoy. */
export const START_WARN_DAYS = 60
/** Tamaño de pagina del listado. Sin total: "Cargar mas" mientras venga llena. */
export const CONTRACTS_PAGE_SIZE = 50

// ---------------------------------------------------------------------------
// Cuerpo del POST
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
  /** Solo propietarios y apoderado. Vacios no se envian: la API conserva lo guardado. */
  id_issue_place?: string
  address?: string
  city?: string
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
  /** Lugar de expedicion del documento. Se imprime en el contrato de propietario. */
  idIssuePlace: string | null
  /** Direccion de notificacion (propietarios y apoderado). */
  address: string | null
  city: string | null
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

export type ContractSide = 'lease' | 'owner'

export const CONTRACT_SIDE_LABELS: Record<ContractSide, string> = {
  lease: 'Arrendatario',
  owner: 'Propietario',
}

/** Contrato del otro lado con el mismo numero, sin conectar. */
export interface PartialMatch {
  id: number
  cto: string
  sameProperty: boolean
}

/**
 * Fila de GET /staff/contracts (cada arrendatario con su propietario, y los
 * propietarios que hoy no tienen arrendatario) o de /staff/contracts/partial.
 * De las personas solo trae el nombre.
 */
export interface ContractListItem {
  id: number
  /** De que lado es el contrato de esta fila. */
  side: ContractSide
  cto: string
  residentialComplexName: string | null
  apartment: string
  startDate: string
  status: ContractStatus
  terminatedOn: string | null
  /** El primero, si hay varios. */
  ownerName: string | null
  ownerPaymentDay: number | null
  tenantName: string | null
  cutoffDay: number | null
  /** Lado que falta en un contrato vigente; null si esta completo. */
  missing: ContractSide | null
  /** Motivo de "No pagar" del propietario, o null. */
  paymentHold: string | null
  createdByName: string | null
  createdAt: string
  hasDocuments: boolean
  filesAvailable: boolean
  /** Solo en la consulta de parciales. */
  match: PartialMatch | null
}

export interface ContractListFilters {
  /** CTO con sufijo, empieza por. */
  contractNumber: string
  unit: string
  apartment: string
  /** number: lo entrega un <input type="number"> con v-model. */
  ownerPaymentDay: string | number
  cutoffDay: string | number
  /** Fecha de inicio del contrato. */
  startFrom: string
  startTo: string
  /** Fecha en que se elaboro en Harbor. */
  createdFrom: string
  createdTo: string
  onlyPartial: boolean
  onHold: boolean
}

/** Un elemento de detail.persons en el 409 person_name_mismatch. */
export interface NameConflict {
  role: 'tenant' | 'co_debtor' | 'owner' | 'attorney'
  /** Posicion en su lista, desde 1. */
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
  /** Solo se muestran en propietarios y apoderado. */
  idIssuePlace: string
  address: string
  city: string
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
  withholdingPct: string
  advisorUserId: string
  arrendasoftCode: string
  notes: string
}

// ---------------------------------------------------------------------------
// Ficha completa (GET /staff/contracts/{id}/overview)
// ---------------------------------------------------------------------------

/** Tercero con todos sus datos guardados (lookup, PATCH y ficha). */
export interface ContractPersonFull extends ContractPerson {
  legalRepresentativeId: number | null
  /** Retencion sobre la comision, en puntos (8.5 = 8,5 %). */
  withholdingPct: number | null
  notes: string | null
  isActive: boolean
}

/** Ultima generacion de documentos de un lado. */
export interface ContractGeneration {
  id: number
  createdAt: string
  filesAvailable: boolean
}

export interface RentChange {
  effectiveFrom: string
  amount: number
  notes: string | null
}

export type IncreaseMode = 'ipc' | 'manual'

/** Renovacion registrada: extiende el fin y agrega un canon. */
export interface ContractRenewal {
  id: number
  periodStart: string
  periodEnd: string
  months: number
  previousEndDate: string
  increaseMode: IncreaseMode
  increasePct: number
  indexYear: number | null
  previousRent: number
  rentAmount: number
  notes: string | null
  createdByName: string | null
  createdAt: string
  cancelledAt: string | null
}

/** Lo que la API propone al renovar. */
export interface NextRenewal {
  startDate: string
  months: number
  endDate: string
  baseRentAmount: number
  indexYear: number
  /** null: el IPC de ese año no se ha registrado. */
  indexPct: number | null
}

/** Campos comunes al contrato de arrendatario y al de propietario. */
export interface OverviewContractBase {
  id: number
  cto: string
  /** El numero es el mismo en los dos lados; el sufijo es de cada uno. */
  contractNumber: string
  contractSuffix: string
  propertyId: number
  residentialComplexId: number | null
  residentialComplexName: string | null
  /** Nombre original de la unidad cuando el conjunto es TEMPORAL o no hay conjunto. */
  unitName: string | null
  apartment: string
  address: string | null
  city: string | null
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
  advisorUserId: number | null
  advisorName: string | null
  notes: string | null
  createdAt: string
  updatedAt: string | null
  rentHistory: RentChange[]
  renewals: ContractRenewal[]
  /** null si el contrato tiene fecha de terminacion. */
  nextRenewal: NextRenewal | null
  recurringAdjustments: RecurringAdjustment[]
  /** Ultima generacion de documentos, o null. */
  latestGeneration: ContractGeneration | null
}

/** Lo que paga el arrendatario este mes, calculado por la API. */
export interface LeasePayment {
  period: string
  rentAmount: number
  withholdingPct: number
  withholdingAmount: number
  /** Descuentos y cobros del mes, con signo. */
  adjustmentsAmount: number
  netAmount: number
}

export interface OverviewLease extends OverviewContractBase {
  ownerContractId: number | null
  rentAmount: number
  cutoffDay: number
  insurer: string
  insuranceStudyNumber: string | null
  securityDepositAmount: number | null
  securityDepositReturnedOn: string | null
  createdByName: string | null
  payment: LeasePayment | null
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
  holderId: number
  holderName: string
  holderIdType: string | null
  holderIdNumber: string | null
}

/** -1 descuenta del giro; 1 suma. */
export type AdjustmentDirection = -1 | 1

/** Descuento o cobro mensual de un lado. Los periodos son el dia 1 del mes. */
export interface RecurringAdjustment {
  id: number
  conceptId: number
  concept: string
  direction: AdjustmentDirection
  description: string | null
  amount: number
  firstPeriod: string
  /** null: sin fin. */
  lastPeriod: string | null
  /** Cuantos meses dura; null: sin fin. */
  months: number | null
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

export type PayoutStatus = 'draft' | 'closed' | 'paid' | 'cancelled'

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  draft: 'Borrador',
  closed: 'Cerrado',
  paid: 'Pagado',
  cancelled: 'Anulado',
}

export interface OwnerPayout {
  id: number
  period: string
  status: PayoutStatus
  /** Lo calculado al marcarlo pagado. */
  netAmount: number | null
  /** Lo que se giro. */
  paidAmount: number | null
  paidOn: string | null
  paidByName: string | null
  notes: string | null
  closedAt: string | null
  paidAt: string | null
  cancelledAt: string | null
}

/** Giro de un mes, calculado por la API. Los valores ya vienen redondeados. */
export interface PayoutCalculation {
  period: string
  rentAmount: number
  /** Comision, IVA y 4x1000 restan; la retencion suma. */
  commissionAmount: number
  commissionVatAmount: number
  gmfAmount: number
  withholdingPct: number
  withholdingAmount: number
  /** Descuentos fijos vigentes, con signo. */
  recurringAmount: number
  regularNetAmount: number
  /** Novedades pendientes hasta este mes, con signo. */
  adjustmentsAmount: number
  netAmount: number
  /** El registro, si ese mes ya se marco pagado. */
  paid: OwnerPayout | null
  /** Solo en GET …/payout. */
  warnings: string[]
}

/** Marca "No pagar" del contrato de propietario. */
export interface PaymentHold {
  id: number
  reason: string
  placedAt: string
  placedByName: string | null
  releasedAt: string | null
  releasedByName: string | null
  releaseNotes: string | null
}

/** Arrendatario que ha tenido un contrato de propietario. */
export interface OwnerLeaseRef {
  id: number
  cto: string
  startDate: string
  endDate: string | null
  status: ContractStatus
  terminatedOn: string | null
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
  adjustments: OwnerAdjustment[]
  payouts: OwnerPayout[]
  lastPayout: OwnerPayout | null
  /** Giro calculado del mes en curso. */
  payout: PayoutCalculation | null
  paymentHold: PaymentHold | null
  paymentHolds: PaymentHold[]
  leases: OwnerLeaseRef[]
}

/**
 * Trae datos personales y cuentas bancarias: vive solo en la pagina (sin
 * store ni almacenamiento del navegador) y no se escribe en consola.
 */
export interface ContractOverview {
  /** null: el propietario no ha tenido arrendatario. */
  lease: OverviewLease | null
  /** Contrato de propietario conectado; null si no hay. */
  owner: OverviewOwner | null
}

// ---------------------------------------------------------------------------
// Inmuebles, cuentas y contrato de propietario
// ---------------------------------------------------------------------------

export interface ContractRef {
  id: number
  cto: string
  side: ContractSide
  terminatedOn: string | null
}

/** Inmueble con los contratos que lo usan (GET /staff/properties). */
export interface PropertyRecord {
  id: number
  residentialComplexId: number | null
  residentialComplexName: string | null
  unitName: string | null
  apartment: string
  address: string | null
  city: string | null
  parking: string | null
  storageRoom: string | null
  epmContractNumber: string | null
  propertyTypeId: number | null
  propertyTypeName: string | null
  wasiPropertyId: number | null
  contracts: ContractRef[]
}

export type AccountType = 'ahorros' | 'corriente'

export const ACCOUNT_TYPE_LABELS: Record<string, string> = { ahorros: 'Ahorros', corriente: 'Corriente' }

/** Cuenta de un tercero y los contratos que giran a ella. */
export interface BankAccount {
  id: number
  personId: number
  bank: string
  accountType: string
  /** Texto: puede empezar por cero. */
  accountNumber: string
  contracts: { id: number, cto: string, sharePct: number }[]
}

export interface SelectOption {
  value: string
  label: string
}

export const MAX_OWNERS = 10

/** Datos de un inmueble en edicion. Sin conjunto: unitName, address y city. */
export interface PropertyDraft {
  hasComplex: boolean
  residentialComplexId: string
  unitName: string
  address: string
  city: string
  apartment: string
  parking: string
  storageRoom: string
  epmContractNumber: string
  propertyTypeId: string
  wasiPropertyId: string
}

/** Cuenta a la que se gira: una registrada o una nueva del propietario elegido. */
export interface PayeeDraft {
  localId: string
  /** localId del propietario titular. */
  ownerLocalId: string
  /** Id de una cuenta registrada; vacio: cuenta nueva. */
  bankAccountId: string
  bank: string
  accountType: AccountType
  accountNumber: string
  sharePct: string
}

/** De donde sale el inmueble del contrato de propietario. */
export type OwnerPropertySource = 'lease' | 'existing' | 'new'

export interface OwnerContractDraft {
  contractNumber: string
  contractSuffix: string
  source: OwnerPropertySource
  propertyId: number | null
  property: PropertyDraft
  owners: LeasePersonDraft[]
  /** Apoderado opcional; null: sin apoderado. */
  attorney: LeasePersonDraft | null
  ownerRentAmount: string
  commissionPct: string
  paymentDay: string
  gmfExempt: boolean
  withholdingPct: string
  startDate: string
  termMonths: string
  advisorUserId: string
  arrendasoftCode: string
  notes: string
  payees: PayeeDraft[]
}

// ---------------------------------------------------------------------------
// Operaciones
// ---------------------------------------------------------------------------

export interface AdjustmentConcept {
  id: number
  name: string
  direction: AdjustmentDirection
}

/** Meses que puede durar un descuento con fin. */
export const ADJUSTMENT_MAX_MONTHS = 120

/** IPC de un año: se aplica en las renovaciones que empiezan en appliesToYear. */
export interface IndexRate {
  year: number
  appliesToYear: number
  pct: number
  notes: string | null
  updatedAt: string | null
  updatedByName: string | null
}

/** Renovacion de un lado en edicion. */
export interface RenewalDraft {
  side: ContractSide
  enabled: boolean
  startDate: string
  months: string
  mode: IncreaseMode
  pct: string
  rent: string
  /** El canon se escribio a mano: manda sobre el porcentaje. */
  rentTyped: boolean
  notes: string
}

export type PartyRole = 'tenant' | 'co_debtor' | OwnerPartyRole

export const PARTY_ROLE_LABELS: Record<PartyRole, string> = {
  tenant: 'Arrendatario',
  co_debtor: 'Codeudor',
  owner: 'Propietario',
  attorney: 'Apoderado',
}

/** Contrato de un tercero, con el papel que tiene en el. */
export interface PersonContractRef extends ContractRef {
  role: PartyRole
}

/** Fila del buscador de terceros. */
export interface PersonSearchRow extends ContractPerson {
  contracts: PersonContractRef[]
}

/** Tercero con sus contratos y cuentas (GET /staff/persons/{id}). */
export interface PersonRecord extends ContractPersonFull {
  contracts: PersonContractRef[]
  accounts: BankAccount[]
}

/** Condiciones de un lado en edicion. Las ultimas son solo de un lado. */
export interface TermsDraft {
  suffix: string
  rent: string
  day: string
  startDate: string
  termMonths: string
  endDate: string
  withholdingPct: string
  advisorUserId: string
  notes: string
  insurer: string
  insuranceStudyNumber: string
  depositAmount: string
  depositReturnedOn: string
  commissionPct: string
  gmfExempt: boolean
}
