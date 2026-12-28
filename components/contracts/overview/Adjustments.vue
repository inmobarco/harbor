<script setup lang="ts">
import { ref } from 'vue'
import { Pencil, Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatDateOnly, formatPeriod, formatSigned } from '~/lib/contracts'
import type { ContractSide, RecurringAdjustment } from '~/types/contract'

/** Descuentos y cobros mensuales de un lado, con los anulados. */
const props = defineProps<{ contractId: number, side: ContractSide, items: RecurringAdjustment[] }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const editOpen = ref(false)
const editing = ref<RecurringAdjustment | null>(null)
function edit(item: RecurringAdjustment | null) {
  editing.value = item
  editOpen.value = true
}

const { cancelAdjustment } = useContractOperations()
const { busy, error, reset, run } = useContractAction()
const cancelling = ref<RecurringAdjustment | null>(null)
const cancelOpen = ref(false)
function askCancel(item: RecurringAdjustment) {
  reset()
  cancelling.value = item
  cancelOpen.value = true
}
async function cancel() {
  const item = cancelling.value
  if (!item || !await run(() => cancelAdjustment(props.contractId, item.id))) return
  cancelOpen.value = false
  emit('changed')
}
</script>

<template>
  <ContractsOverviewSection title="Descuentos y cobros mensuales">
    <template #actions>
      <Button variant="outline" size="sm" @click="edit(null)"><Plus class="h-4 w-4" /> Agregar</Button>
    </template>
    <div v-if="items.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-3 py-2">Concepto</th>
            <th class="px-3 py-2 text-right">Valor mensual</th>
            <th class="px-3 py-2">Desde</th>
            <th class="px-3 py-2">Hasta</th>
            <th class="px-3 py-2">Estado</th>
            <th class="px-3 py-2" />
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
            <td class="whitespace-nowrap px-3 py-2 text-right text-xs font-semibold">
              <template v-if="!a.cancelledAt">
                <button type="button" class="inline-flex items-center gap-1 text-harbor-blue-dark hover:underline" @click="edit(a)"><Pencil class="h-3.5 w-3.5" /> Editar</button>
                <button type="button" class="ml-3 text-harbor-black/50 hover:text-harbor-error" @click="askCancel(a)">Anular</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Sin descuentos ni cobros.</p>
    <ContractsAdjustmentDialog v-model:open="editOpen" :contract-id="contractId" :side="side" :item="editing" @saved="emit('changed')" />
    <ContractsFormDialog
      v-model:open="cancelOpen"
      title="Anular"
      :description="cancelling ? `«${cancelling.description ?? cancelling.concept}» dejará de aplicarse y queda en el historial. Para que termine en un mes, edita su duración.` : ''"
      confirm-label="Anular"
      destructive
      :busy="busy"
      :error="error"
      @submit="cancel"
    />
  </ContractsOverviewSection>
</template>
