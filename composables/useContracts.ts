import {
  contractFeed,
  normalizeDocumentsResult,
  normalizeListItem,
  normalizeOverview,
  normalizeOverviewOwner,
  toContractApiError,
} from '~/lib/contracts'
import { CONTRACTS_PAGE_SIZE } from '~/types/contract'
import type {
  ContractListFilters,
  ContractListItem,
  ContractOverview,
  ContractSide,
  LeaseDocumentsResult,
  OverviewOwner,
} from '~/types/contract'

/** Contratos de arrendatario y de propietario contra la API propia. */
export function useContracts() {
  /** Lector de la lista continua de contratos, del mas reciente al mas antiguo. */
  function openFeed(filters: ContractListFilters) {
    return contractFeed(filters, async (source, limit, offset) => {
      const data = await contractRequest<any[]>(source.path, 'No se pudieron cargar los contratos', {
        query: { ...source.query, limit, offset },
      })
      return data.map(normalizeListItem)
    }, CONTRACTS_PAGE_SIZE)
  }

  /** Contratos vigentes a los que les falta ese lado, para completarlos. */
  async function listPartial(missing: ContractSide, q: string, limit: number, offset: number): Promise<ContractListItem[]> {
    const data = await contractRequest<any[]>('/staff/contracts/partial', 'No se pudieron cargar los contratos parciales', {
      query: { missing, ...(q.trim() ? { q: q.trim() } : {}), limit, offset },
    })
    return data.map(normalizeListItem)
  }

  /** Ficha: los dos lados. Acepta el id de cualquiera; el que no exista es null. */
  async function getOverview(id: number): Promise<ContractOverview> {
    return normalizeOverview(await contractRequest(`/staff/contracts/${id}/overview`, 'No se pudo cargar la ficha del contrato'))
  }

  // --- Crear y conectar --------------------------------------------------------
  /**
   * Crea el contrato de arrendatario y genera contrato y carta en Word y PDF (2
   * a 5 s). Si falla con cualquier codigo no queda nada guardado.
   */
  async function createLease(payload: Record<string, unknown>): Promise<LeaseDocumentsResult> {
    return normalizeDocumentsResult(await contractRequest('/staff/contracts/lease', 'No se pudo elaborar el contrato', { method: 'POST', body: payload }))
  }

  /** Crea el contrato de propietario con su inmueble, personas y cuentas: todo o nada. */
  async function createOwner(payload: Record<string, unknown>): Promise<OverviewOwner> {
    return normalizeOverviewOwner(await contractRequest('/staff/contracts/owner', 'No se pudo crear el contrato', { method: 'POST', body: payload }))
  }

  /** Conecta un arrendatario con un propietario que ya existe; null los desconecta. */
  async function linkOwner(leaseId: number, ownerContractId: number | null): Promise<ContractOverview> {
    return normalizeOverview(await contractRequest(`/staff/contracts/${leaseId}/owner-contract`, 'No se pudieron conectar los contratos', {
      method: 'PUT',
      body: { owner_contract_id: ownerContractId },
    }))
  }

  /** Lo comun a los dos lados: codigo de Arrendasoft y a que inmueble corresponden. */
  async function updateGeneral(id: number, changes: { arrendasoft_code?: string | null, property_id?: number }): Promise<ContractOverview> {
    return normalizeOverview(await contractRequest(`/staff/contracts/${id}/general`, 'No se pudieron guardar los datos', { method: 'PATCH', body: changes }))
  }

  /** Guarda solo los campos enviados de un lado. No genera documentos. */
  const updateSide = (side: ContractSide, id: number, changes: Record<string, unknown>) =>
    contractRequest(`/staff/contracts/${id}/${side}`, 'No se pudo guardar el contrato', { method: 'PATCH', body: changes })

  // --- Documentos --------------------------------------------------------------
  /**
   * URL de descarga de la ultima generacion. Se piden siempre al hacer clic:
   * vencen a los 15 minutos. Si R2 ya borro los archivos, la API los
   * regenera (2 a 5 s).
   */
  async function getDocuments(id: number): Promise<LeaseDocumentsResult> {
    return normalizeDocumentsResult(await contractRequest(`/staff/contracts/${id}/documents`, 'No se pudieron obtener los documentos'))
  }

  /**
   * Nueva generacion con los datos guardados y la fecha de hoy (2 a 5 s). 422
   * contract_incomplete trae en missing lo que falta para imprimir.
   */
  async function generateDocuments(id: number): Promise<LeaseDocumentsResult> {
    try {
      return normalizeDocumentsResult(await apiFetch(`${useRuntimeConfig().public.apiBaseUrl}/staff/contracts/${id}/documents`, { method: 'POST' }))
    } catch (err) {
      throw toContractApiError(err, 'No se pudieron generar los documentos', true)
    }
  }

  return {
    openFeed,
    listPartial,
    getOverview,
    createLease,
    createOwner,
    linkOwner,
    updateGeneral,
    updateSide,
    getDocuments,
    generateDocuments,
  }
}
