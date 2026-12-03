import { defineStore } from 'pinia'
import type { NubyContract, NubyContractsResponse } from '~/types/nuby'

const CACHE_TTL = 1000 * 60 * 5 // 5 minutos

export const useNubyStore = defineStore('nuby', () => {
  const contracts = ref<NubyContract[]>([])
  const totalInNuby = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const loadedAt = ref(0)

  let inflight: Promise<void> | null = null

  async function runFetch() {
    loading.value = true
    error.value = null
    try {
      const data = await apiFetch<NubyContractsResponse>('/api/nuby/contracts')
      contracts.value = data.contracts
      totalInNuby.value = data.totalInNuby
      loadedAt.value = Date.now()
    } catch (err: any) {
      console.error('Error cargando contratos de Nuby:', err)
      error.value = err?.data?.statusMessage || err?.data?.message || 'Error al cargar los contratos de Nuby'
    } finally {
      loading.value = false
    }
  }

  /** Fuerza el fetch, ignorando el cache. */
  function fetchContracts(): Promise<void> {
    if (!inflight) {
      inflight = runFetch().finally(() => {
        inflight = null
      })
    }
    return inflight
  }

  /** Fetch solo si no hay datos frescos. */
  async function ensureContracts() {
    if (loadedAt.value && Date.now() - loadedAt.value < CACHE_TTL) return
    return fetchContracts()
  }

  return { contracts, totalInNuby, loading, error, loadedAt, fetchContracts, ensureContracts }
})
