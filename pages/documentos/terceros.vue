<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Loader2, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { ContractApiError, formatDocument, personName } from '~/lib/contracts'
import { PARTY_ROLE_LABELS, type PartyRole, type PersonSearchRow } from '~/types/contract'

// Terceros: lista completa, buscador por nombre o documento y registro del elegido. Lo buscado
// no va en la URL ni se guarda (Habeas Data).

definePageMeta({ layout: 'default' })

const PAGE = 50
const TABS: { role: PartyRole | null, label: string }[] = [
  { role: null, label: 'Todos' },
  { role: 'tenant', label: 'Arrendatarios' },
  { role: 'owner', label: 'Propietarios' },
]

const { searchPersons } = useContractRecords()

const q = ref('')
const role = ref<PartyRole | null>(null)
const rows = ref<PersonSearchRow[]>([])
const hasMore = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)
const selectedId = ref<number | null>(null)
/** La API pide al menos 2 caracteres; sin texto los trae todos. */
const tooShort = computed(() => q.value.trim().length === 1)
let seq = 0

async function search(append = false) {
  const current = ++seq
  if (tooShort.value) {
    rows.value = []
    hasMore.value = loading.value = false
    error.value = null
    return
  }
  loading.value = true
  error.value = null
  try {
    const found = await searchPersons(q.value, role.value, PAGE, append ? rows.value.length : 0)
    if (current !== seq) return
    rows.value = append ? [...rows.value, ...found] : found
    hasMore.value = found.length === PAGE
  } catch (e) {
    if (current === seq) error.value = e instanceof ContractApiError ? e.message : 'No se pudieron buscar los terceros'
  } finally {
    if (current === seq) loading.value = false
  }
}
onMounted(() => search())
watchDebounced(q, () => search(), { debounce: 300 })

function choose(next: PartyRole | null) {
  if (role.value === next) return
  role.value = next
  // Otra lista: no se dejan a la vista los del papel anterior
  rows.value = []
  hasMore.value = false
  search()
}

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
            :key="t.label"
            type="button"
            role="tab"
            :aria-selected="role === t.role"
            class="-mb-px border-b-2 px-3 py-2 text-sm font-semibold"
            :class="role === t.role ? 'border-harbor-blue-dark text-harbor-blue-dark' : 'border-transparent text-harbor-black/60 hover:text-harbor-black'"
            @click="choose(t.role)"
          >
            {{ t.label }}
          </button>
        </div>
        <ContractsNotice v-if="error" tone="error" :title="error" />
        <ul v-if="rows.length" class="max-h-[60vh] divide-y divide-harbor-gray/60 overflow-y-auto">
          <li v-for="p in rows" :key="p.id">
            <button type="button" class="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-harbor-surface-gray/50" :class="p.id === selectedId ? 'bg-harbor-blue/10' : ''" :aria-pressed="p.id === selectedId" @click="selectedId = p.id">
              <span class="block font-semibold text-harbor-black">{{ personName(p) }}</span>
              <span class="block font-mono text-xs text-harbor-black/60">{{ formatDocument(p.idType, p.idNumber, p.idCheckDigit) }}</span>
              <span class="block text-xs text-harbor-black/50">{{ roles(p) }}</span>
            </button>
          </li>
        </ul>
        <p v-else-if="!error" class="py-6 text-center text-sm text-harbor-black/50">
          {{ tooShort ? 'Escribe al menos 2 caracteres.' : loading ? 'Buscando…' : 'Ningún tercero coincide.' }}
        </p>
        <Button v-if="hasMore" variant="outline" size="sm" :disabled="loading" @click="search(true)">Cargar más</Button>
      </section>

      <ContractsPersonPanel v-if="selectedId" :person-id="selectedId" @changed="search()" />
      <div v-else class="rounded-xl border border-dashed border-harbor-gray px-6 py-16 text-center text-sm text-harbor-black/50">Elige un tercero para ver sus datos, contratos y cuentas.</div>
    </div>
  </div>
</template>
