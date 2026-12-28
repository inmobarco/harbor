import { ref, shallowRef } from 'vue'
import { ContractApiError, describeFieldKey } from '~/lib/contracts'

/**
 * Estado de una accion contra la API de contratos: ocupado, mensaje y errores
 * por campo. run() devuelve el resultado, o undefined si fallo o si ya habia
 * una en curso (doble clic).
 */
export function useContractAction() {
  const busy = ref(false)
  const error = ref<string | null>(null)
  const fieldErrors = ref<Record<string, string>>({})
  /** El error completo, para decidir segun su code. */
  const failure = shallowRef<ContractApiError | null>(null)

  function reset() {
    error.value = null
    fieldErrors.value = {}
    failure.value = null
  }

  /** Marca errores del formulario. true si no hay ninguno. */
  function check(errors: Record<string, string>): boolean {
    reset()
    fieldErrors.value = errors
    if (!Object.keys(errors).length) return true
    error.value = 'Revisa los campos marcados.'
    return false
  }

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (busy.value) return undefined
    busy.value = true
    reset()
    try {
      return await action()
    } catch (e) {
      if (e instanceof ContractApiError) {
        failure.value = e
        fieldErrors.value = e.fieldErrors
        error.value = e.message
      } else {
        error.value = 'Ocurrió un error inesperado. Actualiza la página antes de reintentar.'
      }
      return undefined
    } finally {
      busy.value = false
    }
  }

  /** Errores de campos que el formulario no muestra. */
  function unplaced(shown: (key: string) => boolean): string[] {
    return Object.entries(fieldErrors.value)
      .filter(([key]) => !shown(key))
      .map(([key, msg]) => (key === '_' ? msg : `${describeFieldKey(key)}: ${msg}`))
  }

  return { busy, error, fieldErrors, failure, reset, check, run, unplaced }
}
