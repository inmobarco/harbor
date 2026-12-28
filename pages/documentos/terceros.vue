<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Loader2, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { ContractApiError, formatDocument, personName } from '~/lib/contracts'
import { PARTY_ROLE_LABELS, type PersonSearchRow } from '~/types/contract'

// Terceros: buscador por nombre o documento y registro del elegido. Lo buscado
// no va en la URL ni se guarda (Habeas Data).

definePageMeta({ layout: 'default' })

const PAGE = 100
/** Con un papel elegido se siguen pidiendo paginas hasta juntar estos. */
const ENOUGH = 20
const MAX_PAGES = 10
const TABS = [
  { key: 'all', label: 'Todos' },
  { key: 'tenant', label: 'Arrendatarios' },
  { key: 'owner', label: 'Propietarios' },
] as const

const { searchPersons } = useContractRecords()

const q = ref('')
const tab = ref<typeof TABS[number]['key']>('all')
const rows = ref<PersonSearchRow[]>([])
const hasMore = ref(false)
const searched = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)
const selectedId = ref<number | null>(null)
let seq = 0

/** La API no filtra por papel: se filtra lo encontrado. */
const matches = (r: PersonSearchRow) => tab.value === 'all' || r.contracts.some(c => c.role === tab.value)
const visible = computed(() => rows.value.filter(matches))

async function search(append = false) {
  const text = q.value.trim()
  const current = ++seq
  if (text.length < 2) {
    rows.value = []
    hasMore.value = searched.value = loading.value = false
    return
  }
  loading.value = true
  error.value = null
  const wanted = (append ? visible.value.length : 0) + ENOUGH
  let found = append ? rows.value : []
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const next = await searchPersons(text, PAGE, found.length)
      if (current !== seq) return
      found = [...found, ...next]
      rows.value = found
      hasMore.value = next.length === PAGE
      searched.value = true
      if (!hasMore.value || visible.value.length >= wanted) break
    }
  } catch (e) {
    if (current === seq) error.value = e instanceof ContractApiError ? e.message : 'No se pudieron buscar los terceros'
  } finally {
    if (current === seq) loading.value = false
  }
}
watchDebounced(q, () => search(), { debounce: 300 })

watch(tab, () => {
  if (hasMore.value && visible.value.length < ENOUGH) search(true)
})

/** "Arrendatario 1030 · Propietario 1028, 1029". */
function roles(p: PersonSearchRow): string {
  const byRole = new Map<string, string[]>()
  for (const c of p.contracts) byRole.set(PARTY_ROLE_LABELS[c.role], [...(byRole.get(PARTY_ROLE_LABELS[c.role]) ?? []), c.cto])
  return [...byRole].map(([role, ctos]) => `${role} ${ctos.join(', ')}`).join(' · ') || 'Sin contratos'
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
      <h1 class="text-2xl font-bold text-harbor-black">Terceros</h1>
      <p class="mt-0.5 text-sm text-harbor-black/50">Arrendatarios, codeudores y propietarios. Corregir uno cambia todos sus contratos.</p>
    </div>

    <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(320px,420px)_1fr]">
      <section class="flex flex-col gap-3 rounded-xl border border-harbor-gray bg-harbor-pure-white p-4">
        <div class="relative">
          <Search class="absolute left-3 top-3 h-4 w-4 text-harbor-black/40" />
          <Input v-model="q" class="pl-9 pr-9" placeholder="Nombre o documento" maxlength="100" autocomplete="off" aria-label="Buscar tercero" @keydown.enter="search()" />
          <Loader2 v-if="loading" class="absolute right-3 top-3 h-4 w-4 animate-spin text-harbor-black/40" />
        </div>
        <div class="flex gap-1 border-b border-harbor-gray" role="tablist" aria-label="Filtrar terceros">
          <button
            v-for="t in TABS"
            :key="t.key"
            type="button"
            role="tab"
            :aria-selected="tab === t.key"
            class="-mb-px border-b-2 px-3 py-2 text-sm font-semibold"
            :class="tab === t.key ? 'border-harbor-blue-dark text-harbor-blue-dark' : 'border-transparent text-harbor-black/60 hover:text-harbor-black'"
            @click="tab = t.key"
          >
            {{ t.label }}
          </button>
        </div>
        <ContractsNotice v-if="error" tone="error" :title="error" />
        <ul v-if="visible.length" class="max-h-[60vh] divide-y divide-harbor-gray/60 overflow-y-auto">
          <li v-for="p in visible" :key="p.id">
            <button type="button" class="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-harbor-surface-gray/50" :class="p.id === selectedId ? 'bg-harbor-blue/10' : ''" :aria-pressed="p.id === selectedId" @click="selectedId = p.id">
              <span class="block font-semibold text-harbor-black">{{ personName(p) }}</span>
              <span class="block font-mono text-xs text-harbor-black/60">{{ formatDocument(p.idType, p.idNumber, p.idCheckDigit) }}</span>
              <span class="block text-xs text-harbor-black/50">{{ roles(p) }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="py-6 text-center text-sm text-harbor-black/50">
          {{ !searched ? 'Escribe al menos 2 letras del nombre o del documento.' : loading ? 'Buscando…' : hasMore ? 'Ninguno entre los primeros. Escribe más o carga más.' : 'Ningún tercero coincide.' }}
        </p>
        <Button v-if="hasMore" variant="outline" size="sm" :disabled="loading" @click="search(true)">Cargar más</Button>
      </section>

      <ContractsPersonPanel v-if="selectedId" :person-id="selectedId" @changed="search()" />
      <div v-else class="rounded-xl border border-dashed border-harbor-gray px-6 py-16 text-center text-sm text-harbor-black/50">Elige un tercero para ver sus datos, contratos y cuentas.</div>
    </div>
  </div>
</template>
