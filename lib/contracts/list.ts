import type { ContractListFilters, ContractListItem, ContractSide } from '~/types/contract'
import { toStatus } from './overview'
import { numOrNull, str } from './raw'
import { validateMonthDay } from './rules'

// Listado continuo de contratos: GET /staff/contracts, del mas reciente al mas
// antiguo y sin total.

/** Fila de GET /staff/contracts o de /staff/contracts/partial. */
export function normalizeListItem(raw: any): ContractListItem {
  const side: ContractSide = raw.contract_type === 'owner' ? 'owner' : 'lease'
  const status = toStatus(raw.status)
  // Un propietario solo tiene fila propia cuando hoy no tiene arrendatario
  const alone = side === 'owner' || !raw.owner_contract_id
  // Los parciales traen party_name: el nombre del lado que existe
  const nameOf = (s: ContractSide, name: unknown) => str(name) ?? (side === s ? str(raw.party_name) : null)
  return {
    id: Number(raw.id),
    side,
    cto: String(raw.cto ?? `${raw.contract_number ?? ''}${raw.contract_suffix ?? ''}`),
    residentialComplexName: str(raw.residential_complex_name) ?? str(raw.unit_name),
    apartment: String(raw.apartment ?? ''),
    startDate: String(raw.start_date ?? ''),
    status,
    terminatedOn: str(raw.terminated_on),
    ownerName: nameOf('owner', raw.owner_name),
    ownerPaymentDay: numOrNull(raw.owner_payment_day),
    tenantName: nameOf('lease', raw.tenant_name),
    cutoffDay: numOrNull(raw.cutoff_day),
    // Un contrato terminado no esta incompleto: ya no hay nada que completar
    missing: status !== 'terminated' && alone ? (side === 'owner' ? 'lease' : 'owner') : null,
    paymentHold: str(raw.owner_payment_hold),
    createdByName: str(raw.created_by_name),
    createdAt: String(raw.created_at ?? ''),
    hasDocuments: numOrNull(raw.generation_id) !== null,
    filesAvailable: raw.files_available === true,
    match: raw.match_id
      ? { id: Number(raw.match_id), cto: String(raw.match_cto ?? ''), sameProperty: raw.match_same_property === true }
      : null,
  }
}

export function emptyContractFilters(): ContractListFilters {
  return {
    contractNumber: '',
    unit: '',
    apartment: '',
    ownerPaymentDay: '',
    cutoffDay: '',
    startFrom: '',
    startTo: '',
    createdFrom: '',
    createdTo: '',
    onlyPartial: false,
    onHold: false,
  }
}

/** Filtros que no se pueden consultar, con su mensaje. */
export function contractFilterErrors(f: ContractListFilters) {
  const day = (v: string | number) => (String(v ?? '').trim() ? validateMonthDay(v) : null)
  const range = (from: string, to: string) => (from && to && from > to ? 'La fecha inicial es posterior a la final' : null)
  return {
    ownerPaymentDay: day(f.ownerPaymentDay),
    cutoffDay: day(f.cutoffDay),
    start: range(f.startFrom, f.startTo),
    created: range(f.createdFrom, f.createdTo),
  }
}

/** Parametros de GET /staff/contracts: solo los filtros con valor. */
export function contractListQuery(f: ContractListFilters): Record<string, string> {
  const query = {
    contract_number: f.contractNumber,
    unit: f.unit,
    apartment: f.apartment,
    owner_payment_day: f.ownerPaymentDay,
    cutoff_day: f.cutoffDay,
    start_from: f.startFrom,
    start_to: f.startTo,
    from: f.createdFrom,
    to: f.createdTo,
    on_hold: f.onHold ? 'true' : '',
  }
  return Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v))
}

type FetchPage = (query: Record<string, string | number>) => Promise<ContractListItem[]>

/** Maximo de filas por consulta que acepta la API. */
const API_MAX_LIMIT = 200

/**
 * Lector del listado: cada next() entrega la pagina siguiente. La API no filtra
 * los parciales: con ese filtro se recorre la lista hasta completar la pagina.
 */
export function contractFeed(filters: ContractListFilters, fetchPage: FetchPage, pageSize: number) {
  const query = contractListQuery(filters)
  const { onlyPartial } = filters
  // Una fila de mas dice si hay otra pagina
  const limit = onlyPartial ? API_MAX_LIMIT : pageSize + 1
  const ready: ContractListItem[] = []
  let offset = 0
  let done = false

  async function next(): Promise<{ rows: ContractListItem[], hasMore: boolean }> {
    while (ready.length <= pageSize && !done) {
      const page = await fetchPage({ ...query, limit, offset })
      offset += page.length
      done = page.length < limit
      ready.push(...(onlyPartial ? page.filter(row => row.missing) : page))
    }
    const rows = ready.splice(0, pageSize)
    return { rows, hasMore: ready.length > 0 }
  }

  return { next }
}
