import type { ContractSide, OverviewContractBase, OverviewLease, OverviewOwner, TermsDraft } from '~/types/contract'
import { bogotaDate, cleanSpaces, parseDigits, parseInteger, parsePct, pctInput } from './format'
import { changedFields } from './property'
import { isIsoDate, validateMonthDay, validatePercent, validateRent, validateSuffix, validateTerm } from './rules'

// Condiciones de un lado en edicion (PATCH …/lease y …/owner): solo se envia
// lo que cambio.

/** El primer tercero de cada lado: la retencion es suya. */
function withholdingOf(c: OverviewLease | OverviewOwner): number {
  if ('parties' in c) return c.parties.find(p => p.role === 'owner')?.withholdingPct ?? 0
  return c.tenant?.withholdingPct ?? 0
}

export function termsDraft(c: OverviewLease | OverviewOwner): TermsDraft {
  const owner = 'parties' in c ? c : null
  const lease = 'parties' in c ? null : c
  return {
    suffix: c.contractSuffix,
    rent: String(owner?.ownerRentAmount ?? lease?.rentAmount ?? ''),
    day: String(owner?.paymentDay ?? lease?.cutoffDay ?? ''),
    startDate: c.startDate,
    termMonths: String(c.termMonths),
    endDate: c.endDate ?? '',
    withholdingPct: pctInput(withholdingOf(c)),
    advisorUserId: c.advisorUserId ? String(c.advisorUserId) : '',
    notes: c.notes ?? '',
    insurer: lease?.insurer ?? '',
    insuranceStudyNumber: lease?.insuranceStudyNumber ?? '',
    depositAmount: lease?.securityDepositAmount ? String(lease.securityDepositAmount) : '',
    depositReturnedOn: lease?.securityDepositReturnedOn ?? '',
    commissionPct: pctInput(owner?.commissionPct ?? null),
    gmfExempt: owner?.gmfExempt ?? false,
  }
}

/**
 * El canon vigente salio de una renovacion: la API no deja corregirlo
 * (rent_from_renewal). Misma regla que sync_rent.
 */
export function rentFromRenewal(c: OverviewContractBase): boolean {
  const history = [...c.rentHistory].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  const current = history.filter(r => r.effectiveFrom <= bogotaDate()).at(-1) ?? history[0]
  return !!current && c.renewals.some(r => !r.cancelledAt && r.periodStart === current.effectiveFrom)
}

function allErrors(d: TermsDraft, side: ContractSide): Record<string, string> {
  const errors: Record<string, string> = {}
  const check = (key: string, msg: string | null) => { if (msg) errors[key] = msg }
  check('contract_suffix', validateSuffix(d.suffix))
  check(side === 'owner' ? 'owner_rent_amount' : 'rent_amount', validateRent(d.rent))
  check(side === 'owner' ? 'payment_day' : 'cutoff_day', validateMonthDay(d.day))
  if (!isIsoDate(d.startDate)) errors.start_date = 'La fecha de inicio es obligatoria'
  check('term_months', validateTerm(d.termMonths))
  if (!isIsoDate(d.endDate)) errors.end_date = 'La fecha de fin es obligatoria'
  else if (d.endDate < d.startDate) errors.end_date = 'No puede ser anterior al inicio'
  check('withholding_pct', validatePercent(d.withholdingPct))
  if (side === 'owner') {
    check('commission_pct', validatePercent(d.commissionPct))
  } else {
    if (!cleanSpaces(d.insurer)) errors.insurer = 'La aseguradora es obligatoria'
  }
  return errors
}

function payload(d: TermsDraft, side: ContractSide): Record<string, unknown> {
  const common = {
    contract_suffix: d.suffix.trim().toUpperCase(),
    start_date: d.startDate,
    term_months: parseInteger(d.termMonths),
    end_date: d.endDate,
    withholding_pct: parsePct(d.withholdingPct),
    advisor_user_id: parseInteger(d.advisorUserId),
    notes: d.notes.trim() || null,
  }
  return side === 'owner'
    ? {
        ...common,
        owner_rent_amount: parseDigits(d.rent),
        payment_day: parseInteger(d.day),
        commission_pct: parsePct(d.commissionPct),
        gmf_exempt: d.gmfExempt,
      }
    : {
        ...common,
        rent_amount: parseDigits(d.rent),
        cutoff_day: parseInteger(d.day),
        insurer: cleanSpaces(d.insurer).toUpperCase(),
        insurance_study_number: d.insuranceStudyNumber.trim() || null,
        security_deposit_amount: parseDigits(d.depositAmount) || null,
        security_deposit_returned_on: d.depositReturnedOn || null,
      }
}

/** Lo que cambio, con los nombres de la API. */
export function termsChanges(before: TermsDraft, after: TermsDraft, side: ContractSide): Record<string, unknown> {
  return changedFields(payload(before, side), payload(after, side))
}

/**
 * Solo revisa lo que cambio: un importado puede traer datos fuera de las reglas
 * de hoy y eso no debe impedir corregir los demas.
 */
export function validateTerms(before: TermsDraft, after: TermsDraft, side: ContractSide): Record<string, string> {
  const changes = termsChanges(before, after, side)
  return Object.fromEntries(Object.entries(allErrors(after, side))
    .filter(([key]) => key in changes || (key === 'end_date' && 'start_date' in changes)))
}
