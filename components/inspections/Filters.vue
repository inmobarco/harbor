<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { Search, X } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { Button } from '~/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { todayInBogota } from '~/lib/inspections'
import { INSPECTION_STATUSES, PDF_FILTER_CHIPS } from '~/types/inspection'
import type { InspectionPdfStatus, InspectionStatus } from '~/types/inspection'

defineProps<{
  /** from es posterior a to: la API responderia 422. */
  rangeInvalid: boolean
}>()

const { filters, setFilters, resetFilters, advisorOptions } = useInspections()

const search = ref(filters.value.q)
const applySearch = useDebounceFn((q: string) => setFilters({ q }), 300)
watch(search, q => applySearch(q))
// Si "Limpiar filtros" vacia la busqueda, vaciar tambien la caja
watch(() => filters.value.q, q => { if (q !== search.value.trim()) search.value = q })

function toggleStatus(s: InspectionStatus) {
  const current = filters.value.status
  setFilters({ status: current.includes(s) ? current.filter(x => x !== s) : [...current, s] })
}

/** Un chip puede cubrir varios estados ("En proceso" = pending + generating). */
function pdfChipOn(statuses: InspectionPdfStatus[]) {
  return statuses.every(s => filters.value.pdfStatus.includes(s))
}

function togglePdf(statuses: InspectionPdfStatus[]) {
  const current = filters.value.pdfStatus
  setFilters({
    pdfStatus: pdfChipOn(statuses)
      ? current.filter(s => !statuses.includes(s))
      : [...new Set([...current, ...statuses])],
  })
}

// radix Select no admite value vacio: 'all' representa "todos los asesores"
const ALL = 'all'

function onAdvisor(value: any) {
  setFilters({ advisorId: value === ALL ? null : Number(value) })
}

const today = todayInBogota()

const hasFilters = computed(() =>
  !!filters.value.q || filters.value.status.length > 0 || filters.value.pdfStatus.length > 0 || filters.value.advisorId !== null
  || !!filters.value.from || !!filters.value.to
)

function clear() {
  search.value = ''
  resetFilters()
}

function chipClass(on: boolean) {
  return on
    ? 'bg-harbor-black border-harbor-black text-white'
    : 'bg-harbor-pure-white border-harbor-gray text-harbor-black/70 hover:border-harbor-black/40'
}
</script>

<template>
  <div class="flex flex-col gap-2 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
    <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div class="relative w-72">
        <Search class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-harbor-black/40" />
        <Input v-model="search" placeholder="Inmueble, referencia o unidad..." class="h-9 pl-9" aria-label="Buscar inventarios" />
      </div>

      <div class="flex items-center gap-1.5">
        <span class="mr-1 text-xs font-semibold text-harbor-black/50">Estado</span>
        <button
          v-for="s in INSPECTION_STATUSES"
          :key="s.value"
          type="button"
          class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
          :class="chipClass(filters.status.includes(s.value))"
          :aria-pressed="filters.status.includes(s.value)"
          @click="toggleStatus(s.value)"
        >
          {{ s.label }}
        </button>
      </div>

      <div class="flex items-center gap-1.5">
        <span class="mr-1 text-xs font-semibold text-harbor-black/50">PDF</span>
        <button
          v-for="c in PDF_FILTER_CHIPS"
          :key="c.key"
          type="button"
          class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
          :class="chipClass(pdfChipOn(c.statuses))"
          :aria-pressed="pdfChipOn(c.statuses)"
          @click="togglePdf(c.statuses)"
        >
          {{ c.label }}
        </button>
      </div>

      <div class="w-52">
        <Select :model-value="filters.advisorId !== null ? String(filters.advisorId) : ALL" @update:model-value="onAdvisor">
          <SelectTrigger class="h-9 text-sm" aria-label="Asesor">
            <SelectValue placeholder="Asesor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">Todos los asesores</SelectItem>
            <SelectItem v-for="a in advisorOptions" :key="a.id" :value="String(a.id)">{{ a.name }}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div class="flex items-center gap-1.5 text-sm">
        <span class="mr-1 text-xs font-semibold text-harbor-black/50">Recibidos</span>
        <label class="sr-only" for="insp-from">Desde</label>
        <Input
          id="insp-from"
          type="date"
          :model-value="filters.from"
          :max="filters.to || today"
          class="h-9 w-40"
          :class="{ 'border-harbor-error': rangeInvalid }"
          @update:model-value="v => setFilters({ from: String(v ?? '') })"
        />
        <span class="text-harbor-black/40">a</span>
        <label class="sr-only" for="insp-to">Hasta</label>
        <Input
          id="insp-to"
          type="date"
          :model-value="filters.to"
          :min="filters.from || undefined"
          :max="today"
          class="h-9 w-40"
          :class="{ 'border-harbor-error': rangeInvalid }"
          @update:model-value="v => setFilters({ to: String(v ?? '') })"
        />
      </div>

      <Button v-if="hasFilters" variant="ghost" size="sm" class="ml-auto" @click="clear">
        <X class="h-4 w-4" />
        Limpiar filtros
      </Button>
    </div>
    <p v-if="rangeInvalid" class="text-xs text-harbor-error" role="alert">
      La fecha inicial es posterior a la final.
    </p>
  </div>
</template>
