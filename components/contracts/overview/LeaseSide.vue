<script setup lang="ts">
import { computed } from 'vue'
import { formatCop, formatDateOnly, formatDateTime, formatPct, formatPeriod, periodFields, textOrDash, type AmountLine, type OverviewField } from '~/lib/contracts'
import type { OverviewLease } from '~/types/contract'

/** Parte arrendataria de la ficha. */
const props = defineProps<{ lease: OverviewLease }>()
const emit = defineEmits<{ (e: 'changed', warnings?: string[]): void }>()

const fields = computed<OverviewField[]>(() => {
  const l = props.lease
  return [
    { label: 'Canon', value: formatCop(l.rentAmount) },
    { label: 'Día de pago', value: textOrDash(l.cutoffDay) },
    { label: 'Aseguradora', value: textOrDash(l.insurer) },
    { label: 'Número de estudio', value: textOrDash(l.insuranceStudyNumber), mono: true },
    ...periodFields(l),
    {
      label: 'Depósito de seguridad',
      value: l.securityDepositAmount === null
        ? '—'
        : `${formatCop(l.securityDepositAmount)}${l.securityDepositReturnedOn ? ` · devuelto el ${formatDateOnly(l.securityDepositReturnedOn)}` : ''}`,
    },
    { label: 'Asesor', value: textOrDash(l.advisorName) },
    { label: 'Código Arrendasoft', value: textOrDash(l.arrendasoftCode), mono: true },
    { label: 'Elaborado', value: `${formatDateTime(l.createdAt)}${l.createdByName ? ` · ${l.createdByName}` : ''}` },
  ]
})

const payment = computed<AmountLine[]>(() => {
  const p = props.lease.payment
  if (!p) return []
  return [
    { label: 'Canon', amount: p.rentAmount, kind: 'base' },
    { label: 'Retención', detail: formatPct(p.withholdingPct), amount: -p.withholdingAmount },
    { label: 'Descuentos y cobros del mes', amount: p.adjustmentsAmount },
    { label: `Paga en ${formatPeriod(p.period)}`, amount: p.netAmount, kind: 'total' },
  ]
})

const people = computed(() => [
  ...(props.lease.tenant ? [{ person: props.lease.tenant, role: 'Arrendatario' }] : []),
  ...props.lease.coDebtors.map((person, i) => ({ person, role: props.lease.coDebtors.length > 1 ? `Codeudor ${i + 1}` : 'Codeudor' })),
])
</script>

<template>
  <div class="flex flex-col gap-4">
    <ContractsOverviewSection title="Condiciones del arrendamiento">
      <ContractsOverviewFields :fields="fields" :notes="lease.notes" />
    </ContractsOverviewSection>
    <ContractsOverviewPeople title="Arrendatario y codeudores" :people="people" empty="Sin arrendatario registrado.">
      <p v-if="lease.tenant && !lease.coDebtors.length" class="rounded-lg border border-dashed border-harbor-gray px-4 py-6 text-center text-sm text-harbor-black/50">Sin codeudores registrados.</p>
    </ContractsOverviewPeople>
    <ContractsOverviewSection v-if="payment.length" title="Lo que paga el arrendatario">
      <ContractsOverviewAmountLines :lines="payment" />
    </ContractsOverviewSection>
    <ContractsOverviewAdjustments :contract-id="lease.id" side="lease" :items="lease.recurringAdjustments" @changed="emit('changed')" />
    <ContractsOverviewRentHistory :contract="lease" @changed="emit('changed')" />
    <ContractsOverviewDocuments :lease="lease" @changed="emit('changed')" />
  </div>
</template>
