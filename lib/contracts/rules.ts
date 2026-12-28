import { CUTOFF_DAY_MAX, CUTOFF_DAY_MIN, RENT_MAX, RENT_MIN, TERM_MAX, TERM_MIN } from '~/types/contract'
import { formatCop, parseDigits, parseInteger, parsePct } from './format'

// Reglas de un campo, comunes a los dos lados: el mensaje de error o null.

export function validateRent(value: string): string | null {
  const rent = parseDigits(value)
  if (rent === null) return 'El canon es obligatorio'
  return rent < RENT_MIN || rent > RENT_MAX ? `Entre ${formatCop(RENT_MIN)} y ${formatCop(RENT_MAX)}` : null
}

export function validateTerm(value: string | number): string | null {
  const term = parseInteger(value)
  return term === null || term < TERM_MIN || term > TERM_MAX ? `De ${TERM_MIN} a ${TERM_MAX} meses` : null
}

export function validateMonthDay(value: string | number): string | null {
  const day = parseInteger(value)
  return day === null || day < CUTOFF_DAY_MIN || day > CUTOFF_DAY_MAX ? `Un día de ${CUTOFF_DAY_MIN} a ${CUTOFF_DAY_MAX}` : null
}

export function validatePercent(value: string | number): string | null {
  const pct = parsePct(value)
  return pct === null || pct < 0 || pct > 100 ? 'De 0 a 100, hasta 2 decimales' : null
}

export function validateSuffix(value: string): string | null {
  return /^[A-Za-z]{0,3}$/.test(value.trim()) ? null : 'Vacío o letras'
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}
