<script setup lang="ts">
import { LoaderCircle } from 'lucide-vue-next'
import { isPdfInProgress, pdfStatusLabel } from '~/types/inspection'

defineProps<{ status: string | null }>()

const CLASSES: Record<string, string> = {
  pending: 'bg-harbor-info/10 text-harbor-info',
  generating: 'bg-harbor-info/10 text-harbor-info',
  ready: 'bg-harbor-success/15 text-emerald-700',
  failed: 'bg-harbor-error/10 text-harbor-error',
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
    :class="status ? CLASSES[status] ?? 'bg-harbor-surface-gray text-harbor-black/60' : 'text-harbor-black/40'"
  >
    <LoaderCircle v-if="isPdfInProgress(status)" class="h-3 w-3 animate-spin motion-reduce:animate-none" />
    {{ pdfStatusLabel(status) }}
  </span>
</template>
