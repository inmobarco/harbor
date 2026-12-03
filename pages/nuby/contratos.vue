<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useNow } from '@vueuse/core'
import { RefreshCw } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { DEFAULT_CONTRACT_FILTERS, buildContractKpis, matchesContract } from '~/lib/nuby'
import type { ContractFilters, ExpiryFilter } from '~/lib/nuby'

definePageMeta({ layout: 'default' })

const { contracts, totalInNuby, loading, error, loadedAt, fetchContracts, ensureContracts } = useNuby()

const nowDate = useNow({ interval: 60_000 })
const now = computed(() => nowDate.value.getTime())

const filters = ref<ContractFilters>({ ...DEFAULT_CONTRACT_FILTERS })

onMounted(() => ensureContracts())

const uses = computed(() =>
  [...new Set(contracts.value.map(c => c.use).filter((u): u is string => !!u))].sort()
)

/** Los indicadores respetan busqueda y uso, pero no el vencimiento: sus tarjetas son ese filtro. */
const kpis = computed(() =>
  buildContractKpis(
    contracts.value.filter(c => matchesContract(c, { ...filters.value, expiry: 'all' }, now.value)),
    now.value,
  )
)

const filtered = computed(() => contracts.value.filter(c => matchesContract(c, filters.value, now.value)))

function toggleExpiry(value: ExpiryFilter) {
  filters.value = { ...filters.value, expiry: filters.value.expiry === value ? 'all' : value }
}

const selectedId = ref<number | null>(null)
const drawerOpen = ref(false)
const selected = computed(() => contracts.value.find(c => c.id === selectedId.value) ?? null)

function select(id: number) {
  selectedId.value = id
  drawerOpen.value = true
}

watch(drawerOpen, (isOpen) => { if (!isOpen) selectedId.value = null })

const loadedLabel = computed(() =>
  loadedAt.value
    ? new Date(loadedAt.value).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
    : null
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-bold uppercase tracking-wide text-harbor-blue-dark">Nuby</p>
        <h1 class="text-2xl font-bold text-harbor-black">Contratos activos</h1>
        <p class="text-sm text-harbor-black/50 mt-0.5">
          Contratos de arrendamiento en estado Activo en Nuby.
          <template v-if="loadedLabel">
            Actualizado {{ loadedLabel }} · {{ totalInNuby }} contratos en Nuby en total.
          </template>
        </p>
      </div>
      <Button variant="outline" size="sm" :disabled="loading" @click="fetchContracts">
        <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
        Actualizar
      </Button>
    </div>

    <div
      v-if="error"
      class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error"
      role="alert"
    >
      {{ error }}
    </div>

    <NubyContractsKpis :kpis="kpis" :expiry="filters.expiry" @toggle-expiry="toggleExpiry" />

    <NubyContractsFilters v-model="filters" :uses="uses" />

    <NubyContractsTable
      :contracts="filtered"
      :now="now"
      :selected-id="selectedId"
      :loading="loading"
      @select="select"
    />

    <NubyContractDrawer v-model:open="drawerOpen" :contract="selected" :now="now" />
  </div>
</template>
