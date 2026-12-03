// Nuby API v2 (https://docs.nuby.ai/books/api-nuby-v2).
// El navegador nunca habla con Nuby: todo pasa por server/api/nuby/*, que
// guarda el client secret y valida el rol del usuario.

/** Roles que ven la seccion Nuby. server/ los vuelve a validar contra el JWT. */
export const NUBY_ROLES = ['admin', 'manager']

/** estado_id de GET /contracts/list */
export const NUBY_CONTRACT_STATUS = {
  ACTIVO: 1,
  TERMINADO: 2,
  EN_CONSTRUCCION: 3,
} as const

/** Paginacion de GET /contracts/list */
export interface NubyContractsPagination {
  total_records: number
  total_pages: number
  current_page: number
  page_size: number
  current_page_records: number
  has_next_page: boolean
  has_previous_page: boolean
}

export interface NubyContractsListResponse {
  status: number
  message: string | null
  body: NubyContractRaw[]
  pagination: NubyContractsPagination
}

/** Contrato tal como lo entrega GET /contracts/list */
export interface NubyContractRaw {
  contrato_id: number
  consecutivo: string
  propiedad_id: number
  /** "{id} - {direccion}" */
  propiedad: string
  estrato_propiedad: string | null
  /** "[n] documento - NOMBRE", separados por coma si son varios */
  propietario: string | null
  propietarios_id: string | null
  inquilino: string | null
  inquilinos_id: string | null
  /** Canon de cada linea del contrato, separados por coma */
  valor_canon_individual: string | null
  canon_total: number | string | null
  /** "X.XX %" */
  porcentaje_comision: string | null
  periodicidad: string | null
  escenario: string | null
  estado: string
  estado_id: number
  fecha_inicio: string | null
  fecha_fin: string | null
  fecha_terminacion: string | null
  observaciones: string | null
  uso: string | null
  fecha_creacion: string | null
  creado_por: string | null
}

export interface NubyParty {
  documento: string | null
  nombre: string
}

/** Contrato normalizado para la UI */
export interface NubyContract {
  id: number
  consecutivo: string
  propertyId: number
  /** Direccion sin el prefijo "{id} - " */
  address: string
  stratum: string | null
  owners: NubyParty[]
  ownersRaw: string | null
  tenants: NubyParty[]
  tenantsRaw: string | null
  canonLines: string | null
  canonTotal: number | null
  commissionPct: number | null
  periodicity: string | null
  scenario: string | null
  status: string
  statusId: number
  startDate: string | null
  endDate: string | null
  terminationDate: string | null
  notes: string | null
  use: string | null
  createdAt: string | null
  createdBy: string | null
}

export interface NubyContractsResponse {
  contracts: NubyContract[]
  /** Contratos en Nuby en cualquier estado, antes de filtrar activos */
  totalInNuby: number
  generatedAt: string
}
