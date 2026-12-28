<script setup lang="ts">
import { formatCop, formatDateOnly } from '~/lib/contracts'
import type { OverviewContractBase } from '~/types/contract'

defineProps<{ contract: OverviewContractBase }>()
</script>

<template>
  <ContractsOverviewSection title="Historial del canon">
    <div v-if="contract.rentHistory.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <tbody>
          <tr v-for="(r, i) in contract.rentHistory" :key="`${r.effectiveFrom}-${i}`" class="border-t border-harbor-gray/60 first:border-t-0">
            <td class="whitespace-nowrap px-3 py-2">Desde {{ formatDateOnly(r.effectiveFrom) }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-right font-mono">{{ formatCop(r.amount) }}</td>
            <td class="px-3 py-2 text-xs text-harbor-black/50">{{ r.notes ?? '' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Sin historial.</p>
  </ContractsOverviewSection>
</template>
