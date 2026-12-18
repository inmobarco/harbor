<script setup lang="ts">
import { statusLabel } from '~/lib/receptions'

defineProps<{ status: string, label?: string }>()

const STATUS_CLASSES: Record<string, string> = {
  borrador: 'bg-harbor-surface-gray text-harbor-black/70',
  pre_liquidacion: 'bg-harbor-warning/15 text-amber-700',
  liquidacion_final: 'bg-harbor-blue/15 text-harbor-blue-dark',
  cerrada: 'bg-harbor-success/15 text-emerald-700',
  cancelada: 'bg-harbor-surface-gray text-harbor-black/40 line-through',
}
</script>

<template>
  <span
    class="inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold"
    :class="STATUS_CLASSES[status] ?? 'bg-harbor-surface-gray text-harbor-black/60'"
  >
    {{ label || statusLabel(status) }}
  </span>
</template>
