<script setup lang="ts">
import { computed } from 'vue'
import { formatCop, formatPct, periodFields, textOrDash, type OverviewField } from '~/lib/contracts'
import type { OverviewOwner } from '~/types/contract'

/** Parte propietaria de la ficha. */
const props = defineProps<{ owner: OverviewOwner }>()
const emit = defineEmits<{ (e: 'changed', warnings?: string[]): void }>()

const fields = computed<OverviewField[]>(() => {
  const o = props.owner
  return [
    { label: 'Canon del propietario', value: formatCop(o.ownerRentAmount) },
    { label: 'Comisión', value: formatPct(o.commissionPct) },
    { label: 'Día de pago', value: textOrDash(o.paymentDay) },
    { label: '4×1000', value: o.gmfExempt ? 'Exento' : 'No exento' },
    ...periodFields(o),
    { label: 'Asesor', value: textOrDash(o.advisorName) },
    { label: 'Código Arrendasoft', value: textOrDash(o.arrendasoftCode), mono: true },
  ]
})

const people = computed(() => (['owner', 'attorney'] as const).flatMap((role) => {
  const parties = props.owner.parties.filter(p => p.role === role)
  const label = role === 'owner' ? 'Propietario' : 'Apoderado'
  return parties.map((person, i) => ({ person, role: parties.length > 1 ? `${label} ${i + 1}` : label, showWithholding: role === 'owner' }))
}))
</script>

<template>
  <div class="flex flex-col gap-4">
    <ContractsOverviewSection title="Condiciones del propietario">
      <ContractsOverviewFields :fields="fields" :notes="owner.notes" />
    </ContractsOverviewSection>
    <ContractsOverviewPeople title="Propietarios y apoderados" :people="people" empty="Sin propietarios registrados." />
    <ContractsOverviewPayees :payees="owner.payees" />
    <ContractsOverviewPayout :owner="owner" @changed="w => emit('changed', w)" />
    <ContractsOverviewAdjustments :contract-id="owner.id" side="owner" :items="owner.recurringAdjustments" @changed="emit('changed')" />
    <ContractsOverviewRentHistory :contract="owner" @changed="emit('changed')" />
  </div>
</template>
