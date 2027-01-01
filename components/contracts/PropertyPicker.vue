<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Loader2, Search } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { ContractApiError, contractInForce, unitLabel } from '~/lib/contracts'
import type { PropertyRecord } from '~/types/contract'

/** Busca un inmueble registrado por conjunto, apartamento o CTO. */
defineProps<{ selectedId?: number | null }>()
const emit = defineEmits<{ (e: 'select', property: PropertyRecord): void }>()

const { searchProperties } = useContractRecords()

const q = ref('')
const items = ref<PropertyRecord[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
let controller: AbortController | null = null

async function search() {
  controller?.abort()
  const ctrl = new AbortController()
  controller = ctrl
  loading.value = true
  error.value = null
  try {
    const found = await searchProperties(q.value, 20, ctrl.signal)
    if (!ctrl.signal.aborted) items.value = found
  } catch (e) {
    if (!ctrl.signal.aborted) error.value = e instanceof ContractApiError ? e.message : 'No se pudieron buscar los inmuebles'
  } finally {
    if (!ctrl.signal.aborted) loading.value = false
  }
}

onMounted(search)
watchDebounced(q, search, { debounce: 300 })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <div class="space-y-2">
    <div class="relative">
      <Search class="absolute left-3 top-3 h-4 w-4 text-harbor-black/40" />
      <Input v-model="q" class="pl-9 pr-9" placeholder="Conjunto, apartamento o CTO: fidelena 2308" maxlength="100" autocomplete="off" aria-label="Buscar inmueble" @keydown.enter.prevent="search" />
      <Loader2 v-if="loading" class="absolute right-3 top-3 h-4 w-4 animate-spin text-harbor-black/40" />
    </div>
    <p v-if="error" class="text-xs text-harbor-error" role="alert">{{ error }}</p>
    <ul class="max-h-60 divide-y divide-harbor-gray/60 overflow-y-auto rounded-lg border border-harbor-gray">
      <li v-for="p in items" :key="p.id">
        <button
          type="button"
          class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-harbor-surface-gray/50"
          :class="p.id === selectedId ? 'bg-harbor-blue/10' : ''"
          :aria-pressed="p.id === selectedId"
          @click="emit('select', p)"
        >
          <span class="min-w-0">
            <span class="block truncate font-semibold text-harbor-black">{{ unitLabel(p) }}</span>
            <span class="block truncate text-xs text-harbor-black/50">{{ [p.address, p.city].filter(Boolean).join(', ') }}</span>
          </span>
          <span class="shrink-0 text-right text-xs text-harbor-black/60">
            <span v-for="c in p.contracts" :key="c.id" class="block" :class="{ 'text-harbor-black/35 line-through': !contractInForce(c) }" :title="contractInForce(c) ? undefined : 'Terminado'">
              CTO <span class="font-mono">{{ c.cto }}</span> · {{ c.side === 'owner' ? 'propietario' : 'arrendatario' }}
            </span>
            <template v-if="!p.contracts.length">Sin contratos</template>
          </span>
        </button>
      </li>
      <li v-if="!items.length && !loading" class="px-3 py-4 text-center text-sm text-harbor-black/50">Ningún inmueble coincide.</li>
    </ul>
    <p v-if="items.length === 20" class="text-xs text-harbor-black/50">Se muestran los primeros 20. Escribe más para afinar.</p>
  </div>
</template>
