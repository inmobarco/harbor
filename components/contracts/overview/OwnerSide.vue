<script setup lang="ts">
import { computed, ref } from 'vue'
import { Pencil } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatCop, formatPct, periodFields, textOrDash, type OverviewField } from '~/lib/contracts'
import type { OverviewOwner } from '~/types/contract'

/** Parte propietaria de la ficha. */
const props = defineProps<{ owner: OverviewOwner }>()
const emit = defineEmits<{ (e: 'changed', warnings?: string[]): void }>()

const termsOpen = ref(false)
const peopleOpen = ref(false)
const payeesOpen = ref(false)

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
      <template #actions><Button variant="outline" size="sm" @click="termsOpen = true"><Pencil class="h-4 w-4" /> Editar condiciones</Button></template>
      <ContractsOverviewFields :fields="fields" :notes="owner.notes" />
    </ContractsOverviewSection>
    <ContractsOverviewPeople title="Propietarios y apoderados" :people="people" empty="Sin propietarios registrados." @changed="emit('changed')">
      <template #actions><Button variant="outline" size="sm" @click="peopleOpen = true"><Pencil class="h-4 w-4" /> Cambiar personas</Button></template>
    </ContractsOverviewPeople>
    <ContractsOverviewPayees :payees="owner.payees">
      <template #actions><Button variant="outline" size="sm" @click="payeesOpen = true"><Pencil class="h-4 w-4" /> Editar cuentas</Button></template>
    </ContractsOverviewPayees>
    <ContractsOverviewPayout :owner="owner" @changed="w => emit('changed', w)" />
    <ContractsOverviewAdjustments :contract-id="owner.id" side="owner" :items="owner.recurringAdjustments" @changed="emit('changed')" />
    <ContractsOverviewRentHistory :contract="owner" @changed="emit('changed')" />
    <ContractsOverviewDocuments :contract="owner" side="owner" @changed="emit('changed')" />
    <ContractsTermsDialog v-model:open="termsOpen" side="owner" :contract="owner" @saved="emit('changed')" />
    <ContractsPartiesDialog v-model:open="peopleOpen" :contract="owner" @saved="w => emit('changed', w)" />
    <ContractsPayeesDialog v-model:open="payeesOpen" :owner="owner" @saved="emit('changed')" />
  </div>
</template>
