import type {
  AdjustmentDirection,
  ContractGeneration,
  ContractSide,
  ContractOverview,
  ContractProperty,
  ContractRenewal,
  ContractStatus,
  LeaseDocument,
  LeaseDocumentsResult,
  LeasePayment,
  NextRenewal,
  OverviewContractBase,
  OverviewLease,
  OverviewOwner,
  OwnerAdjustment,
  OwnerLeaseRef,
  OwnerParty,
  OwnerPayee,
  OwnerPayout,
  PaymentHold,
  PayoutCalculation,
  PayoutStatus,
  RecurringAdjustment,
  RentChange,
} from '~/types/contract'
import { normalizePersonFull } from './people'
import { list, numOrNull, str } from './raw'

function normalizeDocument(raw: any): LeaseDocument {
  return {
    kind: raw.kind === 'cover_letter' ? 'cover_letter' : 'contract',
    format: raw.format === 'pdf' ? 'pdf' : 'docx',
    filename: String(raw.filename ?? ''),
    url: String(raw.url ?? ''),
    urlExpiresAt: raw.url_expires_at ?? null,
  }
}

const DOCUMENT_ORDER = ['contract:pdf', 'contract:docx', 'cover_letter:pdf', 'cover_letter:docx']

export function normalizeDocumentsResult(raw: any): LeaseDocumentsResult {
  const documents: LeaseDocument[] = Array.isArray(raw.documents) ? raw.documents.map(normalizeDocument) : []
  documents.sort((a, b) => DOCUMENT_ORDER.indexOf(`${a.kind}:${a.format}`) - DOCUMENT_ORDER.indexOf(`${b.kind}:${b.format}`))
  return {
    contractId: Number(raw.contract_id),
    generationId: Number(raw.generation_id),
    expiresAt: raw.expires_at ?? null,
    documents,
    warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w: unknown) => typeof w === 'string' && w) : [],
    regenerated: raw.regenerated === true,
  }
}

export const DOCUMENT_KIND_LABELS: Record<LeaseDocument['kind'], string> = {
  contract: 'Contrato de arrendamiento',
  cover_letter: 'Carta de presentación',
}

/** El contrato del propietario es de administracion; el del arrendatario, de arrendamiento. */
export function documentKindLabel(kind: LeaseDocument['kind'], side: ContractSide = 'lease'): string {
  return kind === 'contract' && side === 'owner' ? 'Contrato de administración' : DOCUMENT_KIND_LABELS[kind]
}

export function normalizeProperty(raw: any): ContractProperty {
  return {
    id: Number(raw.id),
    residentialComplexId: Number(raw.residential_complex_id),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    addressOverride: str(raw.address_override),
    parking: str(raw.parking),
    storageRoom: str(raw.storage_room),
  }
}

export function toStatus(v: unknown): ContractStatus {
  return v === 'pending' || v === 'auto_renewal' || v === 'ending' || v === 'terminated' ? v : 'active'
}

function normalizeGeneration(g: any): ContractGeneration | null {
  return g
    ? { id: Number(g.id), createdAt: String(g.created_at ?? ''), filesAvailable: g.files_available === true }
    : null
}

/** Colores del estado (listado y ficha). */
export const CONTRACT_STATUS_CLASSES: Record<ContractStatus, string> = {
  pending: 'bg-harbor-blue/15 text-harbor-blue-dark',
  active: 'bg-emerald-100 text-emerald-800',
  auto_renewal: 'bg-amber-100 text-amber-800',
  ending: 'bg-orange-100 text-orange-800',
  terminated: 'bg-harbor-surface-gray text-harbor-black/60',
}

function toDirection(v: unknown): AdjustmentDirection {
  return Number(v) === 1 ? 1 : -1
}

function normalizeRentChange(r: any): RentChange {
  return { effectiveFrom: String(r.effective_from ?? ''), amount: Number(r.amount) || 0, notes: str(r.notes) }
}

function normalizeRenewal(r: any): ContractRenewal {
  return {
    id: Number(r.id),
    periodStart: String(r.period_start ?? ''),
    periodEnd: String(r.period_end ?? ''),
    months: Number(r.months) || 0,
    previousEndDate: String(r.previous_end_date ?? ''),
    increaseMode: r.increase_mode === 'ipc' ? 'ipc' : 'manual',
    increasePct: Number(r.increase_pct) || 0,
    indexYear: numOrNull(r.index_year),
    previousRent: Number(r.previous_rent) || 0,
    rentAmount: Number(r.rent_amount) || 0,
    notes: str(r.notes),
    createdByName: str(r.created_by_name),
    createdAt: String(r.created_at ?? ''),
    cancelledAt: str(r.cancelled_at),
  }
}

function normalizeNextRenewal(r: any): NextRenewal {
  return {
    startDate: String(r.start_date ?? ''),
    months: Number(r.months) || 12,
    endDate: String(r.end_date ?? ''),
    baseRentAmount: Number(r.base_rent_amount) || 0,
    indexYear: Number(r.index_year),
    indexPct: numOrNull(r.index_pct),
  }
}

function overviewBase(raw: any): OverviewContractBase {
  return {
    id: Number(raw.id),
    cto: String(raw.cto ?? ''),
    contractNumber: String(raw.contract_number ?? ''),
    contractSuffix: String(raw.contract_suffix ?? ''),
    propertyId: Number(raw.property_id),
    residentialComplexId: numOrNull(raw.residential_complex_id),
    residentialComplexName: str(raw.residential_complex_name),
    unitName: str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    address: str(raw.address),
    city: str(raw.city),
    arrendasoftCode: str(raw.arrendasoft_code),
    startDate: String(raw.start_date ?? ''),
    endDate: str(raw.end_date),
    termMonths: Number(raw.term_months) || 0,
    status: toStatus(raw.status),
    currentPeriodEnd: str(raw.current_period_end),
    daysToPeriodEnd: numOrNull(raw.days_to_period_end),
    endingNoticeOn: str(raw.ending_notice_on),
    terminatedOn: str(raw.terminated_on),
    advisorUserId: numOrNull(raw.advisor_user_id),
    advisorName: str(raw.advisor_name),
    notes: str(raw.notes),
    createdAt: String(raw.created_at ?? ''),
    updatedAt: str(raw.updated_at),
    rentHistory: list(raw.rent_history, normalizeRentChange),
    renewals: list(raw.renewals, normalizeRenewal),
    nextRenewal: raw.next_renewal ? normalizeNextRenewal(raw.next_renewal) : null,
    recurringAdjustments: list(raw.recurring_adjustments, normalizeRecurring),
    latestGeneration: normalizeGeneration(raw.latest_generation),
  }
}

function normalizeLeasePayment(r: any): LeasePayment {
  return {
    period: String(r.period ?? ''),
    rentAmount: Number(r.rent_amount) || 0,
    withholdingPct: Number(r.withholding_pct) || 0,
    withholdingAmount: Number(r.withholding_amount) || 0,
    adjustmentsAmount: Number(r.adjustments_amount) || 0,
    netAmount: Number(r.net_amount) || 0,
  }
}

function normalizeOverviewLease(raw: any): OverviewLease {
  return {
    ...overviewBase(raw),
    ownerContractId: numOrNull(raw.owner_contract_id),
    rentAmount: Number(raw.rent_amount) || 0,
    cutoffDay: Number(raw.cutoff_day) || 0,
    insurer: String(raw.insurer ?? ''),
    insuranceStudyNumber: str(raw.insurance_study_number),
    securityDepositAmount: numOrNull(raw.security_deposit_amount),
    securityDepositReturnedOn: str(raw.security_deposit_returned_on),
    createdByName: str(raw.created_by_name),
    payment: raw.payment ? normalizeLeasePayment(raw.payment) : null,
    tenant: raw.tenant ? normalizePersonFull(raw.tenant) : null,
    coDebtors: list(raw.co_debtors, normalizePersonFull),
  }
}

function normalizeOwnerParty(r: any): OwnerParty {
  return { ...normalizePersonFull(r), role: r.role === 'attorney' ? 'attorney' : 'owner' }
}

function normalizePayee(r: any): OwnerPayee {
  return {
    bankAccountId: Number(r.bank_account_id),
    bank: String(r.bank ?? ''),
    accountType: String(r.account_type ?? ''),
    // Texto: puede empezar por cero
    accountNumber: String(r.account_number ?? ''),
    sharePct: Number(r.share_pct) || 0,
    holderId: Number(r.holder_id),
    holderName: String(r.holder_name ?? ''),
    holderIdType: str(r.holder_id_type),
    holderIdNumber: str(r.holder_id_number),
  }
}

export function normalizeRecurring(r: any): RecurringAdjustment {
  return {
    id: Number(r.id),
    conceptId: Number(r.concept_id),
    concept: String(r.concept ?? ''),
    direction: toDirection(r.direction),
    description: str(r.description),
    amount: Number(r.amount) || 0,
    firstPeriod: String(r.first_period ?? ''),
    lastPeriod: str(r.last_period),
    months: numOrNull(r.months),
    notes: str(r.notes),
    cancelledAt: str(r.cancelled_at),
  }
}

function normalizeAdjustment(r: any): OwnerAdjustment {
  return {
    id: Number(r.id),
    concept: String(r.concept ?? ''),
    direction: toDirection(r.direction),
    description: str(r.description),
    totalAmount: Number(r.total_amount) || 0,
    installments: Number(r.installments) || 1,
    installmentsApplied: Number(r.installments_applied) || 0,
    firstPeriod: String(r.first_period ?? ''),
    notes: str(r.notes),
    cancelledAt: str(r.cancelled_at),
  }
}

function toPayoutStatus(v: unknown): PayoutStatus {
  return v === 'closed' || v === 'paid' || v === 'cancelled' ? v : 'draft'
}

export function normalizePayout(r: any): OwnerPayout {
  return {
    id: Number(r.id),
    period: String(r.period ?? ''),
    status: toPayoutStatus(r.status),
    netAmount: numOrNull(r.net_amount),
    paidAmount: numOrNull(r.paid_amount),
    paidOn: str(r.paid_on),
    paidByName: str(r.paid_by_name),
    notes: str(r.notes),
    closedAt: str(r.closed_at),
    paidAt: str(r.paid_at),
    cancelledAt: str(r.cancelled_at),
  }
}

export function normalizeStringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x) : []
}

/** owner.payout de la ficha y GET /staff/contracts/{id}/payout. */
export function normalizePayoutCalculation(r: any): PayoutCalculation {
  return {
    period: String(r.period ?? ''),
    rentAmount: Number(r.rent_amount) || 0,
    commissionAmount: Number(r.commission_amount) || 0,
    commissionVatAmount: Number(r.commission_vat_amount) || 0,
    gmfAmount: Number(r.gmf_amount) || 0,
    withholdingPct: Number(r.withholding_pct) || 0,
    withholdingAmount: Number(r.withholding_amount) || 0,
    recurringAmount: Number(r.recurring_amount) || 0,
    regularNetAmount: Number(r.regular_net_amount) || 0,
    adjustmentsAmount: Number(r.adjustments_amount) || 0,
    netAmount: Number(r.net_amount) || 0,
    paid: r.paid ? normalizePayout(r.paid) : null,
    warnings: normalizeStringList(r.warnings),
  }
}

function normalizePaymentHold(r: any): PaymentHold {
  return {
    id: Number(r.id),
    reason: String(r.reason ?? ''),
    placedAt: String(r.placed_at ?? ''),
    placedByName: str(r.placed_by_name),
    releasedAt: str(r.released_at),
    releasedByName: str(r.released_by_name),
    releaseNotes: str(r.release_notes),
  }
}

function normalizeLeaseRef(r: any): OwnerLeaseRef {
  return {
    id: Number(r.id),
    cto: String(r.cto ?? ''),
    startDate: String(r.start_date ?? ''),
    endDate: str(r.end_date),
    status: toStatus(r.status),
    terminatedOn: str(r.terminated_on),
  }
}

/** Lado propietario de la ficha; tambien lo responden POST y PATCH …/owner. */
export function normalizeOverviewOwner(raw: any): OverviewOwner {
  return {
    ...overviewBase(raw),
    ownerRentAmount: Number(raw.owner_rent_amount) || 0,
    commissionPct: Number(raw.commission_pct) || 0,
    paymentDay: numOrNull(raw.payment_day),
    gmfExempt: raw.gmf_exempt === true,
    parties: list(raw.parties, normalizeOwnerParty),
    payees: list(raw.payees, normalizePayee),
    adjustments: list(raw.adjustments, normalizeAdjustment),
    payouts: list(raw.payouts, normalizePayout),
    lastPayout: raw.last_payout ? normalizePayout(raw.last_payout) : null,
    payout: raw.payout ? normalizePayoutCalculation(raw.payout) : null,
    paymentHold: raw.payment_hold ? normalizePaymentHold(raw.payment_hold) : null,
    paymentHolds: list(raw.payment_holds, normalizePaymentHold),
    leases: list(raw.leases, normalizeLeaseRef),
  }
}

/** El lado que no existe viene en null. */
export function normalizeOverview(raw: any): ContractOverview {
  return {
    lease: raw?.lease ? normalizeOverviewLease(raw.lease) : null,
    owner: raw?.owner ? normalizeOverviewOwner(raw.owner) : null,
  }
}
