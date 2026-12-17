import { normalizeComplex } from '~/lib/routeMappers'
import { normalizeLeaseResult, toContractApiError } from '~/lib/contracts'
import type { ResidentialComplex } from '~/types/route'
import type { LeaseContractPayload, LeaseResult } from '~/types/contract'

/**
 * Contratos de arrendamiento contra la API propia. Solo admin.
 *
 * Habeas Data (Ley 1581): los datos de terceros viven solo en el formulario de
 * la pagina. No hay store, no se guarda nada en el navegador y no se escriben
 * en consola los cuerpos de envio ni de respuesta (tampoco el error de $fetch,
 * que los trae adentro).
 */
export function useContracts() {
  function base(): string {
    return useRuntimeConfig().public.apiBaseUrl as string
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
   * Crea el contrato y genera contrato y carta en Word y PDF (2 a 5 s). Si
   * falla con cualquier codigo no queda nada guardado y se puede reenviar.
   */
  async function createLease(payload: LeaseContractPayload): Promise<LeaseResult> {
    try {
      const data = await apiFetch<any>(`${base()}/staff/contracts/lease`, {
        method: 'POST',
        body: payload,
      })
      return normalizeLeaseResult(data)
    } catch (err) {
      throw toContractApiError(err, 'No se pudo elaborar el contrato')
    }
  }

  return { fetchComplexes, createLease }
}
