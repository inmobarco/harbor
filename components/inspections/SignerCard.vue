<script setup lang="ts">
import { computed } from 'vue'
import { MapPin, PenLine, UserX } from 'lucide-vue-next'
import { formatDateTime, formatPhoneTime } from '~/lib/inspections'
import { documentTypeLabel, signerCapacityLabel, unsignedReasonLabel } from '~/types/inspection'
import type { InspectionDetail } from '~/types/inspection'

const props = defineProps<{ detail: InspectionDetail }>()

const signer = computed(() => props.detail.signer)

const mapsUrl = computed(() => {
  const s = signer.value
  if (!s || s.latitude === null || s.longitude === null) return null
  return `https://www.google.com/maps?q=${s.latitude},${s.longitude}`
})

/** Las imagenes se borran de R2 al guardar el PDF: desde entonces solo existen ahi. */
const purgedAt = computed(() => {
  const dates = (signer.value?.files ?? []).map(f => f.purgedAt).filter((d): d is string => !!d)
  return dates.length ? dates.sort().at(-1)! : null
})
</script>

<template>
  <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3">
    <h3 class="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
      <PenLine class="h-3.5 w-3.5" />
      Firma
    </h3>

    <template v-if="signer">
      <p class="font-bold text-harbor-black">{{ signer.fullName }}</p>
      <p class="text-sm text-harbor-black/70">{{ signerCapacityLabel(signer) }}</p>

      <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ documentTypeLabel(signer.documentType) }}</dt>
          <dd class="mt-0.5 font-mono text-xs leading-5 text-harbor-black/80">{{ signer.documentNumber ?? '—' }}</dd>
        </div>
        <div>
          <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Teléfono</dt>
          <dd class="mt-0.5 font-mono text-xs leading-5 text-harbor-black/80">{{ signer.phone ?? '—' }}</dd>
        </div>
        <div>
          <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Firmó</dt>
          <dd class="mt-0.5 text-harbor-black/80">{{ formatPhoneTime(signer.signedAt, signer.tzOffsetMinutes) }}</dd>
        </div>
        <div>
          <dt class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Ubicación</dt>
          <dd class="mt-0.5">
            <a v-if="mapsUrl" :href="mapsUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-semibold text-harbor-blue-dark hover:underline">
              <MapPin class="h-3.5 w-3.5" />
              Ver en el mapa
            </a>
            <span v-else class="text-harbor-black/40">—</span>
            <span v-if="mapsUrl && signer.accuracyM !== null" class="block text-xs text-harbor-black/50">
              Precisión ± {{ Math.round(signer.accuracyM) }} m
            </span>
          </dd>
        </div>
      </dl>

      <p class="mt-3 border-t border-harbor-gray/60 pt-2 text-xs text-harbor-black/50">
        La firma y la foto de quien firmó solo se pueden ver en el PDF.
        <template v-if="purgedAt">Se borraron del almacenamiento temporal el {{ formatDateTime(purgedAt) }}.</template>
        <template v-if="signer.consentVersion !== null"> Aceptó la autorización de datos (versión {{ signer.consentVersion }}).</template>
      </p>
    </template>

    <div v-else-if="detail.unsignedReason" class="flex items-start gap-2 text-sm">
      <UserX class="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
      <div>
        <p class="font-semibold text-amber-800">{{ unsignedReasonLabel(detail.unsignedReason, true) }}.</p>
        <p v-if="detail.unsignedNotes" class="mt-1 whitespace-pre-line text-harbor-black/70">{{ detail.unsignedNotes }}</p>
      </div>
    </div>

    <p v-else-if="detail.status === 'receiving'" class="text-sm text-harbor-black/50">Aún sin datos de firma.</p>
    <p v-else class="text-sm text-harbor-black/50">Inventario anterior a la firma.</p>
  </div>
</template>
