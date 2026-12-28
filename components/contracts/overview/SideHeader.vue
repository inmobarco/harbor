<script setup lang="ts">
import { CONTRACT_STATUS_CLASSES } from '~/lib/contracts'
import { CONTRACT_STATUS_LABELS, type OverviewContractBase } from '~/types/contract'

/** Titulo de cada parte de la ficha, con su CTO, estado y acciones. */
defineProps<{ title: string, contract: OverviewContractBase | null }>()
</script>

<template>
  <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-harbor-gray pb-2">
    <div class="flex flex-wrap items-center gap-2.5">
      <h2 class="text-lg font-bold text-harbor-black">{{ title }}</h2>
      <template v-if="contract">
        <span class="font-mono text-sm font-semibold text-harbor-black/60">CTO {{ contract.cto }}</span>
        <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="CONTRACT_STATUS_CLASSES[contract.status]">{{ CONTRACT_STATUS_LABELS[contract.status] }}</span>
      </template>
    </div>
    <div class="flex flex-wrap gap-2"><slot /></div>
  </div>
</template>
