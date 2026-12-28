import { START_WARN_DAYS } from '~/types/contract'
import type { ContractPerson } from '~/types/contract'

/** Solo los digitos: "2.300.000" y "$ 2300000" dan 2300000. Vacio da null. */
export function parseDigits(value: string): number | null {
  const digits = value.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

/** String() porque un <input type="number"> con v-model entrega numero. */
export function parseInteger(value: string | number): number | null {
  const text = String(value ?? '').trim()
  const n = Number(text)
  return text && Number.isInteger(n) ? n : null
}

export function cleanSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function parseIsoDate(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

export function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * Ultimo dia del contrato: inicio + plazo − 1 dia (20/12/2026 a 12 meses →
 * 19/12/2027). Si el dia de inicio no existe en el mes final (31/01 a 1 mes),
 * termina el ultimo dia de ese mes (28/02). Igual que formatting.lease_end.
 */
export function leaseEnd(startIso: string, months: number): string | null {
  const parts = parseIsoDate(startIso)
  if (!parts || !Number.isInteger(months) || months < 1) return null
  const [y, m, d] = parts
  const monthIndex = m - 1 + months
  const ty = y + Math.floor(monthIndex / 12)
  const tm = (monthIndex % 12) + 1
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate()
  if (d > lastDay) return toIso(ty, tm, lastDay)
  const end = new Date(Date.UTC(ty, tm - 1, d - 1))
  return toIso(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate())
}

export function todayIso(): string {
  const now = new Date()
  return toIso(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

/** Dias entre hoy y la fecha (positivo si es futura). */
export function daysFromToday(iso: string): number | null {
  const a = parseIsoDate(iso)
  const b = parseIsoDate(todayIso())
  if (!a || !b) return null
  return Math.round((Date.UTC(a[0], a[1] - 1, a[2]) - Date.UTC(b[0], b[1] - 1, b[2])) / 86_400_000)
}

/** Igual que la API: avisa si el inicio esta a mas de 60 dias de hoy, antes o despues. */
export function startDateWarning(iso: string): string | null {
  const days = daysFromToday(iso)
  if (days === null || Math.abs(days) <= START_WARN_DAYS) return null
  return days > 0
    ? `La fecha de inicio está a ${days} días de hoy (más de ${START_WARN_DAYS}). Revísala antes de elaborar.`
    : `La fecha de inicio fue hace ${-days} días (más de ${START_WARN_DAYS}). Revísala antes de elaborar.`
}

const dateFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const dateTimeFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

/** "2026-12-20" → "20 dic 2026", sin correrse un dia por la zona horaria. */
export function formatDateOnly(iso: string | null): string {
  const p = iso ? parseIsoDate(iso.slice(0, 10)) : null
  return p ? dateFormat.format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))) : '—'
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : dateTimeFormat.format(d)
}

const copFormat = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })

export function formatCop(value: number): string {
  return copFormat.format(value)
}

const pctFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

/** Porcentaje que la API manda en puntos: 8.5 → "8,5 %". */
export function formatPct(points: number | null): string {
  return points === null ? '—' : `${pctFormat.format(points)} %`
}

const periodFormat = new Intl.DateTimeFormat('es-CO', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Periodo (dia 1 del mes): "2026-12-01" → "dic 2026". */
export function formatPeriod(iso: string | null): string {
  const p = iso ? parseIsoDate(iso.slice(0, 10)) : null
  return p ? periodFormat.format(new Date(Date.UTC(p[0], p[1] - 1, 1))) : '—'
}

const bogotaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })
/** Dia en Colombia de un instante: "2026-12-28". */
export function bogotaDate(value: Date | string = new Date()): string {
  return bogotaDay.format(typeof value === 'string' ? new Date(value) : value)
}

/** Porcentaje escrito con coma o punto: "8,5" da 8.5. null si no es un numero de hasta 2 decimales. */
export function parsePct(value: string | number): number | null {
  const text = String(value ?? '').trim().replace(',', '.')
  return /^-?\d{1,4}(\.\d{1,2})?$/.test(text) ? Number(text) : null
}

/** Porcentaje guardado como texto editable: 8.5 da "8,5". */
export function pctInput(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',')
}

/** Valor con signo: "− $ 100.000". */
export function formatSigned(amount: number): string {
  if (amount === 0) return formatCop(0)
  return `${amount < 0 ? '−' : '+'} ${formatCop(Math.abs(amount))}`
}

/** Nombre impreso: nombres y apellidos, o la razon social de una juridica. */
export function personName(p: Pick<ContractPerson, 'firstNames' | 'lastNames'>): string {
  return [p.firstNames, p.lastNames].filter(Boolean).join(' ')
}

/** "CC 1.036.123.456" o "NIT 901.559.457-0". Los documentos de letras van tal cual. */
export function formatDocument(idType: string | null, idNumber: string | null, checkDigit?: string | null): string {
  if (!idNumber) return '—'
  const grouped = /^\d+$/.test(idNumber) ? idNumber.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : idNumber
  return [idType, grouped + (checkDigit ? `-${checkDigit}` : '')].filter(Boolean).join(' ')
}
