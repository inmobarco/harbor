<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { Search, X } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { DEFAULT_CONTRACT_FILTERS, EXPIRY_OPTIONS } from '~/lib/nuby'
import type { ContractFilters, ExpiryFilter } from '~/lib/nuby'

const props = defineProps<{
  /** Valores de `uso` presentes en los contratos cargados */
  uses: string[]
}>()

const filters = defineModel<ContractFilters>({ required: true })

const search = ref(filters.value.q)
const applySearch = useDebounceFn((q: string) => { filters.value = { ...filters.value, q } }, 250)
watch(search, q => applySearch(q))
watch(() => filters.value.q, q => { if (q !== search.value) search.value = q })

function setUse(use: string) {
  filters.value = { ...filters.value, use: filters.value.use === use ? 'all' : use }
}

function onExpiry(value: any) {
  filters.value = { ...filters.value, expiry: String(value) as ExpiryFilter }
}

function chipClass(on: boolean) {
  return on
    ? 'bg-harbor-black border-harbor-black text-white'
    : 'bg-harbor-pure-white border-harbor-gray text-harbor-black/70 hover:border-harbor-black/40'
}

const hasFilters = computed(() =>
  filters.value.q !== '' || filters.value.use !== 'all' || filters.value.expiry !== 'all'
)

function clear() {
  search.value = ''
  filters.value = { ...DEFAULT_CONTRACT_FILTERS }
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-5 gap-y-3 bg-harbor-pure-white border border-harbor-gray rounded-xl px-4 py-3">
    <div class="relative w-96">
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-harbor-black/40" />
      <Input v-model="search" placeholder="Consecutivo, direccion, propietario, inquilino, documento..." class="pl-9" />
    </div>

    <div v-if="props.uses.length > 1" class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs font-semibold text-harbor-black/50 mr-1">Uso</span>
      <button
        v-for="u in props.uses"
        :key="u"
        type="button"
        class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
        :class="chipClass(filters.use === u)"
        :aria-pressed="filters.use === u"
        @click="setUse(u)"
      >
        {{ u }}
      </button>
    </div>

    <div class="w-52">
      <Select :model-value="filters.expiry" @update:model-value="onExpiry">
        <SelectTrigger class="h-8 text-sm" aria-label="Vencimiento">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="o in EXPIRY_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
        </SelectContent>
      </Select>
    </div>

    <Button v-if="hasFilters" variant="ghost" size="sm" class="ml-auto" @click="clear">
      <X class="h-4 w-4" />
      Limpiar filtros
    </Button>
  </div>
</template>
