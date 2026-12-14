<script setup lang="ts">
import { computed } from 'vue'
import { ImageOff, LoaderCircle } from 'lucide-vue-next'
import { isPhotoReady } from '~/lib/inspections'
import type { InspectionMedia } from '~/types/inspection'

const props = defineProps<{
  media: InspectionMedia
  /** La imagen fallo y no era por vencimiento. */
  broken?: boolean
  /** Texto bajo la miniatura (p. ej. la toma guiada). */
  caption?: string
}>()

const emit = defineEmits<{ open: [mediaId: string]; error: [mediaId: string] }>()

const ready = computed(() => isPhotoReady(props.media))
const alt = computed(() => props.caption || props.media.caption || props.media.label || 'Foto del inventario')
</script>

<template>
  <figure class="w-24 shrink-0">
    <button
      type="button"
      class="group relative grid h-20 w-24 place-items-center overflow-hidden rounded-lg bg-harbor-surface-gray ring-harbor-blue transition hover:ring-2 focus:outline-none focus-visible:ring-2"
      :aria-label="ready ? `Ver ${alt}` : `${alt}: subiendo`"
      @click="emit('open', media.id)"
    >
      <img
        v-if="ready && !broken"
        :src="media.url!"
        :alt="alt"
        loading="lazy"
        class="h-full w-full object-cover"
        @error="emit('error', media.id)"
      />
      <span v-else-if="!ready" class="flex flex-col items-center gap-1 text-[11px] font-semibold text-harbor-black/50">
        <LoaderCircle class="h-4 w-4 animate-spin motion-reduce:animate-none" />
        subiendo…
      </span>
      <ImageOff v-else class="h-5 w-5 text-harbor-black/40" />
    </button>
    <figcaption v-if="caption" class="mt-1 line-clamp-2 text-[11px] leading-tight text-harbor-black/50">{{ caption }}</figcaption>
  </figure>
</template>
