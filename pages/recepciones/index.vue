<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { AlertCircle, ClipboardPlus, Loader2, RefreshCw, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { formatDateTime } from '~/lib/contracts'
import { ReceptionApiError, formatCop, statementLabel } from '~/lib/receptions'
import {
  RECEPTIONS_PAGE_SIZE,
  RECEPTION_STATUSES,
  RECEPTION_STATUS_LABELS,
  type ReceptionListFilters,
  type ReceptionListItem,
  type ReceptionStatus,
} from '~/types/reception'

// Recepciones de inmueble, de la mas reciente a la mas antigua. El total es
// la suma actual de los cobros, no la del ultimo documento emitido.

definePageMeta({ layout: 'default' })

const { list } = useReceptions()

const filters = reactive<ReceptionListFilters>({ q: '', statuses: [] })
const items = ref<ReceptionListItem[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const error = ref<string | null>(null)
/** Sin total en la API: puede haber mas mientras la pagina venga llena. */
const hasMore = ref(false)
let requestSeq = 0

async function load(append = false) {
  const seq = ++requestSeq
  if (append) loadingMore.value = true
  else loading.value = true
  error.value = null
  try {
    const offset = append ? items.value.length : 0
    const page = await list(filters, RECEPTIONS_PAGE_SIZE, offset)
    if (seq !== requestSeq) return
    items.value = append ? [...items.value, ...page] : page
    hasMore.value = page.length === RECEPTIONS_PAGE_SIZE
  } catch (e) {
    if (seq !== requestSeq) return
    error.value = e instanceof ReceptionApiError ? e.message : 'No se pudieron cargar las recepciones'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      loadingMore.value = false
    }
  }
}

onMounted(() => load())
watchDebounced(() => filters.q, () => load(), { debounce: 350 })
watch(() => [...filters.statuses], () => load())

function toggleStatus(s: ReceptionStatus) {
  const i = filters.statuses.indexOf(s)
  if (i >= 0) filters.statuses.splice(i, 1)
  else filters.statuses.push(s)
}

function clearFilters() {
  filters.q = ''
  filters.statuses = []
}

const hasFilters = computed(() => !!filters.q || filters.statuses.length > 0)

function openRow(r: ReceptionListItem) {
  navigateTo(`/recepciones/${r.id}`)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Entregas</p>
        <h1 class="text-2xl font-bold text-harbor-black">Recepciones de inmueble</h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">Cobros a cargo del arrendatario, pre-liquidación y liquidación definitiva.</p>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" :disabled="loading" @click="load()">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          Actualizar
        </Button>
        <Button size="sm" as-child>
          <NuxtLink to="/recepciones/nueva"><ClipboardPlus class="h-4 w-4" /> Nueva recepción</NuxtLink>
        </Button>
      </div>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap items-end gap-4 rounded-xl border border-harbor-gray bg-harbor-pure-white p-4">
      <div class="min-w-[260px] flex-1 space-y-1.5">
        <Label for="rc-q" class="text-xs font-semibold text-harbor-black/70">Buscar</Label>
        <div class="relative">
          <Search class="absolute left-3 top-3 h-4 w-4 text-harbor-black/40" />
          <Input id="rc-q" v-model="filters.q" class="pl-9" placeholder="REC, CTO, arrendatario o unidad" maxlength="100" autocomplete="off" />
        </div>
      </div>
      <div class="space-y-1.5">
        <p class="text-xs font-semibold text-harbor-black/70">Estado</p>
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
          <button
            v-for="s in RECEPTION_STATUSES"
            :key="s"
            type="button"
            class="h-10 rounded-full border px-3 text-xs font-semibold transition-colors"
            :class="filters.statuses.includes(s)
              ? 'border-harbor-black bg-harbor-black text-white'
              : 'border-harbor-gray bg-harbor-pure-white text-harbor-black/70 hover:border-harbor-black/40'"
            :aria-pressed="filters.statuses.includes(s)"
            @click="toggleStatus(s)"
          >
            {{ RECEPTION_STATUS_LABELS[s] }}
          </button>
        </div>
      </div>
      <Button v-if="hasFilters" variant="ghost" size="sm" @click="clearFilters">Limpiar</Button>
    </div>

    <div
      v-if="error"
      class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error"
      role="alert"
    >
      {{ error }}
    </div>

    <!-- Tabla -->
    <div class="overflow-x-auto rounded-xl border border-harbor-gray bg-harbor-pure-white">
      <table class="w-full text-sm">
        <thead class="border-b border-harbor-gray bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-4 py-3">Código</th>
            <th class="px-4 py-3">CTO</th>
            <th class="px-4 py-3">Arrendatario</th>
            <th class="px-4 py-3">Inmueble</th>
            <th class="px-4 py-3">Estado</th>
            <th class="px-4 py-3 text-right">Total</th>
            <th class="px-4 py-3">Último documento</th>
            <th class="px-4 py-3">Creada</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !items.length">
            <td colspan="8" class="px-4 py-10 text-center text-harbor-black/50">
              <Loader2 class="mx-auto h-5 w-5 animate-spin" />
            </td>
          </tr>
          <tr v-else-if="!items.length">
            <td colspan="8" class="px-4 py-10 text-center text-harbor-black/50">
              {{ hasFilters ? 'Ninguna recepción coincide con los filtros.' : 'Aún no hay recepciones.' }}
            </td>
          </tr>
          <tr
            v-for="r in items"
            :key="r.id"
            class="cursor-pointer border-b border-harbor-gray/60 last:border-0 hover:bg-harbor-surface-gray/30"
            :class="{ 'opacity-60': loading }"
            @click="openRow(r)"
          >
            <td class="whitespace-nowrap px-4 py-3">
              <NuxtLink :to="`/recepciones/${r.id}`" class="font-mono font-bold text-harbor-blue-dark hover:underline" @click.stop>
                {{ r.code }}
              </NuxtLink>
            </td>
            <td class="whitespace-nowrap px-4 py-3 font-mono font-semibold">{{ r.contractNumber }}</td>
            <td class="px-4 py-3 text-harbor-black">{{ r.tenantName }}</td>
            <td class="px-4 py-3">
              <p class="text-harbor-black">{{ r.unitName }} <span class="font-mono">{{ r.apartment }}</span></p>
              <p class="text-xs text-harbor-black/50">{{ r.city }}</p>
            </td>
            <td class="px-4 py-3">
              <ReceptionsStatusPill :status="r.status" :label="r.statusLabel" />
              <p v-if="r.hasUnissuedChanges" class="mt-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-amber-700">
                <AlertCircle class="h-3 w-3" /> Cambios sin emitir
              </p>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-right">
              <p class="font-semibold tabular-nums text-harbor-black">{{ formatCop(r.total) }}</p>
              <p class="text-xs text-harbor-black/50">{{ r.chargeCount }} cobro{{ r.chargeCount === 1 ? '' : 's' }}</p>
            </td>
            <td class="px-4 py-3">
              <template v-if="r.lastStatementKind">
                <p class="whitespace-nowrap">{{ statementLabel(r.lastStatementKind, r.lastStatementVersion ?? 1) }}</p>
                <p class="whitespace-nowrap text-xs text-harbor-black/50">{{ formatDateTime(r.lastStatementIssuedAt) }}</p>
              </template>
              <span v-else class="text-harbor-black/40">—</span>
            </td>
            <td class="px-4 py-3">
              <p class="whitespace-nowrap">{{ formatDateTime(r.createdAt) }}</p>
              <p v-if="r.createdByName" class="text-xs text-harbor-black/50">{{ r.createdByName }}</p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="hasMore" class="flex justify-center pb-6">
      <Button variant="outline" :disabled="loadingMore || loading" @click="load(true)">
        <Loader2 v-if="loadingMore" class="h-4 w-4 animate-spin" />
        Cargar más
      </Button>
    </div>
  </div>
</template>
