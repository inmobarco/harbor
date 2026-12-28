<script setup lang="ts">
import type { OverviewField } from '~/lib/contracts'

defineProps<{ fields: OverviewField[], notes?: string | null }>()
</script>

<template>
  <div>
    <dl class="grid grid-cols-4 gap-x-6 gap-y-3 text-sm">
      <div v-for="f in fields" :key="f.label" :class="f.wide ? 'col-span-2' : ''">
        <dt class="text-xs text-harbor-black/50">{{ f.label }}</dt>
        <dd class="text-harbor-black" :class="{ 'font-mono': f.mono && f.value !== '—' }">{{ f.value }}</dd>
      </div>
    </dl>
    <div v-if="notes" class="mt-4 rounded-lg bg-harbor-surface-gray/50 px-3 py-2 text-sm">
      <p class="text-xs text-harbor-black/50">Notas</p>
      <p class="whitespace-pre-line text-harbor-black">{{ notes }}</p>
    </div>
  </div>
</template>
