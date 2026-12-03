import type { NubyContract, NubyParty } from '~/types/nuby'

const DAY_MS = 86_400_000

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

const dateFormatter = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatCOP(value: number | null): string {
  return value === null ? '—' : copFormatter.format(value)
}

/** "2027-03-12" o "2027-03-12 10:00:00" como fecha local (sin desfase de zona). */
export function parseYmd(value: string | null): Date | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return null
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function formatYmd(value: string | null): string {
  const date = parseYmd(value)
  return date ? dateFormatter.format(date) : '—'
}

/** Dias calendario desde hoy hasta la fecha (negativo si ya paso). */
export function daysUntil(value: string | null, now: number): number | null {
  const date = parseYmd(value)
  if (!date) return null
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((date.getTime() - today.getTime()) / DAY_MS)
}

export function partiesLabel(parties: NubyParty[], raw: string | null): string {
  if (!parties.length) return raw || '—'
  const [first, ...rest] = parties
  return rest.length ? `${first!.nombre} +${rest.length}` : first!.nombre
}

// ─── Filtros ────────────────────────────────────────────────────────────────

export type ExpiryFilter = 'all' | '30' | '60' | '90' | 'past'

export const EXPIRY_OPTIONS: { value: ExpiryFilter; label: string }[] = [
  { value: 'all', label: 'Cualquier fecha fin' },
  { value: '30', label: 'Vence en 30 dias' },
  { value: '60', label: 'Vence en 60 dias' },
  { value: '90', label: 'Vence en 90 dias' },
  { value: 'past', label: 'Fecha fin ya paso' },
]

export interface ContractFilters {
  q: string
  /** Valor de `uso` o 'all' */
  use: string
  expiry: ExpiryFilter
}

export const DEFAULT_CONTRACT_FILTERS: ContractFilters = { q: '', use: 'all', expiry: 'all' }

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

function searchableText(c: NubyContract): string {
  return normalizeText([
    c.consecutivo,
    String(c.propertyId),
    c.address,
    c.ownersRaw ?? '',
    c.tenantsRaw ?? '',
  ].join(' '))
}

export function matchesExpiry(c: NubyContract, expiry: ExpiryFilter, now: number): boolean {
  if (expiry === 'all') return true
  const days = daysUntil(c.endDate, now)
  if (days === null) return false
  if (expiry === 'past') return days < 0
  return days >= 0 && days <= Number(expiry)
}

export function matchesContract(c: NubyContract, filters: ContractFilters, now: number): boolean {
  if (filters.use !== 'all' && c.use !== filters.use) return false
  if (!matchesExpiry(c, filters.expiry, now)) return false

  const terms = normalizeText(filters.q.trim()).split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  const haystack = searchableText(c)
  return terms.every(t => haystack.includes(t))
}

// ─── Indicadores ────────────────────────────────────────────────────────────

export interface ContractKpis {
  count: number
  canonTotal: number
  commissionTotal: number
  expiring60: number
  pastEndDate: number
}

export function buildContractKpis(contracts: NubyContract[], now: number): ContractKpis {
  let canonTotal = 0
  let commissionTotal = 0
  let expiring60 = 0
  let pastEndDate = 0

  for (const c of contracts) {
    const canon = c.canonTotal ?? 0
    canonTotal += canon
    if (c.commissionPct !== null) commissionTotal += canon * c.commissionPct / 100
    if (matchesExpiry(c, '60', now)) expiring60++
    if (matchesExpiry(c, 'past', now)) pastEndDate++
  }

  return { count: contracts.length, canonTotal, commissionTotal, expiring60, pastEndDate }
}

// ─── Orden ──────────────────────────────────────────────────────────────────

export type ContractSortKey = 'consecutivo' | 'address' | 'canon' | 'endDate'

export function compareContracts(a: NubyContract, b: NubyContract, key: ContractSortKey): number {
  switch (key) {
    case 'canon':
      return (a.canonTotal ?? -1) - (b.canonTotal ?? -1)
    case 'endDate':
      // Sin fecha fin al final en orden ascendente
      return (a.endDate ?? '9999').localeCompare(b.endDate ?? '9999')
    case 'address':
      return a.address.localeCompare(b.address, 'es')
    default:
      return a.consecutivo.localeCompare(b.consecutivo, 'es', { numeric: true })
  }
}
