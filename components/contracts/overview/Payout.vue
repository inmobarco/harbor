<script setup lang="ts">
import { computed, ref } from 'vue'
import { HandCoins, Undo2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatCop, formatDateOnly, formatDateTime, formatPeriod, formatSigned, payoutLines, type AmountLine } from '~/lib/contracts'
import { PAYOUT_STATUS_LABELS, type OverviewOwner, type OwnerPayout } from '~/types/contract'

/** Giro del mes, calculado por la API, con sus novedades y los giros registrados. */
const props = defineProps<{ owner: OverviewOwner }>()
const emit = defineEmits<{ (e: 'changed', warnings?: string[]): void }>()

const lines = computed<AmountLine[]>(() => (props.owner.payout ? payoutLines(props.owner.payout, props.owner) : []))
const paid = computed(() => props.owner.payout?.paid ?? null)

const payOpen = ref(false)

// --- Deshacer ----------------------------------------------------------------
const { cancelPayout } = useContractOperations()
const undoing = ref<OwnerPayout | null>(null)
const undoOpen = ref(false)
const { busy, error, reset, run } = useContractAction()

function askUndo(p: OwnerPayout) {
  reset()
  undoing.value = p
  undoOpen.value = true
}
async function undo() {
  const p = undoing.value
  if (!p || !await run(() => cancelPayout(props.owner.id, p.id))) return
  undoOpen.value = false
  emit('changed')
}
</script>

<template>
  <ContractsOverviewSection title="Giro al propietario">
    <template #badges>
      <span v-if="paid" class="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        {{ formatPeriod(paid.period) }} pagado<template v-if="paid.paidAmount !== null">: {{ formatCop(paid.paidAmount) }}</template>
      </span>
    </template>
    <template #actions>
      <Button size="sm" @click="payOpen = true"><HandCoins class="h-4 w-4" /> Marcar pagado</Button>
    </template>
    <ContractsOverviewAmountLines v-if="lines.length" :lines="lines" />

    <template v-if="owner.adjustments.length">
      <h4 class="mb-2 mt-5 text-sm font-bold text-harbor-black">Novedades</h4>
      <div class="overflow-x-auto rounded-lg border border-harbor-gray/70">
        <table class="w-full text-sm">
          <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
            <tr>
              <th class="px-3 py-2">Concepto</th>
              <th class="px-3 py-2 text-right">Total</th>
              <th class="px-3 py-2">Cuotas</th>
              <th class="px-3 py-2">Desde</th>
              <th class="px-3 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in owner.adjustments" :key="a.id" class="border-t border-harbor-gray/60" :class="{ 'text-harbor-black/40': a.cancelledAt }">
              <td class="px-3 py-2">
                <p :class="{ 'line-through': a.cancelledAt }">{{ a.concept }}</p>
                <p v-if="a.description" class="text-xs text-harbor-black/50">{{ a.description }}</p>
                <p v-if="a.notes" class="text-xs text-harbor-black/50">{{ a.notes }}</p>
              </td>
              <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="a.cancelledAt ? '' : a.direction === -1 ? 'text-harbor-error' : 'text-emerald-700'">{{ formatSigned(a.totalAmount * a.direction) }}</td>
              <td class="whitespace-nowrap px-3 py-2">{{ a.installmentsApplied }} de {{ a.installments }} aplicadas</td>
              <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(a.firstPeriod) }}</td>
              <td class="whitespace-nowrap px-3 py-2 text-xs font-semibold">
                <template v-if="a.cancelledAt">Anulada el {{ formatDateOnly(a.cancelledAt) }}</template>
                <span v-else-if="a.installmentsApplied >= a.installments" class="text-harbor-black/60">Aplicada</span>
                <span v-else class="text-emerald-700">Pendiente</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <h4 class="mb-2 mt-5 text-sm font-bold text-harbor-black">Giros registrados</h4>
    <div v-if="owner.payouts.length" class="overflow-x-auto rounded-lg border border-harbor-gray/70">
      <table class="w-full text-sm">
        <thead class="bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-3 py-2">Mes</th>
            <th class="px-3 py-2">Estado</th>
            <th class="px-3 py-2 text-right">Girado</th>
            <th class="px-3 py-2 text-right">Calculado</th>
            <th class="px-3 py-2">Fecha</th>
            <th class="px-3 py-2">Registró</th>
            <th class="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in owner.payouts" :key="p.id" class="border-t border-harbor-gray/60" :class="{ 'text-harbor-black/40': p.status === 'cancelled' }">
            <td class="whitespace-nowrap px-3 py-2">{{ formatPeriod(p.period) }}</td>
            <td class="whitespace-nowrap px-3 py-2">{{ PAYOUT_STATUS_LABELS[p.status] }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-right font-mono" :class="{ 'line-through': p.status === 'cancelled' }">{{ p.paidAmount === null ? '—' : formatCop(p.paidAmount) }}</td>
            <td class="whitespace-nowrap px-3 py-2 text-right font-mono text-harbor-black/50">{{ p.netAmount === null ? '—' : formatCop(p.netAmount) }}</td>
            <td class="whitespace-nowrap px-3 py-2">{{ formatDateOnly(p.paidOn) }}</td>
            <td class="px-3 py-2">
              {{ p.paidByName ?? '—' }}
              <p v-if="p.notes" class="text-xs text-harbor-black/50">{{ p.notes }}</p>
            </td>
            <td class="px-3 py-2 text-right">
              <button v-if="p.status === 'paid'" type="button" class="inline-flex items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-error" @click="askUndo(p)">
                <Undo2 class="h-3.5 w-3.5" /> Deshacer
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Aún no hay giros.</p>

    <template v-if="owner.paymentHolds.length">
      <h4 class="mb-2 mt-5 text-sm font-bold text-harbor-black">Historial de «No pagar»</h4>
      <ul class="space-y-2 text-sm">
        <li v-for="h in owner.paymentHolds" :key="h.id" class="rounded-lg border border-harbor-gray/70 px-3 py-2">
          <p class="text-harbor-black">{{ h.reason }}</p>
          <p class="text-xs text-harbor-black/50">
            Desde {{ formatDateTime(h.placedAt) }}<template v-if="h.placedByName"> · {{ h.placedByName }}</template>
            <template v-if="h.releasedAt">. Se quitó el {{ formatDateTime(h.releasedAt) }}<template v-if="h.releasedByName"> · {{ h.releasedByName }}</template><template v-if="h.releaseNotes">: {{ h.releaseNotes }}</template></template>
            <span v-else class="font-semibold text-harbor-error"> · Activo</span>
          </p>
        </li>
      </ul>
    </template>

    <ContractsPayoutDialog v-model:open="payOpen" :owner="owner" @saved="w => emit('changed', w)" />
    <ContractsFormDialog
      v-model:open="undoOpen"
      title="Deshacer giro"
      :description="undoing ? `${formatPeriod(undoing.period)} dejará de estar pagado y se podrá volver a marcar. Queda en el historial como anulado.` : ''"
      confirm-label="Deshacer giro"
      destructive
      :busy="busy"
      :error="error"
      @submit="undo"
    />
  </ContractsOverviewSection>
</template>
