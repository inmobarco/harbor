<script setup lang="ts">
import { computed } from 'vue'
import { formatCop, formatDateOnly, formatPct, formatPeriod, formatSigned, type AmountLine } from '~/lib/contracts'
import { PAYOUT_STATUS_LABELS, type OverviewOwner } from '~/types/contract'

/** Giro del mes, calculado por la API, con sus novedades y los giros registrados. */
const props = defineProps<{ owner: OverviewOwner }>()

const lines = computed<AmountLine[]>(() => {
  const p = props.owner.payout
  if (!p) return []
  return [
    { label: 'Canon del propietario', amount: p.rentAmount, kind: 'base' },
    { label: 'Comisión', detail: formatPct(props.owner.commissionPct), amount: -p.commissionAmount },
    { label: 'IVA de la comisión', amount: -p.commissionVatAmount },
    { label: '4×1000', detail: props.owner.gmfExempt ? 'exento' : null, amount: -p.gmfAmount },
    { label: 'Retención sobre la comisión', detail: formatPct(p.withholdingPct), amount: p.withholdingAmount },
    { label: 'Descuentos y cobros mensuales', amount: p.recurringAmount },
    { label: 'Giro regular', amount: p.regularNetAmount, kind: 'total' },
    { label: 'Novedades', amount: p.adjustmentsAmount },
    { label: `Valor a girar en ${formatPeriod(p.period)}`, amount: p.netAmount, kind: 'total' },
  ]
})
const paid = computed(() => props.owner.payout?.paid ?? null)
</script>

<template>
  <ContractsOverviewSection title="Giro al propietario">
    <template #badges>
      <span v-if="paid" class="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
        {{ formatPeriod(paid.period) }} pagado<template v-if="paid.paidAmount !== null">: {{ formatCop(paid.paidAmount) }}</template>
      </span>
    </template>
    <template #actions><slot name="actions" /></template>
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
            <td class="px-3 py-2 text-right"><slot name="payout" :payout="p" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else class="text-sm text-harbor-black/50">Aún no hay giros.</p>
  </ContractsOverviewSection>
</template>
