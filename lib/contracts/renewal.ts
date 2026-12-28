import type { ContractSide, IndexRate, OverviewContractBase, RenewalDraft } from '~/types/contract'
import { parseDigits, parseInteger, parsePct } from './format'
import { isIsoDate, validateRent, validateTerm } from './rules'
import { str } from './raw'

// Renovacion. Harbor calcula el canon y la API lo verifica
// (inmobarco-api/app/contracts/renewals.py).

export function normalizeIndexRate(raw: any): IndexRate {
  return {
    year: Number(raw.year),
    appliesToYear: Number(raw.applies_to_year),
    pct: Number(raw.pct) || 0,
    notes: str(raw.notes),
    updatedAt: str(raw.updated_at),
    updatedByName: str(raw.updated_by_name),
  }
}

/** Canon con el incremento, redondeado al peso. En centesimas, para no arrastrar decimales. */
export function increasedRent(base: number, pct: number): number {
  return Math.floor((base * (10_000 + Math.round(pct * 100)) + 5_000) / 10_000)
}

/** Canon del que parte la renovacion: el vigente el dia anterior a su inicio. */
export function baseRent(c: OverviewContractBase, startDate: string): number {
  const history = [...c.rentHistory].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  const before = history.filter(r => r.effectiveFrom < startDate)
  return (before.at(-1) ?? history[0])?.amount ?? 0
}

/** IPC que corresponde a la fecha: el del año anterior. */
export function rateFor(rates: IndexRate[], startDate: string): IndexRate | null {
  return rates.find(r => r.appliesToYear === Number(startDate.slice(0, 4))) ?? null
}

export function renewalDraft(c: OverviewContractBase, side: ContractSide): RenewalDraft | null {
  const next = c.nextRenewal
  if (!next) return null
  return { side, enabled: true, startDate: next.startDate, months: String(next.months), mode: 'ipc', pct: '', rent: '', rentTyped: false, notes: '' }
}

/** Porcentaje y canon resultantes; null si aun falta un dato. */
export function renewalResult(d: RenewalDraft, base: number, rate: IndexRate | null): { pct: number | null, rent: number | null } {
  if (d.mode === 'ipc') return rate ? { pct: rate.pct, rent: increasedRent(base, rate.pct) } : { pct: null, rent: null }
  if (d.rentTyped) {
    const rent = parseDigits(d.rent)
    return { rent, pct: rent === null || !base ? null : Math.round((rent - base) * 10_000 / base) / 100 }
  }
  const pct = parsePct(d.pct)
  return { pct, rent: pct === null ? null : increasedRent(base, pct) }
}

/** Errores con las llaves del 422 de la API ("lease.start_date"…). */
export function validateRenewal(d: RenewalDraft, base: number, rate: IndexRate | null): Record<string, string> {
  const errors: Record<string, string> = {}
  const set = (field: string, msg: string | null) => { if (msg) errors[`${d.side}.${field}`] = msg }
  if (!isIsoDate(d.startDate)) set('start_date', 'La fecha es obligatoria')
  set('months', validateTerm(d.months))
  const { pct, rent } = renewalResult(d, base, rate)
  if (d.mode === 'ipc') {
    if (!rate) set('increase_mode', `Falta registrar el IPC de ${Number(d.startDate.slice(0, 4)) - 1}`)
  } else if (!d.rentTyped && pct === null) set('increase_pct', 'Escribe el porcentaje o el canon')
  if (rent !== null || d.rentTyped) set('rent_amount', validateRent(rent === null ? '' : String(rent)))
  return errors
}

export function renewalPayload(d: RenewalDraft, base: number, rate: IndexRate | null): Record<string, unknown> {
  const { pct, rent } = renewalResult(d, base, rate)
  return {
    start_date: d.startDate,
    months: parseInteger(d.months),
    increase_mode: d.mode,
    // Si se escribio el canon, el porcentaje lo calcula la API
    ...(d.mode === 'manual' && !d.rentTyped ? { increase_pct: pct } : {}),
    rent_amount: rent,
    notes: d.notes.trim() || null,
  }
}
