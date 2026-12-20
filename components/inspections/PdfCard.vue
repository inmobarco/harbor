<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { Download, ExternalLink, FileText, LoaderCircle, RotateCcw } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatBytes, formatDateTime, pdfInfoFromLink } from '~/lib/inspections'
import { isPdfInProgress } from '~/types/inspection'
import type { InspectionPdfInfo } from '~/types/inspection'

const props = defineProps<{
  reportId: string
  /** Estado del inventario: sin entregar no hay PDF. */
  reportStatus: string
  pdf: InspectionPdfInfo
}>()

/** Estado nuevo del PDF (sondeo o reintento), para que el panel lo refleje. */
const emit = defineEmits<{ update: [pdf: InspectionPdfInfo] }>()

const { fetchPdf, retryPdf, openPdf } = useInspections()

const busy = ref<'view' | 'download' | 'retry' | null>(null)
const error = ref<string | null>(null)
/** Solo /pdf lo trae: hora del siguiente intento tras un fallo. */
const nextAttemptAt = ref<string | null>(null)

const POLL_MS = 10_000
let polling = false

/** Pregunta el estado a /pdf. No se pide el detalle: regeneraria todas las URL de las fotos. */
async function poll() {
  if (polling) return
  polling = true
  const id = props.reportId
  try {
    const link = await fetchPdf(id)
    if (id !== props.reportId) return
    nextAttemptAt.value = link.nextAttemptAt
    emit('update', pdfInfoFromLink(link))
  } catch {
    // Un fallo del sondeo no se muestra: el siguiente lo reintenta
  } finally {
    polling = false
  }
}

const inProgress = computed(() => isPdfInProgress(props.pdf.status))

// Mientras el servidor lo genera, se vuelve a preguntar cada pocos segundos
useIntervalFn(() => { if (inProgress.value) poll() }, POLL_MS)

watch(() => props.reportId, () => {
  error.value = null
  nextAttemptAt.value = null
  // pending tras un fallo: /pdf dice cuando es el siguiente intento
  if (inProgress.value) poll()
}, { immediate: true })

async function run(kind: 'view' | 'download') {
  if (busy.value) return
  busy.value = kind
  error.value = null
  try {
    await openPdf(props.reportId, kind)
  } catch (err: any) {
    error.value = err?.message || 'No se pudo abrir el PDF'
  } finally {
    busy.value = null
  }
}

async function retry() {
  if (busy.value) return
  busy.value = 'retry'
  error.value = null
  try {
    const status = await retryPdf(props.reportId)
    emit('update', { status, attempts: 0, error: null, generatedAt: null, sizeBytes: null })
    nextAttemptAt.value = null
  } catch (err: any) {
    error.value = err?.message || 'No se pudo reintentar el PDF'
    // Un 409 puede significar que otra persona ya lo reintento: refrescar el estado
    poll()
  } finally {
    busy.value = null
  }
}

const timeFormat = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' })
const nextAttemptLabel = computed(() =>
  nextAttemptAt.value ? timeFormat.format(new Date(nextAttemptAt.value)) : null
)
</script>

<template>
  <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h3 class="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
        <FileText class="h-3.5 w-3.5" />
        PDF del inventario
      </h3>
      <InspectionsPdfPill v-if="pdf.status" :status="pdf.status" />
    </div>

    <p v-if="reportStatus !== 'submitted'" class="text-sm text-harbor-black/50">
      Se genera cuando el asesor entrega el inventario.
    </p>
    <p v-else-if="!pdf.status" class="text-sm text-harbor-black/50">
      Inventario anterior a la firma: no tiene PDF.
    </p>

    <template v-else-if="pdf.status === 'ready'">
      <p class="text-sm text-harbor-black/70">
        Generado {{ formatDateTime(pdf.generatedAt) }}<template v-if="pdf.sizeBytes !== null"> · {{ formatBytes(pdf.sizeBytes) }}</template>
      </p>
      <div class="mt-3 flex flex-wrap gap-2">
        <Button size="sm" :disabled="busy !== null" @click="run('view')">
          <LoaderCircle v-if="busy === 'view'" class="h-4 w-4 animate-spin" />
          <ExternalLink v-else class="h-4 w-4" />
          Ver PDF
        </Button>
        <Button variant="outline" size="sm" :disabled="busy !== null" @click="run('download')">
          <LoaderCircle v-if="busy === 'download'" class="h-4 w-4 animate-spin" />
          <Download v-else class="h-4 w-4" />
          Descargar
        </Button>
      </div>
    </template>

    <template v-else-if="inProgress">
      <p class="text-sm text-harbor-black/70">
        <template v-if="pdf.status === 'generating'">Generándose (intento {{ pdf.attempts }}).</template>
        <template v-else-if="pdf.attempts > 0">
          Falló el intento {{ pdf.attempts }}.<template v-if="nextAttemptLabel"> El siguiente es a las {{ nextAttemptLabel }}.</template>
        </template>
        <template v-else>En cola: el servidor lo genera en unos minutos.</template>
      </p>
      <p class="mt-1 text-xs text-harbor-black/50">El estado se actualiza solo mientras este panel esté abierto.</p>
      <p v-if="pdf.error" class="mt-2 whitespace-pre-line break-words rounded-lg bg-harbor-neutral-white px-3 py-2 font-mono text-xs text-harbor-black/70">
        {{ pdf.error }}
      </p>
    </template>

    <template v-else-if="pdf.status === 'failed'">
      <p class="text-sm text-harbor-error">
        No se pudo generar tras {{ pdf.attempts }} {{ pdf.attempts === 1 ? 'intento' : 'intentos' }}.
      </p>
      <p v-if="pdf.error" class="mt-2 whitespace-pre-line break-words rounded-lg bg-harbor-error/5 px-3 py-2 font-mono text-xs text-harbor-black/80">
        {{ pdf.error }}
      </p>
      <p class="mt-2 text-xs text-harbor-black/50">
        Si el error fue del generador o del almacenamiento, basta con reintentar. Si falta una foto o la firma, el reintento volverá a fallar.
      </p>
      <Button variant="outline" size="sm" class="mt-3" :disabled="busy !== null" @click="retry">
        <LoaderCircle v-if="busy === 'retry'" class="h-4 w-4 animate-spin" />
        <RotateCcw v-else class="h-4 w-4" />
        Reintentar
      </Button>
    </template>

    <p v-if="error" class="mt-2 text-sm text-harbor-error" role="alert">{{ error }}</p>
  </div>
</template>
