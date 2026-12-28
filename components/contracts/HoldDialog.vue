<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Textarea } from '~/components/ui/textarea'
import type { OverviewOwner } from '~/types/contract'

/** Marcar "No pagar", corregir su motivo o quitarlo. */
const props = defineProps<{ open: boolean, owner: OverviewOwner, mode: 'save' | 'release' }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { saveHold, releaseHold } = useContractOperations()
const { busy, error, fieldErrors, reset, check, run } = useContractAction()
const text = ref('')
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  text.value = props.mode === 'save' ? props.owner.paymentHold?.reason ?? '' : ''
}, { immediate: true })

const release = computed(() => props.mode === 'release')
const field = computed(() => (release.value ? 'notes' : 'reason'))
const copy = computed(() => {
  if (release.value) {
    return { title: 'Quitar «No pagar»', description: 'Los meses retenidos no quedan pagados: márcalos cuando se giren.', confirm: 'Quitar', label: 'Nota (opcional)' }
  }
  return props.owner.paymentHold
    ? { title: 'Corregir el motivo', description: 'La marca sigue activa con la fecha en que se puso.', confirm: 'Guardar motivo', label: 'Motivo' }
    : { title: 'Marcar «No pagar»', description: 'Avisa que no se le gire al propietario hasta que alguien quite la marca.', confirm: 'Marcar «No pagar»', label: 'Motivo' }
})

async function submit() {
  const value = text.value.trim()
  if (!check(release.value || value ? {} : { reason: 'El motivo es obligatorio' })) return
  const done = await run(() => (release.value ? releaseHold(props.owner.id, value || null) : saveHold(props.owner.id, value)))
  if (!done) return
  emit('update:open', false)
  emit('saved')
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    :title="copy.title"
    :description="copy.description"
    :confirm-label="copy.confirm"
    :destructive="mode === 'save' && !owner.paymentHold"
    :busy="busy"
    :error="error"
    @update:open="v => emit('update:open', v)"
    @submit="submit"
  >
    <ContractsField :label="copy.label" for="hold-text" :required="!release" :error="fieldErrors[field]">
      <Textarea id="hold-text" v-model="text" rows="3" maxlength="1000" :placeholder="release ? '' : 'Debe administración de la unidad'" :class="fieldErrors[field] ? 'border-harbor-error' : ''" />
    </ContractsField>
  </ContractsFormDialog>
</template>
