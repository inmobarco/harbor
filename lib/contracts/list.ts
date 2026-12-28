import type { ContractListFilters, ContractListItem, ContractSide } from '~/types/contract'
import { bogotaDate } from './format'
import { toStatus } from './overview'
import { str } from './raw'

// Listado continuo de contratos. La API lo entrega por partes, cada una del
// mas reciente al mas antiguo y sin total; aqui se unen en ese mismo orden.

/** Fila de GET /staff/contracts, /staff/owner-contracts o /staff/contracts/partial. */
export function normalizeListItem(raw: any): ContractListItem {
  // Solo /partial trae contract_type; owner-contracts se reconoce por owner_name
  const side: ContractSide = (raw.contract_type ?? ('owner_name' in raw ? 'owner' : 'lease')) === 'owner' ? 'owner' : 'lease'
  const status = toStatus(raw.status)
  const alone = side === 'owner' ? !raw.lease_id : !raw.owner_contract_id
  return {
    id: Number(raw.id),
    side,
    cto: String(raw.cto ?? `${raw.contract_number ?? ''}${raw.contract_suffix ?? ''}`),
    contractNumber: String(raw.contract_number ?? ''),
    residentialComplexName: str(raw.residential_complex_name) ?? str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    startDate: String(raw.start_date ?? ''),
    endDate: str(raw.end_date),
    status,
    terminatedOn: str(raw.terminated_on),
    partyName: str(raw.party_name ?? raw.tenant_name ?? raw.owner_name),
    // Un contrato terminado no esta incompleto: ya no hay nada que completar
    missing: status !== 'terminated' && alone ? (side === 'owner' ? 'lease' : 'owner') : null,
    paymentHold: str(raw.owner_payment_hold ?? raw.payment_hold),
    createdByName: str(raw.created_by_name),
    createdAt: String(raw.created_at ?? ''),
    hasDocuments: 'generation_id' in raw ? raw.generation_id !== null : null,
    filesAvailable: raw.files_available === true,
    match: raw.match_id
      ? { id: Number(raw.match_id), cto: String(raw.match_cto ?? ''), sameProperty: raw.match_same_property === true }
      : null,
  }
}

/** Una consulta de la API, ya con sus filtros. */
export interface ContractSource {
  path: string
  query: Record<string, string | number | boolean>
  /** La API filtra las fechas; si no, se filtra aqui. */
  filtersDates: boolean
}

/** Consultas que forman el listado segun los filtros. */
export function contractSources(f: ContractListFilters): ContractSource[] {
  const base: Record<string, string> = f.q.trim() ? { q: f.q.trim() } : {}
  const owners = {
    path: '/staff/owner-contracts',
    query: { ...base, without_lease: true, ...(f.onHold ? { on_hold: true } : {}) },
    filtersDates: false,
  }
  // "No pagar" es del propietario: un arrendatario sin propietario no lo tiene
  if (f.onlyPartial) return f.onHold ? [owners] : [{ path: '/staff/contracts/partial', query: base, filtersDates: false }]
  const dates = { ...(f.from ? { from: f.from } : {}), ...(f.to ? { to: f.to } : {}) }
  return [
    { path: '/staff/contracts', query: { ...base, ...dates, ...(f.onHold ? { on_hold: true } : {}) }, filtersDates: true },
    owners,
  ]
}

/** Negativo si a va antes: mas reciente primero y, si empatan, el id mayor. */
function newestFirst(a: ContractListItem, b: ContractListItem): number {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id
}

type FetchPage = (source: ContractSource, limit: number, offset: number) => Promise<ContractListItem[]>

/** Lector del listado: cada next() entrega la pagina siguiente de la lista unida. */
export function contractFeed(filters: ContractListFilters, fetchPage: FetchPage, pageSize: number) {
  const f = { ...filters }
  const streams = contractSources(f).map(source => ({ source, rows: [] as ContractListItem[], offset: 0, done: false }))

  /** Deja al menos una fila lista en cada consulta que tenga mas. */
  async function fill(s: typeof streams[number]): Promise<void> {
    while (!s.rows.length && !s.done) {
      const page = await fetchPage(s.source, pageSize, s.offset)
      s.offset += page.length
      s.done = page.length < pageSize
      for (const row of page) {
        if (!s.source.filtersDates) {
          const day = bogotaDate(row.createdAt)
          if (f.to && day > f.to) continue
          if (f.from && day < f.from) {
            // Vienen de la mas reciente a la mas antigua: lo que sigue tampoco entra
            s.done = true
            break
          }
        }
        if (!f.onlyPartial || row.missing) s.rows.push(row)
      }
    }
  }

  async function next(): Promise<{ rows: ContractListItem[], hasMore: boolean }> {
    const rows: ContractListItem[] = []
    while (rows.length < pageSize) {
      await Promise.all(streams.map(fill))
      const ready = streams.filter(s => s.rows.length)
      if (!ready.length) break
      const first = ready.reduce((a, b) => (newestFirst(a.rows[0]!, b.rows[0]!) <= 0 ? a : b))
      rows.push(first.rows.shift()!)
    }
    await Promise.all(streams.map(fill))
    return { rows, hasMore: streams.some(s => s.rows.length) }
  }

  return { next }
}
