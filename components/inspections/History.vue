<script setup lang="ts">
import { ArrowRight } from 'lucide-vue-next'
import { eventActor, eventLabel, eventMetadata, eventMetadataText, formatDateTime } from '~/lib/inspections'
import { inspectionStatusLabel } from '~/types/inspection'
import type { InspectionEvent } from '~/types/inspection'

defineProps<{ events: InspectionEvent[] }>()

const DOT: Record<string, string> = {
  received: 'bg-harbor-info',
  updated: 'bg-harbor-blue',
  media_confirmed: 'bg-harbor-purple',
  submitted: 'bg-harbor-success',
  pdf_generated: 'bg-harbor-success',
  pdf_failed: 'bg-harbor-error',
  pdf_retry: 'bg-harbor-warning',
  deleted: 'bg-harbor-black',
}
</script>

<template>
  <p v-if="!events.length" class="text-sm text-harbor-black/50">Sin eventos registrados.</p>
  <ol v-else class="relative flex flex-col gap-4 border-l-2 border-harbor-gray pl-5">
    <li v-for="e in events" :key="e.id" class="relative">
      <span
        class="absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-harbor-pure-white"
        :class="DOT[e.eventType] ?? 'bg-harbor-gray'"
      />
      <div class="flex flex-wrap items-baseline justify-between gap-x-3">
        <p class="font-bold text-harbor-black">{{ eventLabel(e.eventType) }}</p>
        <p class="text-xs text-harbor-black/50">{{ formatDateTime(e.createdAt) }}</p>
      </div>
      <p class="text-xs text-harbor-black/50">{{ eventActor(e) }}</p>
      <p
        v-if="e.fromStatus || e.toStatus"
        class="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-harbor-black/70"
      >
        {{ e.fromStatus ? inspectionStatusLabel(e.fromStatus) : '—' }}
        <ArrowRight class="h-3 w-3" />
        {{ e.toStatus ? inspectionStatusLabel(e.toStatus) : '—' }}
      </p>
      <p v-if="e.note" class="mt-1 whitespace-pre-line text-sm text-harbor-black/80">{{ e.note }}</p>
      <div v-if="eventMetadata(e.metadata).length" class="mt-1.5 flex flex-wrap gap-1.5">
        <span
          v-for="m in eventMetadata(e.metadata)"
          :key="m.key"
          class="rounded-md px-2 py-0.5 text-xs"
          :class="m.warn ? 'bg-harbor-warning/15 font-semibold text-amber-700' : 'bg-harbor-surface-gray text-harbor-black/70'"
        >
          {{ m.label }}: {{ m.value }}
        </span>
      </div>
      <div v-for="t in eventMetadataText(e.metadata)" :key="t.key" class="mt-1.5">
        <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ t.label }}</p>
        <p
          class="mt-0.5 whitespace-pre-line break-words rounded-md px-2 py-1 font-mono text-xs"
          :class="e.eventType === 'pdf_failed' ? 'bg-harbor-error/5 text-harbor-black/80' : 'bg-harbor-surface-gray text-harbor-black/70'"
        >
          {{ t.value }}
        </p>
      </div>
    </li>
  </ol>
</template>
