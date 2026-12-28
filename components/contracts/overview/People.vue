<script setup lang="ts">
import { ref } from 'vue'
import { personName } from '~/lib/contracts'
import type { ContractPersonFull } from '~/types/contract'

const props = defineProps<{
  title: string
  people: { person: ContractPersonFull, role: string, showWithholding?: boolean }[]
  empty: string
}>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const editing = ref<ContractPersonFull | null>(null)
const editOpen = ref(false)
function edit(person: ContractPersonFull) {
  editing.value = person
  editOpen.value = true
}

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
        editable
        @edit="edit(p.person)"
      />
      <slot />
    </div>
    <p v-else class="text-sm text-harbor-black/50">{{ empty }}</p>
    <ContractsPersonEditDialog v-model:open="editOpen" :person="editing" full @saved="emit('changed')" />
  </ContractsOverviewSection>
</template>
