<script setup lang="ts">
import { computed } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import {
  ChevronLeft, ChevronRight, Download, ExternalLink, ImageOff, LoaderCircle, MapPin, RefreshCw,
} from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '~/components/ui/dialog'
import { formatBytes, formatDateTime, formatPhoneTime, isPhotoReady } from '~/lib/inspections'
import type { PhotoEntry } from '~/types/inspection'

const props = defineProps<{
  entries: PhotoEntry[]
  brokenIds: Set<string>
  /** Se estan renovando las URL. */
  refreshing: boolean
}>()

const open = defineModel<boolean>('open', { default: false })
const mediaId = defineModel<string | null>('mediaId', { default: null })

const emit = defineEmits<{
  imageError: [mediaId: string]
  download: [mediaId: string]
  openTab: [mediaId: string]
}>()

const index = computed(() => props.entries.findIndex(e => e.media.id === mediaId.value))
const entry = computed(() => props.entries[index.value] ?? null)
const ready = computed(() => !!entry.value && isPhotoReady(entry.value.media))
const broken = computed(() => !!entry.value && props.brokenIds.has(entry.value.media.id))

function go(step: number) {
  if (!props.entries.length) return
  const next = (index.value + step + props.entries.length) % props.entries.length
  mediaId.value = props.entries[next].media.id
}

onKeyStroke('ArrowLeft', (e) => { if (open.value) { e.preventDefault(); go(-1) } })
onKeyStroke('ArrowRight', (e) => { if (open.value) { e.preventDefault(); go(1) } })

const mapsUrl = computed(() => {
  const m = entry.value?.media
  if (!m || m.latitude === null || m.longitude === null) return null
  return `https://www.google.com/maps?q=${m.latitude},${m.longitude}`
})

const dimensions = computed(() => {
  const m = entry.value?.media
  return m?.width && m?.height ? `${m.width} × ${m.height}` : null
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[88vh] flex-col gap-3 sm:max-w-6xl">
      <template v-if="entry">
        <div class="flex items-start justify-between gap-4 pr-8">
          <div class="min-w-0">
            <DialogTitle class="truncate text-lg font-bold text-harbor-black">
              {{ entry.areaName }} · {{ entry.context }}
            </DialogTitle>
            <DialogDescription class="text-sm text-harbor-black/50">
              Foto {{ index + 1 }} de {{ entries.length }}
              <template v-if="entry.media.label"> · <span class="font-mono">{{ entry.media.label }}</span></template>
            </DialogDescription>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <RefreshCw v-if="refreshing" class="h-4 w-4 animate-spin text-harbor-black/40" aria-label="Renovando enlaces" />
            <Button v-if="ready" variant="outline" size="sm" @click="emit('openTab', entry.media.id)">
              <ExternalLink class="h-4 w-4" />
              Abrir
            </Button>
            <Button v-if="ready" size="sm" @click="emit('download', entry.media.id)">
              <Download class="h-4 w-4" />
              Descargar
            </Button>
          </div>
        </div>

        <div class="grid min-h-0 flex-1 grid-cols-[1fr_280px] gap-4">
          <!-- Imagen -->
          <div class="relative grid min-h-0 place-items-center overflow-hidden rounded-xl bg-harbor-black/90">
            <img
              v-if="ready && !broken"
              :key="entry.media.url!"
              :src="entry.media.url!"
              :alt="entry.media.caption || entry.context"
              class="max-h-full max-w-full object-contain"
              @error="emit('imageError', entry.media.id)"
            />
            <div v-else-if="!ready" class="flex flex-col items-center gap-2 text-sm text-white/70">
              <LoaderCircle class="h-6 w-6 animate-spin motion-reduce:animate-none" />
              Subiendo… La foto aún no llega al servidor.
            </div>
            <div v-else class="flex flex-col items-center gap-2 text-sm text-white/70">
              <ImageOff class="h-6 w-6" />
              No se pudo cargar la foto.
            </div>

            <template v-if="entries.length > 1">
              <button
                type="button"
                class="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30"
                aria-label="Foto anterior"
                @click="go(-1)"
              >
                <ChevronLeft class="h-5 w-5" />
              </button>
              <button
                type="button"
                class="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-white hover:bg-white/30"
                aria-label="Foto siguiente"
                @click="go(1)"
              >
                <ChevronRight class="h-5 w-5" />
              </button>
            </template>
          </div>

          <!-- Datos -->
          <dl class="flex flex-col gap-3 overflow-y-auto text-sm">
            <div v-if="entry.item">
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Estado del elemento</dt>
              <dd class="mt-1 flex flex-col gap-1">
                <InspectionsConditionPill :condition="entry.item.condition" class="self-start" />
                <span v-if="entry.item.notes" class="whitespace-pre-line text-harbor-black/80">{{ entry.item.notes }}</span>
              </dd>
            </div>
            <div v-if="entry.media.caption">
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Descripción</dt>
              <dd class="mt-0.5 whitespace-pre-line text-harbor-black/80">{{ entry.media.caption }}</dd>
            </div>
            <div>
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Tomada</dt>
              <dd class="mt-0.5 text-harbor-black/80">{{ formatPhoneTime(entry.media.capturedAt, entry.media.tzOffsetMinutes) }}</dd>
            </div>
            <div v-if="mapsUrl">
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Ubicación</dt>
              <dd class="mt-0.5">
                <a :href="mapsUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold text-harbor-blue-dark hover:underline">
                  <MapPin class="h-3.5 w-3.5" />
                  {{ entry.media.latitude!.toFixed(5) }}, {{ entry.media.longitude!.toFixed(5) }}
                </a>
                <span v-if="entry.media.accuracyM !== null" class="block text-xs text-harbor-black/50">
                  Precisión ± {{ Math.round(entry.media.accuracyM) }} m
                </span>
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Archivo</dt>
              <dd class="mt-0.5 text-harbor-black/70">
                {{ [dimensions, formatBytes(entry.media.sizeBytes), entry.media.mime].filter(Boolean).join(' · ') || '—' }}
              </dd>
            </div>
            <div>
              <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Subida</dt>
              <dd class="mt-0.5 text-harbor-black/70">
                <template v-if="entry.media.uploadStatus === 'confirmed'">Confirmada {{ formatDateTime(entry.media.confirmedAt) }}</template>
                <template v-else>Pendiente</template>
              </dd>
            </div>
          </dl>
        </div>
      </template>
    </DialogContent>
  </Dialog>
</template>
