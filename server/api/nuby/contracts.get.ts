// Contratos activos de Nuby.
//
// GET /contracts/list no filtra por estado: se recorren todas las paginas
// (page_size max 1000) y se dejan los de estado_id = 1 (Activo).

import type {
  NubyContract,
  NubyContractRaw,
  NubyContractsListResponse,
  NubyContractsResponse,
  NubyParty,
} from '~/types/nuby'
import { NUBY_CONTRACT_STATUS, NUBY_ROLES } from '~/types/nuby'

const PAGE_SIZE = 1000
const MAX_PAGES = 50

export default defineEventHandler(async (event): Promise<NubyContractsResponse> => {
  requireHarborRole(event, NUBY_ROLES)

  const raw: NubyContractRaw[] = []
  let totalInNuby = 0

  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await nubyGet<NubyContractsListResponse>('/contracts/list', { page, page_size: PAGE_SIZE })
    const items = Array.isArray(response?.body) ? response.body : []
    raw.push(...items)
    totalInNuby = response?.pagination?.total_records ?? raw.length
    if (!response?.pagination?.has_next_page || !items.length) break
  }

  const contracts = raw
    .filter(c => Number(c.estado_id) === NUBY_CONTRACT_STATUS.ACTIVO)
    .map(normalizeContract)

  return { contracts, totalInNuby, generatedAt: new Date().toISOString() }
})

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.').replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed ? trimmed : null
}

/** "[1] 43123456 - ANA PEREZ, [2] 900123 - INMOB SAS" -> [{documento, nombre}, ...] */
function parseParties(value: string | null): NubyParty[] {
  const text = blankToNull(value)
  if (!text) return []

  const chunks = text.includes('[') ? text.split(/,\s*(?=\[)/) : text.split(/,\s*/)
  return chunks
    .map((chunk) => {
      const clean = chunk.replace(/^\s*\[[^\]]*\]\s*/, '').trim()
      const match = clean.match(/^([\w.-]+)\s+-\s+(.+)$/)
      return match
        ? { documento: match[1]!, nombre: match[2]!.trim() }
        : { documento: null, nombre: clean }
    })
    .filter(p => p.nombre)
}

function normalizeContract(c: NubyContractRaw): NubyContract {
  return {
    id: c.contrato_id,
    consecutivo: String(c.consecutivo ?? c.contrato_id),
    propertyId: c.propiedad_id,
    address: (c.propiedad || '').replace(/^\s*\d+\s*-\s*/, '').trim() || c.propiedad || '',
    stratum: blankToNull(c.estrato_propiedad),
    owners: parseParties(c.propietario),
    ownersRaw: blankToNull(c.propietario),
    tenants: parseParties(c.inquilino),
    tenantsRaw: blankToNull(c.inquilino),
    canonLines: blankToNull(c.valor_canon_individual),
    canonTotal: toNumber(c.canon_total),
    commissionPct: toNumber(c.porcentaje_comision),
    periodicity: blankToNull(c.periodicidad),
    scenario: blankToNull(c.escenario),
    status: c.estado,
    statusId: Number(c.estado_id),
    startDate: blankToNull(c.fecha_inicio),
    endDate: blankToNull(c.fecha_fin),
    terminationDate: blankToNull(c.fecha_terminacion),
    notes: blankToNull(c.observaciones),
    use: blankToNull(c.uso),
    createdAt: blankToNull(c.fecha_creacion),
    createdBy: blankToNull(c.creado_por),
  }
}
