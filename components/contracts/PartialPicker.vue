<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { ArrowRight, Loader2, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { formatDateOnly } from '~/lib/contracts'
import { CONTRACTS_PAGE_SIZE, CONTRACT_SIDE_LABELS, type ContractListItem, type ContractSide } from '~/types/contract'

/** Contratos a los que les falta ese lado, para elegir cual completar. */
const props = defineProps<{ missing: ContractSide }>()
const emit = defineEmits<{ (e: 'select', id: number): void }>()

const { listPartial } = useContracts()
const q = ref('')
const items = ref<ContractListItem[]>([])
const hasMore = ref(false)
const { busy, error, run } = useContractAction()
let pending = false

async function load(append = false) {
  if (busy.value) {
    // Se escribio mientras cargaba: se busca otra vez al terminar
    pending = true
    return
  }
  const page = await run(() => listPartial(props.missing, q.value, CONTRACTS_PAGE_SIZE, append ? items.value.length : 0))
  if (pending) {
    pending = false
    return load()
  }
  if (!page) return
  items.value = append ? [...items.value, ...page] : page
  hasMore.value = page.length === CONTRACTS_PAGE_SIZE
}
onMounted(() => load())
watchDebounced(q, () => load(), { debounce: 300 })
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
    <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
      Contratos sin {{ CONTRACT_SIDE_LABELS[missing].toLowerCase() }}
    </h2>
    <div class="relative mb-3">
      <Search class="absolute left-3 top-3 h-4 w-4 text-harbor-black/40" />
      <Input v-model="q" class="pl-9" placeholder="CTO o conjunto" maxlength="100" autocomplete="off" aria-label="Buscar contrato parcial" />
    </div>
    <ContractsNotice v-if="error" class="mb-3" tone="error" :title="error" />
    <ul class="divide-y divide-harbor-gray/60 rounded-lg border border-harbor-gray">
      <li v-for="c in items" :key="c.id" class="flex items-center gap-4 px-3 py-2.5 text-sm">
        <span class="w-20 shrink-0 font-mono font-bold text-harbor-black">{{ c.cto }}</span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-harbor-black">{{ [c.residentialComplexName, c.apartment].filter(Boolean).join(' · ') }}</span>
          <span class="block truncate text-xs text-harbor-black/50">{{ c.partyName ?? '—' }} · desde {{ formatDateOnly(c.startDate) }}</span>
        </span>
        <span v-if="c.terminatedOn" class="text-xs text-harbor-black/50">Termina el {{ formatDateOnly(c.terminatedOn) }}: ya no se puede completar</span>
        <Button v-else size="sm" variant="outline" @click="emit('select', c.id)">
          {{ c.match ? 'Conectar' : 'Completar' }} <ArrowRight class="h-4 w-4" />
        </Button>
      </li>
      <li v-if="!items.length" class="px-3 py-6 text-center text-sm text-harbor-black/50">
        <Loader2 v-if="busy" class="mx-auto h-5 w-5 animate-spin" />
        <template v-else>{{ q.trim() ? 'Ninguno coincide.' : 'No hay contratos pendientes por completar.' }}</template>
      </li>
    </ul>
    <div v-if="hasMore" class="mt-3 flex justify-center">
      <Button variant="outline" size="sm" :disabled="busy" @click="load(true)">Cargar más</Button>
    </div>
  </section>
</template>
