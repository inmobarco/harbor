import type { OverviewContractBase, OverviewOwner, PayoutCalculation } from '~/types/contract'
import { formatDateOnly, formatPct, formatPeriod } from './format'

// Textos de la ficha.

export interface OverviewField {
  label: string
  value: string
  mono?: boolean
  wide?: boolean
}

/** Linea de un calculo: valor con signo, o total. */
export interface AmountLine {
  label: string
  detail?: string | null
  amount: number
  /** base: sin signo (el canon). total: subtotal resaltado. */
  kind?: 'base' | 'total'
}

export function textOrDash(v: string | number | null | undefined): string {
  return v === null || v === undefined || v === '' ? '—' : String(v)
}

export function monthsLabel(n: number): string {
  return `${n} ${n === 1 ? 'mes' : 'meses'}`
}

/** Fin del periodo en curso con los dias que faltan. */
function periodEndLabel(end: string | null, days: number | null): string {
  if (!end || days === null) return formatDateOnly(end)
  if (days === 0) return `${formatDateOnly(end)} (hoy)`
  const n = Math.abs(days)
  const unit = n === 1 ? 'día' : 'días'
  return `${formatDateOnly(end)} (${days > 0 ? `${n === 1 ? 'falta' : 'faltan'} ${n} ${unit}` : `hace ${n} ${unit}`})`
}

/** Fechas y datos que llevan los dos lados. */
export function periodFields(c: OverviewContractBase): OverviewField[] {
  const renewed = c.renewals.some(r => !r.cancelledAt)
  return [
    { label: 'Inicio', value: formatDateOnly(c.startDate) },
    { label: 'Plazo inicial', value: monthsLabel(c.termMonths) },
    { label: renewed ? 'Fin, con renovaciones' : 'Fin', value: formatDateOnly(c.endDate) },
    { label: 'Fin del periodo en curso', value: periodEndLabel(c.currentPeriodEnd, c.daysToPeriodEnd) },
    ...(c.endingNoticeOn ? [{ label: 'Aviso de terminación', value: formatDateOnly(c.endingNoticeOn) }] : []),
    ...(c.terminatedOn ? [{ label: 'Terminación', value: formatDateOnly(c.terminatedOn) }] : []),
  ]
}

/** Desglose del giro de un mes, como lo calculo la API. */
export function payoutLines(p: PayoutCalculation, owner: Pick<OverviewOwner, 'commissionPct' | 'gmfExempt'>): AmountLine[] {
  return [
    { label: 'Canon del propietario', amount: p.rentAmount, kind: 'base' },
    { label: 'Comisión', detail: formatPct(owner.commissionPct), amount: -p.commissionAmount },
    { label: 'IVA de la comisión', amount: -p.commissionVatAmount },
    { label: '4×1000', detail: owner.gmfExempt ? 'exento' : null, amount: -p.gmfAmount },
    { label: 'Retención sobre la comisión', detail: formatPct(p.withholdingPct), amount: p.withholdingAmount },
    { label: 'Descuentos y cobros mensuales', amount: p.recurringAmount },
    { label: 'Giro regular', amount: p.regularNetAmount, kind: 'total' },
    { label: 'Novedades', amount: p.adjustmentsAmount },
    { label: `Valor a girar en ${formatPeriod(p.period)}`, amount: p.netAmount, kind: 'total' },
  ]
}
