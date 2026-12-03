import { computed } from 'vue'
import { useNubyStore } from '~/stores/nuby'
import { useAuthStore } from '~/stores/auth'
import { NUBY_ROLES } from '~/types/nuby'

export function useNuby() {
  const store = useNubyStore()
  const authStore = useAuthStore()

  const canViewNuby = computed(() => NUBY_ROLES.includes(authStore.user?.role ?? ''))

  return {
    contracts: computed(() => store.contracts),
    totalInNuby: computed(() => store.totalInNuby),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    loadedAt: computed(() => store.loadedAt),
    canViewNuby,
    fetchContracts: store.fetchContracts,
    ensureContracts: store.ensureContracts,
  }
}
