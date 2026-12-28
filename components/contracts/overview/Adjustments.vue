<script setup lang="ts">
import { formatDateOnly, formatPeriod, formatSigned } from '~/lib/contracts'
import type { ContractSide, RecurringAdjustment } from '~/types/contract'

/** Descuentos y cobros mensuales de un lado, con los anulados. */
defineProps<{ side: ContractSide, items: RecurringAdjustment[] }>()
</script>

<template>
  <ContractsOverviewSection title="Descuentos y cobros mensuales">
    <div v-if="items.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-3 py-2">Concepto</th>
            <th class="px-3 py-2 text-right">Valor mensual</th>
            <th class="px-3 py-2">Desde</th>
            <th class="px-3 py-2">Hasta</th>
            <th class="px-3 py-2">Estado</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in items" :key="a.id" class="border-t border-harbor-gray/60" :class="{ 'text-harbor-black/40': a.cancelledAt }">
            <td class="px-3 py-2">
              <p :class="{ 'line-through': a.cancelledAt }">{{ a.concept }}</p>
              <p v-if="a.description" class="text-xs text-harbor-black/50">{{ a.description }}</p>
              <p v-if="a.notes" class="text-xs text-harbor-black/50">{{ a.notes }}</p>
            </td>
            <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="a.cancelledAt ? '' : a.direction === -1 ? 'text-harbor-error' : 'text-emerald-700'">{{ formatSigned(a.amount * a.direction) }}</td>
            <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(a.firstPeriod) }}</td>
            <td class="whitespace-nowrap px-3 py-2">{{ a.lastPeriod ? formatPeriod(a.lastPeriod) : 'Sin fin' }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-xs">
              <span v-if="a.cancelledAt" class="font-semibold">Anulado el {{ formatDateOnly(a.cancelledAt) }}</span>
              <span v-else class="font-semibold text-emerald-700">Activo</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Sin descuentos ni cobros.</p>
  </ContractsOverviewSection>
</template>
