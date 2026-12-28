<script setup lang="ts">
import { formatCop, formatSigned, type AmountLine } from '~/lib/contracts'

/** Desglose de un calculo de la API. Los valores ya vienen redondeados. */
defineProps<{ lines: AmountLine[] }>()

function amountClass(l: AmountLine): string {
  if (l.kind) return l.amount < 0 ? 'text-harbor-error' : 'text-harbor-black'
  return l.amount < 0 ? 'text-harbor-error' : l.amount > 0 ? 'text-emerald-700' : 'text-harbor-black/50'
}
</script>

<template>
  <div class="overflow-x-auto rounded-lg border border-harbor-gray/70">
    <table class="w-full text-sm">
      <tbody>
        <tr v-for="l in lines" :key="l.label" class="border-t border-harbor-gray/60 first:border-t-0" :class="{ 'bg-harbor-surface-gray/50 font-bold': l.kind === 'total' }">
          <td class="px-3 py-2">
            {{ l.label }}<span v-if="l.detail" class="text-xs font-normal text-harbor-black/50"> · {{ l.detail }}</span>
          </td>
          <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="amountClass(l)">{{ l.kind ? formatCop(l.amount) : formatSigned(l.amount) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
