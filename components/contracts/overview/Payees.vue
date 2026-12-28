<script setup lang="ts">
import { computed } from 'vue'
import { formatDocument, formatPct, sharesTotal } from '~/lib/contracts'
import { ACCOUNT_TYPE_LABELS, type OwnerPayee } from '~/types/contract'

const props = defineProps<{ payees: OwnerPayee[] }>()
const total = computed(() => sharesTotal(props.payees.map(p => p.sharePct)))
</script>

<template>
  <ContractsOverviewSection title="Cuentas de giro">
    <template #actions><slot name="actions" /></template>
    <div v-if="payees.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-3 py-2">Banco</th>
            <th class="px-3 py-2">Tipo</th>
            <th class="px-3 py-2">Número</th>
            <th class="px-3 py-2">Titular</th>
            <th class="px-3 py-2 text-right">Porcentaje</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in payees" :key="p.bankAccountId" class="border-t border-harbor-gray/60">
            <td class="px-3 py-2">{{ p.bank }}</td>
            <td class="px-3 py-2">{{ ACCOUNT_TYPE_LABELS[p.accountType] ?? p.accountType }}</td>
            <td class="px-3 py-2 font-mono">{{ p.accountNumber }}</td>
            <td class="px-3 py-2">
              <p>{{ p.holderName }}</p>
              <p class="font-mono text-xs text-harbor-black/50">{{ formatDocument(p.holderIdType, p.holderIdNumber) }}</p>
            </td>
            <td class="px-3 py-2 text-right">{{ formatPct(p.sharePct) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Sin cuentas registradas.</p>
    <ContractsNotice v-if="payees.length && total !== 100" class="mt-3" tone="warning" :items="[`Los porcentajes suman ${formatPct(total)}, no 100 %.`]" />
  </ContractsOverviewSection>
</template>
