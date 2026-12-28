import { ContractApiError, toContractApiError } from '~/lib/contracts'

type RequestOptions = NonNullable<Parameters<typeof apiFetch>[1]>

/**
 * Peticion a la API de contratos. Solo admin y manager. Los errores salen como
 * ContractApiError con el mensaje para el admin.
 *
 * Habeas Data (Ley 1581): los datos de terceros y las cuentas viven solo en la
 * pagina que los usa. No hay store, no se guarda nada en el navegador y no se
 * escriben en consola los cuerpos ni el error de $fetch, que los trae adentro.
 */
export async function contractRequest<T = any>(path: string, fallback: string, opts: RequestOptions = {}): Promise<T> {
  try {
    return await apiFetch<T>(`${useRuntimeConfig().public.apiBaseUrl}${path}`, opts)
  } catch (err) {
    throw toContractApiError(err, fallback)
  }
}

/** Como contractRequest, pero null si no existe (404). */
export async function contractRequestOrNull<T = any>(path: string, fallback: string, opts: RequestOptions = {}): Promise<T | null> {
  try {
    return await contractRequest<T>(path, fallback, opts)
  } catch (err) {
    if (err instanceof ContractApiError && err.status === 404) return null
    throw err
  }
}
