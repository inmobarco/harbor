<script setup lang="ts">
import { ref } from 'vue'
import { AlertTriangle } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import type { ContractPerson, NameConflict } from '~/types/contract'

/**
 * 409 person_name_mismatch: un documento ya esta registrado con otro nombre y
 * la API no guardo nada. Por cada persona el admin elige usar lo guardado o
 * corregir el tercero (PATCH). Cuando no queda ninguna, el padre reenvia.
 */
defineProps<{
  open: boolean
  conflicts: NameConflict[]
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'useStored', conflict: NameConflict): void
  (e: 'corrected', conflict: NameConflict, person: ContractPerson): void
}>()

function roleLabel(c: NameConflict): string {
  if (c.role === 'tenant') return 'Arrendatario'
  if (c.role === 'attorney') return 'Apoderado'
  return `${c.role === 'owner' ? 'Propietario' : 'Codeudor'} ${c.position}`
}

function fullName(first: string, last: string | null): string {
  return [first, last].filter(Boolean).join(' ')
}

const editOpen = ref(false)
const editing = ref<NameConflict | null>(null)

function correct(c: NameConflict) {
  editing.value = c
  editOpen.value = true
}

function onSaved(person: ContractPerson) {
  if (editing.value) emit('corrected', editing.value, person)
  editing.value = null
}
</script>

<template>
  <Dialog :open="open" @update:open="v => emit('update:open', v)">
    <DialogContent class="sm:max-w-[620px]">
      <DialogHeader>
        <DialogTitle class="flex items-center gap-2 text-lg font-bold text-harbor-black">
          <AlertTriangle class="h-5 w-5 text-amber-600" /> Documento registrado con otro nombre
        </DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          No se guardó nada. Elige qué nombre es el correcto para cada persona; el contrato se reenvía al resolverlas todas.
        </DialogDescription>
      </DialogHeader>

      <ul class="flex max-h-[60vh] flex-col gap-3 overflow-y-auto">
        <li
          v-for="c in conflicts"
          :key="`${c.role}-${c.position}`"
          class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-4"
        >
          <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
            {{ roleLabel(c) }} · {{ c.stored.idType }} <span class="font-mono">{{ c.stored.idNumber }}</span>
          </p>
          <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt class="text-harbor-black/50">Escrito</dt>
            <dd class="font-semibold text-harbor-black">{{ fullName(c.submitted.firstNames, c.submitted.lastNames) }}</dd>
            <dt class="text-harbor-black/50">Guardado</dt>
            <dd class="font-semibold text-harbor-black">{{ fullName(c.stored.firstNames, c.stored.lastNames) }}</dd>
          </dl>
          <div class="mt-3 flex flex-wrap gap-2">
            <Button size="sm" @click="emit('useStored', c)">Usar los datos guardados</Button>
            <Button size="sm" variant="outline" @click="correct(c)">Corregir el tercero</Button>
          </div>
        </li>
      </ul>

      <ContractsPersonEditDialog
        v-model:open="editOpen"
        :person="editing?.stored ?? null"
        :suggested-names="editing?.submitted ?? null"
        @saved="onSaved"
      />
    </DialogContent>
  </Dialog>
</template>
