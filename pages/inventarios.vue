<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useNow } from '@vueuse/core'
import { RefreshCw } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import type { InspectionDeleteResult } from '~/types/inspection'

definePageMeta({ layout: 'default' })

const {
  items, total, offset, pageSize, loading, error, loadedAt, filters,
  fetchList, fetchAdvisors, openPdf,
} = useInspections()

const notice = ref<string | null>(null)

// "hace X h" de los inventarios en sincronizacion, sin volver a pedir datos
const nowDate = useNow({ interval: 60_000 })
const now = computed(() => nowDate.value.getTime())

/** La API responde 422 si from es posterior a to: no se pide. */
const rangeInvalid = computed(() =>
  !!filters.value.from && !!filters.value.to && filters.value.from > filters.value.to
)

onMounted(() => {
  if (!rangeInvalid.value) fetchList()
  fetchAdvisors()
})

// Los filtros los aplica el servidor. setFilters ya devuelve a la primera pagina.
watch(filters, () => {
  if (!rangeInvalid.value) fetchList({ offset: 0 })
}, { deep: true })

function goToPage(nextOffset: number) {
  fetchList({ offset: nextOffset })
}

const selectedId = ref<string | null>(null)
const drawerOpen = ref(false)
const selected = computed(() => items.value.find(r => r.id === selectedId.value) ?? null)

function select(id: string) {
  selectedId.value = id
  drawerOpen.value = true
}

watch(drawerOpen, (isOpen) => { if (!isOpen) selectedId.value = null })

// ─── PDF desde la tabla ──────────────────────────────────────────────────────
const pdfBusyId = ref<string | null>(null)
const pdfError = ref<string | null>(null)

async function viewPdf(id: string) {
  if (pdfBusyId.value) return
  pdfBusyId.value = id
  pdfError.value = null
  try {
    await openPdf(id, 'view')
  } catch (err: any) {
    pdfError.value = err?.message || 'No se pudo abrir el PDF'
  } finally {
    pdfBusyId.value = null
  }
}

// ─── Eliminar ─────────────────────────────────────────────────────────────────
/**
 * Cierra el panel y recarga la pagina: cambia el total. Si era el ultimo de
 * la pagina, vuelve a la anterior.
 */
async function onDeleted(result: InspectionDeleteResult, label: string) {
  drawerOpen.value = false
  notice.value = `Se eliminó el inventario de ${label}. Se borraron ${result.r2Objects} archivos del almacenamiento.`
  const lastOnPage = items.value.length === 1 && offset.value > 0
  await fetchList({ offset: lastOnPage ? Math.max(0, offset.value - pageSize) : offset.value })
}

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
        <h1 class="text-2xl font-bold text-harbor-black">Inventarios de inspección</h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">
          Inventarios que los asesores levantan en la app, del más reciente al más antiguo.
          <template v-if="loadedLabel">Actualizado {{ loadedLabel }}.</template>
        </p>
      </div>
      <Button variant="outline" size="sm" :disabled="loading || rangeInvalid" @click="fetchList()">
        <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
        Actualizar
      </Button>
    </div>

    <InspectionsFilters :range-invalid="rangeInvalid" />

    <div
      v-if="error"
      class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error"
      role="alert"
    >
      {{ error }}
    </div>

    <div
      v-if="notice"
      class="flex items-center justify-between gap-3 rounded-xl border border-harbor-success/40 bg-harbor-success/10 px-4 py-3 text-sm text-emerald-800"
      role="status"
    >
      {{ notice }}
      <button type="button" class="font-bold underline" @click="notice = null">Cerrar</button>
    </div>

    <div
      v-if="pdfError"
      class="flex items-center justify-between gap-3 rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error"
      role="alert"
    >
      {{ pdfError }}
      <button type="button" class="font-bold underline" @click="pdfError = null">Cerrar</button>
    </div>

    <InspectionsTable
      :items="items"
      :total="total"
      :offset="offset"
      :page-size="pageSize"
      :now="now"
      :selected-id="selectedId"
      :loading="loading"
      :pdf-busy-id="pdfBusyId"
      @select="select"
      @page="goToPage"
      @open-pdf="viewPdf"
    />

    <InspectionsDrawer
      v-model:open="drawerOpen"
      :report-id="selectedId"
      :summary="selected"
      :now="now"
      @deleted="onDeleted"
    />
  </div>
</template>
