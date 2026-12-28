<script setup lang="ts">
import { personName } from '~/lib/contracts'
import type { ContractPersonFull } from '~/types/contract'

const props = defineProps<{
  title: string
  people: { person: ContractPersonFull, role: string, showWithholding?: boolean }[]
  empty: string
}>()

/** Nombre del representante legal, si esta en la misma lista. */
function representative(p: ContractPersonFull): string | null {
  const rep = p.legalRepresentativeId ? props.people.find(x => x.person.id === p.legalRepresentativeId) : undefined
  return rep ? personName(rep.person) : null
}
</script>

<template>
  <ContractsOverviewSection :title="title">
    <template #actions><slot name="actions" /></template>
    <div v-if="people.length" class="grid grid-cols-2 gap-3">
      <ContractsOverviewPersonCard
        v-for="p in people"
        :key="`${p.role}-${p.person.id}`"
        :person="p.person"
        :role="p.role"
        :legal-representative="representative(p.person)"
        :show-withholding="p.showWithholding"
      />
      <slot />
    </div>
    <p v-else class="text-sm text-harbor-black/50">{{ empty }}</p>
  </ContractsOverviewSection>
</template>
