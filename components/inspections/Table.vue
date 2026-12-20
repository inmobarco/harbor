<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight, ExternalLink, ImageUp, LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import { formatAgo, formatDateTime, pendingMedia, referenceLine } from '~/lib/inspections'
import { reportTypeLabel, unsignedReasonLabel } from '~/types/inspection'
import type { InspectionSummary } from '~/types/inspection'

const props = defineProps<{
  items: InspectionSummary[]
  total: number
  offset: number
  pageSize: number
  now: number
  selectedId: string | null
  loading: boolean
  /** Inventario cuyo PDF se esta pidiendo desde la tabla. */
  pdfBusyId: string | null
}>()

const emit = defineEmits<{ select: [id: string]; page: [offset: number]; openPdf: [id: string] }>()

const COLUMNS = [
  { label: 'Recibido' },
  { label: 'Inmueble' },
  { label: 'Tipo' },
  { label: 'Asesor' },
  { label: 'Estado' },
  { label: 'Fotos', class: 'text-right' },
  { label: 'Novedades', class: 'text-right' },
  { label: 'Firma' },
  { label: 'PDF' },
]

const rangeLabel = computed(() => {
  if (!props.total) return '0'
  const first = props.offset + 1
  const last = Math.min(props.offset + props.items.length, props.total)
  return `${first}–${last} de ${props.total}`
})

const hasPrev = computed(() => props.offset > 0)
const hasNext = computed(() => props.offset + props.items.length < props.total)

function isStuck(r: InspectionSummary) {
  return r.status === 'receiving' && pendingMedia(r) > 0
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-harbor-gray bg-harbor-pure-white">
    <div class="overflow-x-auto">
      <table class="w-full text-sm" :aria-busy="loading">
        <thead class="border-b border-harbor-gray bg-harbor-neutral-white text-left">
          <tr>
            <th
              v-for="col in COLUMNS"
              :key="col.label"
              scope="col"
              class="whitespace-nowrap px-3 py-2.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/50"
              :class="col.class"
            >
              {{ col.label }}
            </th>
          </tr>
        </thead>
        <tbody :class="{ 'opacity-60': loading && items.length }">
          <tr v-if="loading && !items.length">
            <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-harbor-black/50">Cargando inventarios...</td>
          </tr>
          <tr v-else-if="!items.length">
            <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-harbor-black/50">No hay inventarios que coincidan con los filtros.</td>
          </tr>
          <tr
            v-for="r in items"
            :key="r.id"
            tabindex="0"
            class="cursor-pointer border-b border-harbor-gray/60 transition-colors last:border-0 hover:bg-harbor-blue/5 focus:outline-none focus-visible:bg-harbor-blue/10"
            :class="{ 'bg-harbor-blue/10': selectedId === r.id }"
            @click="emit('select', r.id)"
            @keydown.enter="emit('select', r.id)"
          >
            <td class="whitespace-nowrap px-3 py-2.5 text-harbor-black/70">{{ formatDateTime(r.createdAt) }}</td>
            <td class="max-w-[320px] px-3 py-2.5">
              <p class="truncate font-semibold text-harbor-black" :title="r.propertyLabel">{{ r.propertyLabel || 'Sin inmueble' }}</p>
              <p v-if="referenceLine(r)" class="truncate font-mono text-xs text-harbor-black/50">{{ referenceLine(r) }}</p>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-harbor-black/80">{{ reportTypeLabel(r.reportType) }}</td>
            <td class="whitespace-nowrap px-3 py-2.5 text-harbor-black/80">
              {{ r.advisor?.name || (r.advisor ? `Usuario ${r.advisor.id}` : '—') }}
            </td>
            <td class="px-3 py-2.5">
              <InspectionsStatusPill :status="r.status" />
              <p v-if="r.status === 'receiving'" class="mt-0.5 whitespace-nowrap text-xs text-harbor-black/50">
                {{ formatAgo(r.createdAt, now) }}
              </p>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
              <span
                v-if="isStuck(r)"
                class="inline-flex items-center gap-1 font-semibold text-amber-700"
                :title="`Faltan ${pendingMedia(r)} fotos por subir`"
              >
                <ImageUp class="h-3.5 w-3.5" />
                {{ r.confirmedMedia }}/{{ r.totalMedia }}
              </span>
              <span v-else class="text-harbor-black/70">{{ r.totalMedia }}</span>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5 text-right">
              <span
                v-if="r.checklistVersion === 0"
                class="text-xs italic text-harbor-black/40"
                title="Inventario anterior al checklist: no tiene elementos"
              >
                Sin checklist
              </span>
              <span
                v-else-if="r.defectsCount > 0"
                class="inline-flex items-center gap-1 rounded-full bg-harbor-warning/15 px-2 py-0.5 text-xs font-bold text-amber-700"
              >
                <TriangleAlert class="h-3 w-3" />
                {{ r.defectsCount }}
              </span>
              <span v-else class="text-harbor-black/30">0</span>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5">
              <span v-if="r.signed" class="text-xs font-semibold text-emerald-700">Firmado</span>
              <span
                v-else-if="r.unsignedReason"
                class="text-xs font-semibold text-amber-700"
                :title="unsignedReasonLabel(r.unsignedReason, true)"
              >
                {{ unsignedReasonLabel(r.unsignedReason) }}
              </span>
              <span v-else-if="r.status === 'receiving'" class="text-harbor-black/30">—</span>
              <span v-else class="text-xs italic text-harbor-black/40" title="Inventario anterior a la firma">Sin firma</span>
            </td>
            <td class="whitespace-nowrap px-3 py-2.5">
              <div class="flex items-center gap-1.5">
                <InspectionsPdfPill v-if="r.pdfStatus" :status="r.pdfStatus" />
                <span v-else class="text-harbor-black/30">—</span>
                <button
                  v-if="r.pdfStatus === 'ready'"
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold text-harbor-blue-dark hover:bg-harbor-blue/10 disabled:opacity-50"
                  :disabled="pdfBusyId === r.id"
                  :aria-label="`Ver el PDF de ${r.propertyLabel}`"
                  @click.stop="emit('openPdf', r.id)"
                  @keydown.enter.stop
                >
                  <LoaderCircle v-if="pdfBusyId === r.id" class="h-3.5 w-3.5 animate-spin" />
                  <ExternalLink v-else class="h-3.5 w-3.5" />
                  Ver
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="flex items-center justify-between border-t border-harbor-gray px-4 py-2.5 text-xs text-harbor-black/60">
      <span>{{ rangeLabel }}</span>
      <div v-if="hasPrev || hasNext" class="flex items-center gap-1">
        <button
          type="button"
          class="inline-flex items-center gap-0.5 rounded-md px-2 py-1 font-bold text-harbor-blue-dark hover:bg-harbor-blue/10 disabled:cursor-not-allowed disabled:text-harbor-black/30 disabled:hover:bg-transparent"
          :disabled="!hasPrev || loading"
          @click="emit('page', Math.max(0, offset - pageSize))"
        >
          <ChevronLeft class="h-4 w-4" />
          Anterior
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-0.5 rounded-md px-2 py-1 font-bold text-harbor-blue-dark hover:bg-harbor-blue/10 disabled:cursor-not-allowed disabled:text-harbor-black/30 disabled:hover:bg-transparent"
          :disabled="!hasNext || loading"
          @click="emit('page', offset + pageSize)"
        >
          Siguiente
          <ChevronRight class="h-4 w-4" />
        </button>
      </div>
    </div>
  </div>
</template>
