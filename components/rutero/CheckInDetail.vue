<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ExternalLink, ImageOff, MapPin, MessageSquareText } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import type { CheckInDetail } from '~/types/route'
import { formatShortDate, formatVisitTime } from '~/lib/routeWeek'

const props = defineProps<{
  checkInId: number
  complexName: string
  complexAddress: string | null
}>()

const emit = defineEmits<{ back: [] }>()

const { fetchCheckIn } = useRoutes()

const detail = ref<CheckInDetail | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const photoLoaded = ref(false)
const photoFailed = ref(false)

async function load() {
  loading.value = true
  error.value = null
  photoLoaded.value = false
  photoFailed.value = false
  try {
    detail.value = await fetchCheckIn(props.checkInId)
  } catch (err: any) {
    error.value = err?.message || 'No se pudo cargar el detalle de la visita'
  } finally {
    loading.value = false
  }
}

watch(() => props.checkInId, load, { immediate: true })

/**
 * Si la URL firmada caduco con el panel abierto, se pide una nueva. Si no,
 * el navegador no puede mostrar el formato (p. ej. HEIC fuera de Safari).
 */
function onPhotoError() {
  const expires = detail.value?.photoUrlExpiresAt ? Date.parse(detail.value.photoUrlExpiresAt) : Infinity
  if (expires <= Date.now()) load()
  else photoFailed.value = true
}

function mapsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
}

const coords = computed(() =>
  detail.value ? `${detail.value.latitude.toFixed(6)}, ${detail.value.longitude.toFixed(6)}` : ''
)

function formatMeters(m: number): string {
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`
}
</script>

<template>
  <div class="flex flex-col gap-5">
    <button
      type="button"
      class="inline-flex items-center gap-1 self-start text-xs font-semibold text-harbor-black/50 hover:text-harbor-blue-dark"
      @click="emit('back')"
    >
      <ArrowLeft class="h-3.5 w-3.5" />
      Orden de visita
    </button>

    <div>
      <h3 class="text-base font-bold text-harbor-black">{{ complexName }}</h3>
      <p v-if="complexAddress" class="text-xs text-harbor-black/50">{{ complexAddress }}</p>
      <p v-if="detail" class="mt-1 text-xs font-semibold text-emerald-600">
        Visitado {{ formatShortDate(detail.visitDate) }} · {{ formatVisitTime(detail.visitedAt) }}
      </p>
    </div>

    <p v-if="loading && !detail" class="text-sm text-harbor-black/50">Cargando visita...</p>

    <div v-else-if="error" class="rounded-lg border border-harbor-error/30 bg-harbor-error/5 px-4 py-3">
      <p class="text-sm text-harbor-black/80">{{ error }}</p>
      <Button variant="outline" size="sm" class="mt-2" @click="load">Reintentar</Button>
    </div>

    <template v-else-if="detail">
      <!-- Foto -->
      <section>
        <h4 class="text-xs font-bold text-harbor-black/60 uppercase tracking-wide mb-2">Foto</h4>
        <div
          v-if="detail.photoUrl && !photoFailed"
          class="relative overflow-hidden rounded-lg border border-harbor-gray bg-harbor-surface-gray"
          :class="photoLoaded ? '' : 'aspect-[4/3] animate-pulse'"
        >
          <a :href="detail.photoUrl" target="_blank" rel="noopener" title="Abrir foto en otra pestaña">
            <img
              :src="detail.photoUrl"
              :alt="`Foto del check-in en ${complexName}`"
              class="block w-full max-h-[420px] object-contain bg-harbor-black/5"
              @load="photoLoaded = true"
              @error="onPhotoError"
            />
          </a>
        </div>
        <div
          v-else
          class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center"
        >
          <ImageOff class="h-6 w-6 text-harbor-black/30" />
          <p class="text-sm text-harbor-black/60">
            {{ detail.photoUrl ? 'El navegador no puede mostrar esta foto.' : 'Esta visita no tiene foto.' }}
          </p>
          <a
            v-if="detail.photoUrl"
            :href="detail.photoUrl"
            target="_blank"
            rel="noopener"
            class="inline-flex items-center gap-1 text-xs font-semibold text-harbor-blue-dark hover:underline"
          >
            Abrir o descargar la foto
            <ExternalLink class="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      <!-- Comentario -->
      <section>
        <h4 class="text-xs font-bold text-harbor-black/60 uppercase tracking-wide mb-2">Comentario</h4>
        <p v-if="detail.notes" class="flex gap-2 text-sm text-harbor-black/80 whitespace-pre-line">
          <MessageSquareText class="h-4 w-4 shrink-0 mt-0.5 text-harbor-black/30" />
          {{ detail.notes }}
        </p>
        <p v-else class="text-sm text-harbor-black/40">Sin comentario.</p>
      </section>

      <!-- Ubicacion -->
      <section>
        <h4 class="text-xs font-bold text-harbor-black/60 uppercase tracking-wide mb-2">Ubicacion del check-in</h4>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt class="text-harbor-black/50">Coordenadas</dt>
          <dd class="font-mono text-xs text-harbor-black self-center">{{ coords }}</dd>
          <dt class="text-harbor-black/50">Precision GPS</dt>
          <dd class="text-harbor-black">
            {{ detail.accuracyM != null ? `± ${formatMeters(detail.accuracyM)}` : 'No reportada' }}
          </dd>
          <dt class="text-harbor-black/50">Distancia al conjunto</dt>
          <dd class="text-harbor-black">
            <template v-if="detail.distanceM != null">{{ formatMeters(detail.distanceM) }}</template>
            <span v-else class="text-harbor-black/40">Sin dato (el conjunto no tiene coordenadas)</span>
          </dd>
        </dl>
        <div class="mt-3 flex flex-wrap gap-2">
          <Button as-child variant="outline" size="sm">
            <a :href="mapsUrl(detail.latitude, detail.longitude)" target="_blank" rel="noopener">
              <MapPin class="h-4 w-4" />
              Ver check-in en el mapa
            </a>
          </Button>
          <Button
            v-if="detail.complexLatitude != null && detail.complexLongitude != null"
            as-child
            variant="outline"
            size="sm"
          >
            <a
              :href="`https://www.google.com/maps/dir/?api=1&origin=${detail.latitude},${detail.longitude}&destination=${detail.complexLatitude},${detail.complexLongitude}`"
              target="_blank"
              rel="noopener"
            >
              <ExternalLink class="h-4 w-4" />
              Comparar con el conjunto
            </a>
          </Button>
        </div>
      </section>
    </template>
  </div>
</template>
