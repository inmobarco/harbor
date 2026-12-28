<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatCop, formatDateOnly, formatDateTime, formatPct } from '~/lib/contracts'
import type { ContractRenewal, OverviewContractBase } from '~/types/contract'

/** Canones y renovaciones de un lado. Solo se deshace la ultima renovacion. */
const props = defineProps<{ contract: OverviewContractBase }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const last = computed(() => props.contract.renewals
  .filter(r => !r.cancelledAt)
  .reduce<ContractRenewal | null>((a, b) => (a && a.periodStart > b.periodStart ? a : b), null))

const { cancelRenewal } = useContractOperations()
const { busy, error, reset, run } = useContractAction()
const open = ref(false)
function ask() {
  reset()
  open.value = true
}
async function undo() {
  const r = last.value
  if (!r || !await run(() => cancelRenewal(props.contract.id, r.id))) return
  open.value = false
  emit('changed')
}
</script>

<template>
  <ContractsOverviewSection title="Canon y renovaciones">
    <div v-if="contract.rentHistory.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <tbody>
          <tr v-for="(r, i) in contract.rentHistory" :key="`${r.effectiveFrom}-${i}`" class="border-t border-harbor-gray/60 first:border-t-0">
            <td class="whitespace-nowrap px-3 py-2">Desde {{ formatDateOnly(r.effectiveFrom) }}</td>
            <td class="px-3 py-2 text-xs text-harbor-black/50">{{ r.notes ?? '' }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-right font-mono">{{ formatCop(r.amount) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Sin historial.</p>

    <template v-if="contract.renewals.length">
      <h4 class="mb-2 mt-5 text-sm font-bold text-harbor-black">Renovaciones</h4>
      <ul class="space-y-2 text-sm">
        <li v-for="r in contract.renewals" :key="r.id" class="flex items-start justify-between gap-3 rounded-lg border border-harbor-gray/70 px-3 py-2" :class="{ 'text-harbor-black/40': r.cancelledAt }">
          <div>
            <p :class="{ 'line-through': r.cancelledAt }">
              {{ formatDateOnly(r.periodStart) }} a {{ formatDateOnly(r.periodEnd) }}:
              {{ formatCop(r.previousRent) }} → <span class="font-semibold">{{ formatCop(r.rentAmount) }}</span>
              ({{ r.increaseMode === 'ipc' ? `IPC ${r.indexYear}, ` : '' }}{{ formatPct(r.increasePct) }})
            </p>
            <p v-if="r.notes" class="text-xs">{{ r.notes }}</p>
            <p class="text-xs text-harbor-black/50">
              {{ formatDateTime(r.createdAt) }}<template v-if="r.createdByName"> · {{ r.createdByName }}</template>
              <template v-if="r.cancelledAt"> · Anulada el {{ formatDateTime(r.cancelledAt) }}</template>
            </p>
          </div>
          <button v-if="r.id === last?.id" type="button" class="shrink-0 text-xs font-semibold text-harbor-black/50 hover:text-harbor-error" @click="ask">Deshacer</button>
        </li>
      </ul>
    </template>

    <ContractsFormDialog
      v-model:open="open"
      title="Deshacer la renovación"
      :description="last ? `Se quita el canon de ${formatCop(last.rentAmount)} y el contrato vuelve a terminar el ${formatDateOnly(last.previousEndDate)}. Queda en el historial como anulada.` : ''"
      confirm-label="Deshacer renovación"
      destructive
      :busy="busy"
      :error="error"
      @submit="undo"
    />
  </ContractsOverviewSection>
</template>
