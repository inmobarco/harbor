<script setup lang="ts">
import { conditionLabel } from '~/types/inspection'

defineProps<{ condition: string | null }>()

const CLASSES: Record<string, string> = {
  good: 'bg-harbor-success/15 text-emerald-700',
  fair: 'bg-harbor-warning/15 text-amber-700',
  poor: 'bg-harbor-error/10 text-harbor-error',
  na: 'bg-harbor-surface-gray text-harbor-black/50',
}
</script>

<template>
  <span
    class="inline-flex min-w-[4rem] shrink-0 justify-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold"
    :class="condition ? CLASSES[condition] ?? 'bg-harbor-surface-gray text-harbor-black/60' : 'border border-dashed border-harbor-gray text-harbor-black/40'"
  >
    {{ conditionLabel(condition) }}
  </span>
</template>
