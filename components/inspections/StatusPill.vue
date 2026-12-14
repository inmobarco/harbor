<script setup lang="ts">
import { inspectionStatusLabel } from '~/types/inspection'

defineProps<{ status: string }>()

const CLASSES: Record<string, string> = {
  receiving: 'bg-harbor-warning/15 text-amber-700',
  submitted: 'bg-harbor-success/15 text-emerald-700',
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
    :class="CLASSES[status] ?? 'bg-harbor-surface-gray text-harbor-black/60'"
  >
    {{ inspectionStatusLabel(status) }}
  </span>
</template>
