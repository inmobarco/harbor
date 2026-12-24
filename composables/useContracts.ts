import { normalizeComplex } from '~/lib/routeMappers'
import {
  normalizeDetail,
  normalizeDocumentsResult,
  normalizeListItem,
  normalizeOverview,
  normalizePerson,
  normalizeProperty,
  toContractApiError,
} from '~/lib/contracts'
import type { ResidentialComplex } from '~/types/route'
import type {
  ContractDetail,
  ContractIdType,
  ContractListFilters,
  ContractListItem,
  ContractOverview,
  ContractPerson,
  ContractProperty,
  LeaseContractPayload,
  LeaseContractUpdatePayload,
  LeaseDocumentsResult,
} from '~/types/contract'

/**
 * Contratos de arrendamiento contra la API propia. Solo admin y manager.
 *
 * Habeas Data (Ley 1581): los datos de terceros viven solo en la pagina que
 * los usa. No hay store, no se guarda nada en el navegador y no se escriben
 * en consola los cuerpos de envio ni de respuesta (tampoco el error de
 * $fetch, que los trae adentro).
 */
export function useContracts() {
  function base(): string {
    return useRuntimeConfig().public.apiBaseUrl as string
  }

  function status(err: any): number | undefined {
    return err?.response?.status ?? err?.statusCode ?? err?.status
  }

  /** Conjuntos activos para el selector, por nombre. */
  async function fetchComplexes(): Promise<ResidentialComplex[]> {
    try {
      const data = await apiFetch<any[]>(`${base()}/inventory/residential-complexes`)
      return data
        .filter(c => c.is_active !== false)
        .map(normalizeComplex)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    } catch (err) {
      throw toContractApiError(err, 'No se pudieron cargar los conjuntos')
    }
  }

  /**
   * Tercero guardado por documento, o null si es nuevo (404). Es POST a
   * proposito: la cedula no debe quedar en la URL ni en los logs.
   */
  async function lookupPerson(idType: ContractIdType, idNumber: string, signal?: AbortSignal): Promise<ContractPerson | null> {
    try {
      const data = await apiFetch<any>(`${base()}/staff/persons/lookup`, {
        method: 'POST',
        body: { id_type: idType, id_number: idNumber },
        signal,
      })
      return normalizePerson(data)
    } catch (err) {
      if (status(err) === 404) return null
      throw toContractApiError(err, 'No se pudo buscar el tercero')
    }
  }

  /** Corrige un tercero. Solo los campos que cambian; null borra un opcional. */
  async function updatePerson(id: number, changes: Record<string, unknown>): Promise<ContractPerson> {
    try {
      const data = await apiFetch<any>(`${base()}/staff/persons/${id}`, { method: 'PATCH', body: changes })
      return normalizePerson(data)
    } catch (err) {
      throw toContractApiError(err, 'No se pudo actualizar el tercero')
    }
  }

  /** Inmueble guardado por conjunto y apartamento, o null si es nuevo (404). */
  async function lookupProperty(complexId: number, apartment: string, signal?: AbortSignal): Promise<ContractProperty | null> {
    try {
      const data = await apiFetch<any>(`${base()}/staff/properties/lookup`, {
        query: { residential_complex_id: complexId, apartment },
        signal,
      })
      return normalizeProperty(data)
    } catch (err) {
      if (status(err) === 404) return null
      throw toContractApiError(err, 'No se pudo buscar el inmueble')
    }
  }

  /** Una pagina del listado, del mas reciente al mas antiguo. */
  async function listContracts(filters: ContractListFilters, limit: number, offset: number): Promise<ContractListItem[]> {
    const query: Record<string, string | number> = { limit, offset }
    if (filters.q.trim()) query.q = filters.q.trim()
    if (filters.from) query.from = filters.from
    if (filters.to) query.to = filters.to
    try {
      const data = await apiFetch<any[]>(`${base()}/staff/contracts`, { query })
      return data.map(normalizeListItem)
    } catch (err) {
      throw toContractApiError(err, 'No se pudieron cargar los contratos')
    }
  }

  async function getContract(id: number): Promise<ContractDetail> {
    try {
      return normalizeDetail(await apiFetch<any>(`${base()}/staff/contracts/${id}`))
    } catch (err) {
      throw toContractApiError(err, 'No se pudo cargar el contrato')
    }
  }

  /**
   * Ficha completa, solo lectura: el contrato de arrendatario con los
   * terceros completos y el de propietario con el mismo CTO (o null). Trae
   * datos personales y cuentas bancarias: no se guarda fuera de la pagina.
   */
  async function getOverview(id: number): Promise<ContractOverview> {
    try {
      return normalizeOverview(await apiFetch<any>(`${base()}/staff/contracts/${id}/overview`))
    } catch (err) {
      throw toContractApiError(err, 'No se pudo cargar la ficha del contrato')
    }
  }

  /**
   * URL de descarga de la ultima generacion. Se piden siempre al hacer clic:
   * vencen a los 15 minutos. Si R2 ya borro los archivos, la API los
   * regenera (2 a 5 s).
   */
  async function getDocuments(id: number): Promise<LeaseDocumentsResult> {
    try {
      return normalizeDocumentsResult(await apiFetch<any>(`${base()}/staff/contracts/${id}/documents`))
    } catch (err) {
      throw toContractApiError(err, 'No se pudieron obtener los documentos')
    }
  }

  /**
   * Crea el contrato y genera contrato y carta en Word y PDF (2 a 5 s). Si
   * falla con cualquier codigo no queda nada guardado y se puede reenviar.
   */
  async function createLease(payload: LeaseContractPayload): Promise<LeaseDocumentsResult> {
    try {
      return normalizeDocumentsResult(await apiFetch<any>(`${base()}/staff/contracts/lease`, { method: 'POST', body: payload }))
    } catch (err) {
      throw toContractApiError(err, 'No se pudo elaborar el contrato')
    }
  }

  /**
   * Guarda la correccion de un contrato y devuelve el detalle. No genera
   * documentos: eso es generateDocuments.
   */
  async function updateLease(id: number, payload: LeaseContractUpdatePayload): Promise<ContractDetail> {
    try {
      return normalizeDetail(await apiFetch<any>(`${base()}/staff/contracts/${id}/lease`, { method: 'PUT', body: payload }))
    } catch (err) {
      throw toContractApiError(err, 'No se pudo guardar el contrato')
    }
  }

  /**
   * Nueva generacion con los datos guardados y la fecha de hoy (2 a 5 s). 422
   * contract_incomplete trae en missing lo que falta para imprimir.
   */
  async function generateDocuments(id: number): Promise<LeaseDocumentsResult> {
    try {
      return normalizeDocumentsResult(await apiFetch<any>(`${base()}/staff/contracts/${id}/documents`, { method: 'POST' }))
    } catch (err) {
      throw toContractApiError(err, 'No se pudieron generar los documentos', true)
    }
  }

  return {
    fetchComplexes,
    lookupPerson,
    updatePerson,
    lookupProperty,
    listContracts,
    getContract,
    getOverview,
    getDocuments,
    createLease,
    updateLease,
    generateDocuments,
  }
}
