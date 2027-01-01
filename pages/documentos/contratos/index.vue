<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Ban, Download, Eye, FilePlus2, Link2, Loader2, RefreshCw, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import {
  CONTRACT_STATUS_CLASSES,
  ContractApiError,
  bogotaDate,
  contractFilterErrors,
  contractListQuery,
  emptyContractFilters,
  formatDateOnly,
  formatDateTime,
} from '~/lib/contracts'
import {
  CONTRACT_SIDE_LABELS,
  CONTRACT_STATUS_LABELS,
  type ContractListFilters,
  type ContractListItem,
} from '~/types/contract'

// Lista continua de contratos, del mas reciente al mas antiguo. Cada fila abre
// la ficha con sus dos lados. Un propietario que hoy no tiene arrendatario sale
// en su propia fila. Solo se muestran nombres: los demas datos, en la ficha.

definePageMeta({ layout: 'default' })

const { openFeed } = useContracts()

const filters = reactive<ContractListFilters>(emptyContractFilters())
const items = ref<ContractListItem[]>([])
const loading = ref(false)
const loadingMore = ref(false)
const error = ref<string | null>(null)
const hasMore = ref(false)
let requestSeq = 0
let feed = openFeed(filters)

const filterErrors = computed(() => contractFilterErrors(filters))
const invalid = computed(() => Object.values(filterErrors.value).some(Boolean))

async function load(append = false) {
  if (invalid.value) return
  const seq = ++requestSeq
  if (append) loadingMore.value = true
  else loading.value = true
  error.value = null
  try {
    if (!append) feed = openFeed(filters)
    const page = await feed.next()
    if (seq !== requestSeq) return
    items.value = append ? [...items.value, ...page.rows] : page.rows
    hasMore.value = page.hasMore
  } catch (e) {
    if (seq !== requestSeq) return
    error.value = e instanceof ContractApiError ? e.message : 'No se pudieron cargar los contratos'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      loadingMore.value = false
    }
  }
}

onMounted(() => load())
// Como texto: escribir solo espacios no vuelve a consultar
const filterKey = computed(() => JSON.stringify([contractListQuery(filters), filters.onlyPartial]))
watchDebounced(filterKey, () => load(), { debounce: 350 })

function clearFilters() {
  Object.assign(filters, emptyContractFilters())
}

const hasFilters = computed(() => filters.onlyPartial || Object.keys(contractListQuery(filters)).length > 0)

/** Crear el lado que falta, o conectarlo si ya existe. */
function completeLink(c: ContractListItem) {
  return { path: '/documentos/elaborar-contrato', query: { lado: c.missing === 'owner' ? 'propietario' : 'arrendatario', completa: c.id } }
}

// --- Descargas ---------------------------------------------------------------
const docsOpen = ref(false)
const docsContract = ref<ContractListItem | null>(null)

function openDocuments(item: ContractListItem) {
  docsContract.value = item
  docsOpen.value = true
}

// Al cerrar, refresca el indicador de archivos si se regeneraron
watch(docsOpen, (isOpen, wasOpen) => {
  if (!isOpen && wasOpen && docsContract.value && !docsContract.value.filesAvailable) load()
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
        <h1 class="text-2xl font-bold text-harbor-black">Contratos elaborados</h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">Del más reciente al más antiguo. La ficha muestra la parte propietaria y la arrendataria.</p>
      </div>
      <div class="flex gap-2">
        <Button variant="outline" size="sm" :disabled="loading || invalid" @click="load()">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          Actualizar
        </Button>
        <Button size="sm" as-child>
          <NuxtLink to="/documentos/elaborar-contrato"><FilePlus2 class="h-4 w-4" /> Elaborar contrato</NuxtLink>
        </Button>
      </div>
    </div>

    <!-- Filtros -->
    <div class="space-y-3 rounded-xl border border-harbor-gray bg-harbor-pure-white p-4">
      <div class="grid grid-cols-2 gap-3 md:grid-cols-6">
        <ContractsField label="CTO" for="ct-number">
          <Input id="ct-number" v-model="filters.contractNumber" class="font-mono" placeholder="450A" maxlength="20" autocomplete="off" />
        </ContractsField>
        <ContractsField class="md:col-span-2" label="Unidad" for="ct-unit">
          <Input id="ct-unit" v-model="filters.unit" placeholder="Nombre del conjunto" maxlength="100" autocomplete="off" />
        </ContractsField>
        <ContractsField label="Apartamento" for="ct-apartment">
          <Input id="ct-apartment" v-model="filters.apartment" class="font-mono" maxlength="20" autocomplete="off" />
        </ContractsField>
        <ContractsField label="Día de pago" for="ct-payday" hint="Al propietario" :error="filterErrors.ownerPaymentDay">
          <Input id="ct-payday" v-model="filters.ownerPaymentDay" type="number" min="1" max="31" />
        </ContractsField>
        <ContractsField label="Día de recaudo" for="ct-cutoff" hint="Del arrendatario" :error="filterErrors.cutoffDay">
          <Input id="ct-cutoff" v-model="filters.cutoffDay" type="number" min="1" max="31" />
        </ContractsField>
      </div>
      <div class="flex flex-wrap items-start gap-3">
        <ContractsField label="Inicio del contrato" for="ct-start-from" :error="filterErrors.start">
          <div class="flex items-center gap-2 text-xs text-harbor-black/50">
            <Input id="ct-start-from" v-model="filters.startFrom" class="w-36" type="date" aria-label="Inicio desde" />
            a
            <Input v-model="filters.startTo" class="w-36" type="date" aria-label="Inicio hasta" />
          </div>
        </ContractsField>
        <ContractsField label="Elaborado" for="ct-created-from" :error="filterErrors.created">
          <div class="flex items-center gap-2 text-xs text-harbor-black/50">
            <Input id="ct-created-from" v-model="filters.createdFrom" class="w-36" type="date" aria-label="Elaborado desde" />
            a
            <Input v-model="filters.createdTo" class="w-36" type="date" aria-label="Elaborado hasta" />
          </div>
        </ContractsField>
        <div class="flex flex-col gap-1.5 pt-5 text-sm text-harbor-black">
          <label class="flex items-center gap-2"><input v-model="filters.onlyPartial" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark"> Solo parciales</label>
          <label class="flex items-center gap-2"><input v-model="filters.onHold" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark"> Solo «No pagar»</label>
        </div>
        <Button v-if="hasFilters || invalid" class="ml-auto mt-5" variant="ghost" size="sm" @click="clearFilters">Limpiar</Button>
      </div>
    </div>

    <div
      v-if="error"
      class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-3 py-3 text-sm text-harbor-error"
      role="alert"
    >
      {{ error }}
    </div>

    <!-- Tabla -->
    <div class="overflow-x-auto rounded-xl border border-harbor-gray bg-harbor-pure-white">
      <table class="w-full text-sm">
        <thead class="border-b border-harbor-gray bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-2.5 py-3">CTO</th>
            <th class="px-2.5 py-3">Unidad</th>
            <th class="px-2.5 py-3">Apto</th>
            <th class="px-2.5 py-3">Propietario</th>
            <th class="px-2.5 py-3">Arrendatario</th>
            <th class="px-2.5 py-3">Inicio</th>
            <th class="px-2.5 py-3">Estado</th>
            <th class="px-2.5 py-3">Elaborado</th>
            <th class="px-2.5 py-3">Archivos</th>
            <th class="px-2.5 py-3 text-right">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading && !items.length">
            <td colspan="10" class="px-4 py-10 text-center text-harbor-black/50">
              <Loader2 class="mx-auto h-5 w-5 animate-spin" />
            </td>
          </tr>
          <tr v-else-if="!items.length">
            <td colspan="10" class="px-4 py-10 text-center text-harbor-black/50">
              {{ hasFilters ? 'Ningún contrato coincide con los filtros.' : 'Aún no hay contratos elaborados.' }}
            </td>
          </tr>
          <tr
            v-for="c in items"
            :key="`${c.side}-${c.id}`"
            class="border-b border-harbor-gray/60 last:border-0 hover:bg-harbor-surface-gray/30"
            :class="{ 'opacity-60': loading }"
          >
            <td class="whitespace-nowrap px-2.5 py-3 font-mono font-bold text-harbor-black">{{ c.cto }}</td>
            <td class="px-2.5 py-3 text-harbor-black">{{ c.residentialComplexName ?? '—' }}</td>
            <td class="whitespace-nowrap px-2.5 py-3 font-mono">{{ c.apartment }}</td>
            <td class="px-2.5 py-3">
              <p>{{ c.ownerName ?? '—' }}</p>
              <p v-if="c.ownerPaymentDay" class="whitespace-nowrap text-xs text-harbor-black/50">Pago: día {{ c.ownerPaymentDay }}</p>
            </td>
            <td class="px-2.5 py-3">
              <p>{{ c.tenantName ?? '—' }}</p>
              <p v-if="c.cutoffDay" class="whitespace-nowrap text-xs text-harbor-black/50">Recaudo: día {{ c.cutoffDay }}</p>
            </td>
            <td class="px-2.5 py-3">{{ formatDateOnly(c.startDate) }}</td>
            <td class="px-2.5 py-3">
              <div class="flex flex-col items-start gap-1 whitespace-nowrap">
                <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CONTRACT_STATUS_CLASSES[c.status]">
                  {{ CONTRACT_STATUS_LABELS[c.status] }}
                </span>
                <span v-if="c.missing" class="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                  Falta {{ CONTRACT_SIDE_LABELS[c.missing].toLowerCase() }}
                </span>
                <span v-if="c.paymentHold" class="inline-flex items-center gap-1 rounded-full bg-harbor-error/10 px-2 py-0.5 text-xs font-semibold text-harbor-error" :title="c.paymentHold">
                  <Ban class="h-3 w-3" /> No pagar
                </span>
              </div>
            </td>
            <td class="px-2.5 py-3" :title="formatDateTime(c.createdAt)">
              <p>{{ formatDateOnly(bogotaDate(c.createdAt)) }}</p>
              <p v-if="c.createdByName" class="text-xs text-harbor-black/50">{{ c.createdByName }}</p>
            </td>
            <td class="whitespace-nowrap px-2.5 py-3 text-xs">
              <span v-if="!c.hasDocuments" class="text-harbor-black/50" title="Se generan desde la ficha">Sin generar</span>
              <Button
                v-else
                variant="ghost"
                size="sm"
                class="-ml-3 text-xs"
                :title="c.filesAvailable ? (c.side === 'owner' ? 'Descargar el contrato de administración' : 'Descargar contrato y carta') : 'Se generan de nuevo al descargar (unos segundos)'"
                :aria-label="`Descargar documentos del CTO ${c.cto}`"
                @click="openDocuments(c)"
              >
                <Download class="h-4 w-4" />
                <span :class="c.filesAvailable ? 'font-semibold text-emerald-700' : 'text-harbor-black/50'">{{ c.filesAvailable ? 'Vigentes' : 'Se regeneran' }}</span>
              </Button>
            </td>
            <td class="px-2.5 py-3">
              <div class="flex flex-col items-end">
                <Button variant="ghost" size="sm" as-child>
                  <NuxtLink :to="`/documentos/contratos/${c.id}`"><Eye class="h-4 w-4" /> Ver</NuxtLink>
                </Button>
                <Button v-if="c.missing" variant="ghost" size="sm" as-child>
                  <NuxtLink :to="completeLink(c)"><Link2 class="h-4 w-4" /> Completar</NuxtLink>
                </Button>
              </div>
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

    <ContractsDocumentsDialog v-model:open="docsOpen" :contract-id="docsContract?.id ?? null" :cto="docsContract?.cto ?? ''" :side="docsContract?.side ?? 'lease'" />
  </div>
</template>
