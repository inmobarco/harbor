<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import {
  DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle,
} from 'reka-ui'
import { Check, ExternalLink, ImageUp, Info, KeyRound, LoaderCircle, Minus, RefreshCw, Trash2, X } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import {
  areaPhotoGroups, formatAgo, formatDateTime, formatDay, isPhotoReady, pendingMedia, photoEntries, referenceLine,
} from '~/lib/inspections'
import { itemName } from '~/lib/inspectionChecklist'
import { canDeleteInspection, isDefect, reportTypeLabel } from '~/types/inspection'
import type {
  InspectionDeleteResult, InspectionDetail, InspectionMedia, InspectionPdfInfo, InspectionSummary,
} from '~/types/inspection'

const props = defineProps<{
  reportId: string | null
  /** Fila del listado: pinta el encabezado mientras llega el detalle. */
  summary: InspectionSummary | null
  now: number
}>()

const open = defineModel<boolean>('open', { default: false })
/** El inventario se elimino: el padre cierra el panel y recarga el listado. */
const emit = defineEmits<{ deleted: [result: InspectionDeleteResult, label: string] }>()

const { fetchDetail, openPdf } = useInspections()

const tab = ref<'resumen' | 'secciones' | 'historial'>('resumen')
const onlyDefects = ref(false)

const detail = ref<InspectionDetail | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
/** Recarga en segundo plano para renovar las URL de las fotos. */
const refreshing = ref(false)
const refreshError = ref<string | null>(null)

/** Fotos que fallaron aun con URL recien pedidas. */
const brokenIds = ref(new Set<string>())
/**
 * Cuando una foto provoco una recarga. Si vuelve a fallar poco despues, con
 * URL recien pedidas, se da por rota.
 */
let retriedAt = new Map<string, number>()
const RETRY_WINDOW_MS = 5 * 60_000

// Una respuesta del inventario anterior no debe pintarse en el nuevo
let seq = 0
let refreshPromise: Promise<void> | null = null

async function load(id: string) {
  const mySeq = ++seq
  refreshPromise = null
  refreshing.value = false
  detail.value = null
  error.value = null
  refreshError.value = null
  loading.value = true
  try {
    const data = await fetchDetail(id)
    if (mySeq === seq) detail.value = data
  } catch (err: any) {
    if (mySeq === seq) error.value = err?.message || 'Error al cargar el inventario'
  } finally {
    if (mySeq === seq) loading.value = false
  }
}

/** Vuelve a pedir el detalle sin vaciar el panel. Varias llamadas a la vez comparten la misma peticion. */
function refresh(): Promise<void> {
  if (refreshPromise) return refreshPromise
  const id = detail.value?.id
  if (!id) return Promise.resolve()
  const mySeq = seq
  refreshing.value = true
  refreshError.value = null
  refreshPromise = fetchDetail(id)
    .then((data) => { if (mySeq === seq) detail.value = data })
    .catch((err: any) => { if (mySeq === seq) refreshError.value = err?.message || 'No se pudieron renovar las fotos' })
    .finally(() => {
      if (mySeq === seq) {
        refreshing.value = false
        refreshPromise = null
      }
    })
  return refreshPromise
}

watch(() => [open.value, props.reportId] as const, ([isOpen, id], previous) => {
  if (!isOpen || !id) return
  if (previous?.[1] !== id) {
    tab.value = 'resumen'
    onlyDefects.value = false
  }
  brokenIds.value = new Set()
  retriedAt = new Map()
  load(id)
}, { immediate: true })

// ─── URL firmadas (15 min) ─────────────────────────────────────────────────────
const REFRESH_MARGIN_MS = 60_000

function isExpiring(): boolean {
  const expiresAt = detail.value?.expiresAt
  if (!expiresAt) return false
  return Date.parse(expiresAt) - Date.now() < REFRESH_MARGIN_MS
}

const hasReadyPhotos = computed(() =>
  !!detail.value?.areas.some(a => a.media.some(isPhotoReady))
)

// Se renuevan solas mientras el panel este abierto
useIntervalFn(() => {
  if (open.value && hasReadyPhotos.value && !refreshing.value && isExpiring()) refresh()
}, 30_000)

/**
 * Una imagen que falla puede ser una URL vencida (p. ej. el equipo estuvo
 * suspendido): se recarga una vez. Si vuelve a fallar, se marca como rota.
 */
function onImageError(mediaId: string) {
  const last = retriedAt.get(mediaId)
  if (last !== undefined && Date.now() - last < RETRY_WINDOW_MS) {
    brokenIds.value = new Set(brokenIds.value).add(mediaId)
    return
  }
  retriedAt.set(mediaId, Date.now())
  refresh()
}

function findMedia(mediaId: string): InspectionMedia | null {
  for (const area of detail.value?.areas ?? []) {
    const m = area.media.find(x => x.id === mediaId)
    if (m) return m
  }
  return null
}

/** Antes de usar un enlace, se asegura de que siga vigente. */
async function freshMedia(mediaId: string): Promise<InspectionMedia | null> {
  if (isExpiring()) await refresh()
  return findMedia(mediaId)
}

async function download(mediaId: string) {
  const m = await freshMedia(mediaId)
  // download_url trae Content-Disposition: attachment, el navegador no sale de Harbor
  if (m?.downloadUrl) window.location.href = m.downloadUrl
}

async function openInNewTab(mediaId: string) {
  const m = await freshMedia(mediaId)
  if (m?.url) window.open(m.url, '_blank', 'noopener')
}

// ─── Visor ────────────────────────────────────────────────────────────────────
const entries = computed(() => photoEntries(detail.value?.areas ?? []))
const viewerOpen = ref(false)
const viewerMediaId = ref<string | null>(null)

function openPhoto(mediaId: string) {
  viewerMediaId.value = mediaId
  viewerOpen.value = true
}

// ─── Datos del panel ──────────────────────────────────────────────────────────
/** Lo que se sabe del inventario: el detalle, o la fila mientras llega. */
const head = computed(() => detail.value ?? props.summary)

// ─── PDF ──────────────────────────────────────────────────────────────────────
const pdfStatus = computed(() => detail.value?.pdf.status ?? props.summary?.pdfStatus ?? null)
const headerPdfBusy = ref(false)
const headerPdfError = ref<string | null>(null)

async function viewPdfFromHeader() {
  if (!props.reportId || headerPdfBusy.value) return
  headerPdfBusy.value = true
  headerPdfError.value = null
  try {
    await openPdf(props.reportId, 'view')
  } catch (err: any) {
    headerPdfError.value = err?.message || 'No se pudo abrir el PDF'
  } finally {
    headerPdfBusy.value = false
  }
}

/**
 * La tarjeta del PDF vio un estado nuevo (sondeo o reintento). Si cambio, se
 * recarga el detalle para traer el evento del historial (pdf_generated,
 * pdf_failed, pdf_retry).
 */
function onPdfUpdate(pdf: InspectionPdfInfo) {
  if (!detail.value) return
  const changed = detail.value.pdf.status !== pdf.status
  detail.value = { ...detail.value, pdf }
  if (changed) refresh()
}

watch(() => props.reportId, () => { headerPdfError.value = null })

// ─── Eliminar ─────────────────────────────────────────────────────────────────
const authStore = useAuthStore()
const deleteOpen = ref(false)

/** Sin entregar: admin y manager. Entregado: solo admin. */
const canDelete = computed(() =>
  !!head.value && canDeleteInspection(head.value.status, authStore.user?.role)
)

function onDeleted(result: InspectionDeleteResult) {
  emit('deleted', result, head.value?.propertyLabel || 'Inventario')
}

const defectItems = computed(() => {
  const out: { key: string; areaName: string; name: string; condition: string | null; notes: string | null; photos: InspectionMedia[] }[] = []
  for (const area of detail.value?.areas ?? []) {
    const groups = areaPhotoGroups(area)
    for (const item of area.items) {
      if (!isDefect(item.condition)) continue
      out.push({
        key: item.id,
        areaName: area.displayName,
        name: itemName(area.areaType, item.itemSlug),
        condition: item.condition,
        notes: item.notes,
        photos: groups.byItem.get(item.id) ?? [],
      })
    }
  }
  return out
})

const visibleAreas = computed(() => {
  const areas = detail.value?.areas ?? []
  return onlyDefects.value ? areas.filter(a => a.items.some(i => isDefect(i.condition))) : areas
})

const services = computed(() => {
  const d = detail.value
  if (!d) return []
  return [
    { label: 'Agua', on: d.hasWater },
    { label: 'Energía', on: d.hasEnergy },
    { label: 'Gas', on: d.hasGas },
  ]
})

const access = computed(() => {
  const d = detail.value
  if (!d) return []
  return [
    { label: 'Llaves', value: d.keysCount },
    { label: 'Controles remotos', value: d.remotesCount },
    { label: 'Tarjetas o tags', value: d.cardsCount },
  ]
})

const facts = computed(() => {
  const d = detail.value
  if (!d) return []
  return [
    { label: 'Contrato', value: d.contractNumber ?? '—', mono: true },
    { label: 'Código Wasi', value: d.propertyIdWasi ?? '—', mono: true },
    { label: 'Terminado en el teléfono', value: formatDateTime(d.deviceCompletedAt), mono: false },
    { label: 'Recibido', value: formatDateTime(d.createdAt), mono: false },
    { label: 'Entregado', value: d.submittedAt ? formatDateTime(d.submittedAt) : 'Aún no', mono: false },
    { label: 'Reenvíos antes de entregar', value: String(d.revision), mono: false },
    ...(d.retentionUntil ? [{ label: 'Se conserva hasta', value: formatDay(d.retentionUntil), mono: false }] : []),
  ]
})

const photoProgress = computed(() => {
  const d = detail.value
  if (!d || !d.totalMedia) return 100
  return Math.round((d.confirmedMedia / d.totalMedia) * 100)
})
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="drawer-fade fixed inset-0 z-50 bg-harbor-black/40" />
      <DialogContent
        class="drawer-slide fixed inset-y-0 right-0 z-50 flex w-[760px] max-w-full flex-col bg-harbor-pure-white shadow-2xl focus:outline-none"
      >
        <!-- Encabezado -->
        <div class="flex flex-col gap-3 border-b border-harbor-gray px-5 pb-3 pt-4">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-bold uppercase tracking-wide text-harbor-blue-dark">
                {{ head ? reportTypeLabel(head.reportType) : 'Inventario' }}
              </p>
              <DialogTitle class="mt-0.5 text-lg font-bold text-harbor-black">
                {{ head?.propertyLabel || (loading ? 'Cargando…' : 'Inventario') }}
              </DialogTitle>
              <DialogDescription class="font-mono text-xs text-harbor-black/50">
                {{ head ? referenceLine(head) || 'Sin referencia' : '' }}
              </DialogDescription>
            </div>
            <DialogClose
              class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-harbor-black/60 hover:bg-harbor-surface-gray"
              aria-label="Cerrar panel"
            >
              <X class="h-4 w-4" />
            </DialogClose>
          </div>

          <div v-if="head" class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <InspectionsStatusPill :status="head.status" />
            <span class="text-harbor-black/70">
              <span class="text-harbor-black/40">Asesor:</span>
              {{ head.advisor?.name || (head.advisor ? `Usuario ${head.advisor.id}` : '—') }}
            </span>
            <span class="text-harbor-black/70">
              <span class="text-harbor-black/40">Fotos:</span>
              {{ head.confirmedMedia }}/{{ head.totalMedia }}
            </span>
            <span class="inline-flex items-center gap-1.5 text-harbor-black/70">
              <span class="text-harbor-black/40">PDF:</span>
              <InspectionsPdfPill :status="pdfStatus" />
            </span>
            <div class="ml-auto flex items-center gap-2">
              <RefreshCw v-if="refreshing" class="h-4 w-4 animate-spin text-harbor-black/40" aria-label="Renovando fotos" />
              <Button v-if="pdfStatus === 'ready'" size="sm" :disabled="headerPdfBusy" @click="viewPdfFromHeader">
                <LoaderCircle v-if="headerPdfBusy" class="h-4 w-4 animate-spin" />
                <ExternalLink v-else class="h-4 w-4" />
                Ver PDF
              </Button>
              <Button
                v-if="canDelete"
                size="sm"
                variant="ghost"
                class="text-harbor-error hover:bg-harbor-error/10 hover:text-harbor-error"
                @click="deleteOpen = true"
              >
                <Trash2 class="h-4 w-4" />
                Eliminar
              </Button>
            </div>
          </div>
          <p v-if="headerPdfError" class="text-sm text-harbor-error" role="alert">{{ headerPdfError }}</p>
        </div>

        <!-- Pestañas -->
        <div v-if="detail" class="flex gap-1 border-b border-harbor-gray px-5" role="tablist">
          <button
            v-for="t in [
              { key: 'resumen', label: 'Resumen', count: null },
              { key: 'secciones', label: 'Secciones', count: detail.areas.length },
              { key: 'historial', label: 'Historial', count: detail.events.length },
            ] as const"
            :key="t.key"
            type="button"
            role="tab"
            :aria-selected="tab === t.key"
            class="-mb-px inline-flex items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-sm font-bold transition-colors"
            :class="tab === t.key ? 'border-harbor-blue text-harbor-black' : 'border-transparent text-harbor-black/50 hover:text-harbor-black'"
            @click="tab = t.key"
          >
            {{ t.label }}
            <span v-if="t.count" class="rounded-full bg-harbor-surface-gray px-1.5 text-[11px] text-harbor-black/60">{{ t.count }}</span>
          </button>
        </div>

        <!-- Cuerpo -->
        <div class="flex-1 overflow-y-auto bg-harbor-neutral-white px-5 py-4">
          <p v-if="loading" class="text-sm text-harbor-black/50">Cargando inventario...</p>
          <div v-else-if="error" class="flex flex-col items-start gap-3">
            <p class="text-sm text-harbor-error" role="alert">{{ error }}</p>
            <Button v-if="reportId" variant="outline" size="sm" @click="reportId && load(reportId)">Reintentar</Button>
          </div>

          <template v-else-if="detail">
            <p v-if="refreshError" class="mb-3 text-sm text-harbor-error" role="alert">
              {{ refreshError }}
              <button type="button" class="ml-1 font-bold underline" @click="refresh">Reintentar</button>
            </p>

            <!-- Resumen -->
            <div v-show="tab === 'resumen'" class="flex flex-col gap-4">
              <div
                v-if="detail.status === 'receiving'"
                class="flex items-start gap-2 rounded-lg border border-harbor-warning/40 bg-harbor-warning/10 px-3 py-2 text-sm text-amber-800"
              >
                <ImageUp class="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  El asesor está sincronizando este inventario ({{ formatAgo(detail.createdAt, now) }}).
                  <template v-if="pendingMedia(detail)">Faltan {{ pendingMedia(detail) }} de {{ detail.totalMedia }} fotos por subir.</template>
                  <template v-else>Todas las fotos llegaron; falta que el asesor lo entregue.</template>
                </span>
              </div>

              <div
                v-if="detail.checklistVersion === 0"
                class="flex items-start gap-2 rounded-lg bg-harbor-surface-gray px-3 py-2 text-sm text-harbor-black/70"
              >
                <Info class="mt-0.5 h-4 w-4 shrink-0" />
                Inventario anterior al checklist: no tiene elementos, llaves ni servicios.
              </div>

              <!-- Datos -->
              <dl class="grid grid-cols-3 gap-x-4 gap-y-3 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3 text-sm">
                <div v-for="f in facts" :key="f.label" class="min-w-0">
                  <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ f.label }}</dt>
                  <dd class="mt-0.5 truncate text-harbor-black/80" :class="{ 'font-mono text-xs leading-5': f.mono }">{{ f.value }}</dd>
                </div>
                <div class="col-span-3">
                  <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Fotos subidas</dt>
                  <dd class="mt-1 flex items-center gap-3">
                    <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-harbor-surface-gray">
                      <div
                        class="h-full rounded-full"
                        :class="photoProgress === 100 ? 'bg-harbor-success' : 'bg-harbor-warning'"
                        :style="{ width: `${photoProgress}%` }"
                      />
                    </div>
                    <span class="text-xs tabular-nums text-harbor-black/60">{{ detail.confirmedMedia }} de {{ detail.totalMedia }}</span>
                  </dd>
                </div>
              </dl>

              <InspectionsPdfCard
                :report-id="detail.id"
                :report-status="detail.status"
                :pdf="detail.pdf"
                @update="onPdfUpdate"
              />

              <InspectionsSignerCard :detail="detail" />

              <!-- Llaves y servicios -->
              <div v-if="detail.checklistVersion > 0" class="grid grid-cols-2 gap-4">
                <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
                  <h3 class="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
                    <KeyRound class="h-3.5 w-3.5" />
                    Accesos entregados
                  </h3>
                  <ul class="flex flex-col gap-1 text-sm">
                    <li v-for="a in access" :key="a.label" class="flex justify-between">
                      <span class="text-harbor-black/70">{{ a.label }}</span>
                      <span v-if="a.value === null" class="italic text-harbor-black/40">Sin diligenciar</span>
                      <span v-else class="font-semibold tabular-nums text-harbor-black">{{ a.value }}</span>
                    </li>
                  </ul>
                  <p v-if="detail.accessNotes" class="mt-2 whitespace-pre-line border-t border-harbor-gray/60 pt-2 text-sm text-harbor-black/70">
                    {{ detail.accessNotes }}
                  </p>
                </div>
                <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
                  <h3 class="mb-2 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Servicios públicos</h3>
                  <ul class="flex flex-col gap-1 text-sm">
                    <li v-for="s in services" :key="s.label" class="flex items-center justify-between">
                      <span class="text-harbor-black/70">{{ s.label }}</span>
                      <span
                        class="inline-flex items-center gap-1 font-semibold"
                        :class="s.on ? 'text-emerald-700' : 'text-harbor-black/40'"
                      >
                        <component :is="s.on ? Check : Minus" class="h-3.5 w-3.5" />
                        {{ s.on ? 'Cuenta con el servicio' : 'No' }}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              <div v-if="detail.generalNotes" class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
                <h3 class="mb-1 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Notas generales</h3>
                <p class="whitespace-pre-line text-sm text-harbor-black/80">{{ detail.generalNotes }}</p>
              </div>

              <!-- Novedades -->
              <div v-if="detail.checklistVersion > 0" class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
                <h3 class="mb-2 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
                  Novedades ({{ defectItems.length }})
                </h3>
                <p v-if="!defectItems.length" class="text-sm text-harbor-black/60">
                  Ningún elemento quedó en Regular o Malo.
                </p>
                <ul v-else class="divide-y divide-harbor-gray/60">
                  <li v-for="d in defectItems" :key="d.key" class="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0">
                    <div class="flex items-start gap-3">
                      <InspectionsConditionPill :condition="d.condition" class="mt-0.5" />
                      <div class="min-w-0 flex-1">
                        <p class="text-sm font-semibold text-harbor-black">
                          {{ d.name }} <span class="font-normal text-harbor-black/50">· {{ d.areaName }}</span>
                        </p>
                        <p v-if="d.notes" class="whitespace-pre-line text-sm text-harbor-black/70">{{ d.notes }}</p>
                      </div>
                    </div>
                    <div v-if="d.photos.length" class="flex flex-wrap gap-2 pl-[4.75rem]">
                      <InspectionsPhotoThumb
                        v-for="m in d.photos"
                        :key="m.id"
                        :media="m"
                        :broken="brokenIds.has(m.id)"
                        @open="openPhoto"
                        @error="onImageError"
                      />
                    </div>
                  </li>
                </ul>
              </div>
            </div>

            <!-- Secciones -->
            <div v-show="tab === 'secciones'" class="flex flex-col gap-3">
              <label v-if="detail.checklistVersion > 0" class="inline-flex items-center gap-2 self-start text-sm font-semibold text-harbor-black/70">
                <input v-model="onlyDefects" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark" />
                Solo novedades
              </label>
              <p v-if="!visibleAreas.length" class="text-sm text-harbor-black/50">
                {{ onlyDefects ? 'Ninguna sección tiene novedades.' : 'Este inventario no tiene secciones.' }}
              </p>
              <InspectionsAreaSection
                v-for="area in visibleAreas"
                :key="area.id"
                :area="area"
                :only-defects="onlyDefects"
                :broken-ids="brokenIds"
                @open="openPhoto"
                @image-error="onImageError"
              />
            </div>

            <!-- Historial -->
            <InspectionsHistory v-if="tab === 'historial'" :events="detail.events" />
          </template>
        </div>

        <InspectionsDeleteDialog
          v-model:open="deleteOpen"
          :target="head && reportId ? { ...head, id: reportId } : null"
          :has-pdf="pdfStatus !== null"
          @deleted="onDeleted"
        />

        <InspectionsPhotoViewer
          v-model:open="viewerOpen"
          v-model:media-id="viewerMediaId"
          :entries="entries"
          :broken-ids="brokenIds"
          :refreshing="refreshing"
          @image-error="onImageError"
          @download="download"
          @open-tab="openInNewTab"
        />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.drawer-fade[data-state='open'] {
  animation: drawer-fade-in 0.2s ease-out;
}
.drawer-slide[data-state='open'] {
  animation: drawer-slide-in 0.25s ease-out;
}
@keyframes drawer-fade-in {
  from { opacity: 0; }
}
@keyframes drawer-slide-in {
  from { transform: translateX(100%); }
}
@media (prefers-reduced-motion: reduce) {
  .drawer-fade[data-state='open'],
  .drawer-slide[data-state='open'] {
    animation: none;
  }
}
</style>
