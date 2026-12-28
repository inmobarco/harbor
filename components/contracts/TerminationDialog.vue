<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Input } from '~/components/ui/input'
import { terminationChanges, terminationDraft, terminationTarget, validateTermination, type TerminationScope } from '~/lib/contracts'
import type { OverviewLease, OverviewOwner } from '~/types/contract'

/** Aviso y fecha real de terminacion: solo del arrendatario, o de los dos lados. */
const props = defineProps<{ open: boolean, lease: OverviewLease | null, owner: OverviewOwner | null }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { setTermination } = useContractOperations()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()

const scope = ref<TerminationScope>('lease')
const draft = reactive({ endingNoticeOn: '', terminatedOn: '' })
const target = computed(() => terminationTarget(scope.value, props.lease, props.owner))
function fill() {
  reset()
  Object.assign(draft, terminationDraft(target.value?.contracts ?? []))
}
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  // Con el arrendatario ya terminado, lo que falta es el propietario
  scope.value = !props.lease || (props.owner && props.lease.terminatedOn) ? 'both' : 'lease'
  fill()
}, { immediate: true })

const ownerOnly = computed(() => scope.value === 'both' && target.value?.id === props.owner?.id)
const effect = computed(() => {
  if (scope.value === 'lease') return props.owner ? 'El propietario sigue vigente: después se le puede agregar otro arrendatario.' : null
  return ownerOnly.value && props.lease ? 'El arrendatario ya tiene su fecha y la conserva: solo cambia el propietario.' : null
})
const changes = computed(() => terminationChanges(draft, target.value?.contracts ?? []))

async function save() {
  const to = target.value
  if (!to || !check(validateTermination(draft, to.contracts))) return
  if (!await run(() => setTermination(to.id, { scope: scope.value, ...changes.value }))) return
  emit('saved')
  emit('update:open', false)
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    title="Terminar contrato"
    description="Registra el aviso y la fecha real de terminación. Vacía una fecha para quitarla."
    confirm-label="Guardar terminación"
    :busy="busy"
    :disabled="!Object.keys(changes).length"
    :error="error"
    :error-items="unplaced(k => ['ending_notice_on', 'terminated_on'].includes(k))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <div v-if="lease && owner" class="space-y-2" role="radiogroup" aria-label="Qué se termina">
      <label class="flex items-center gap-2 text-sm"><input v-model="scope" type="radio" value="lease" class="h-4 w-4 accent-harbor-blue-dark" @change="fill"> Solo el arrendatario</label>
      <label class="flex items-center gap-2 text-sm"><input v-model="scope" type="radio" value="both" class="h-4 w-4 accent-harbor-blue-dark" @change="fill"> Arrendatario y propietario</label>
    </div>
    <ContractsNotice v-if="effect" tone="info" :items="[effect]" />
    <div class="grid grid-cols-2 gap-3">
      <ContractsField label="Aviso de terminación" for="tn-notice" :error="fieldErrors.ending_notice_on" hint="Cuándo se avisó">
        <Input id="tn-notice" v-model="draft.endingNoticeOn" type="date" :class="fieldErrors.ending_notice_on ? 'border-harbor-error' : ''" />
      </ContractsField>
      <ContractsField label="Fecha de terminación" for="tn-end" :error="fieldErrors.terminated_on" hint="Último día del contrato">
        <Input id="tn-end" v-model="draft.terminatedOn" type="date" :class="fieldErrors.terminated_on ? 'border-harbor-error' : ''" />
      </ContractsField>
    </div>
  </ContractsFormDialog>
</template>
