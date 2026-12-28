<script setup lang="ts">
import { ref, watch } from 'vue'
import { Input } from '~/components/ui/input'
import { unitLabel } from '~/lib/contracts'
import type { OverviewLease, OverviewOwner, PropertyRecord } from '~/types/contract'

/** Lo comun a los dos lados: codigo de Arrendasoft y a que inmueble corresponden. */
const props = defineProps<{ open: boolean, contract: OverviewLease | OverviewOwner, property: PropertyRecord }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { updateGeneral } = useContracts()
const { busy, error, fieldErrors, reset, run, unplaced } = useContractAction()

const code = ref('')
const chosen = ref<PropertyRecord>(props.property)
const picking = ref(false)
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  code.value = props.contract.arrendasoftCode ?? ''
  chosen.value = props.property
  picking.value = false
}, { immediate: true })

function choose(p: PropertyRecord) {
  chosen.value = p
  picking.value = false
}

async function save() {
  const next = code.value.trim() || null
  const changes = {
    ...(next !== props.contract.arrendasoftCode ? { arrendasoft_code: next } : {}),
    ...(chosen.value.id !== props.property.id ? { property_id: chosen.value.id } : {}),
  }
  if (Object.keys(changes).length) {
    if (!await run(() => updateGeneral(props.contract.id, changes))) return
    emit('saved')
  }
  emit('update:open', false)
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    title="Editar datos comunes"
    description="Cambian en la parte propietaria y en la arrendataria."
    confirm-label="Guardar"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => k === 'arrendasoft_code')"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <ContractsField label="Código de Arrendasoft" for="gn-code" :error="fieldErrors.arrendasoft_code">
      <Input id="gn-code" v-model="code" maxlength="20" autocomplete="off" class="font-mono" />
    </ContractsField>
    <div class="space-y-2">
      <p class="text-xs font-semibold text-harbor-black/70">Inmueble</p>
      <div class="flex items-center justify-between gap-3 rounded-lg border border-harbor-gray px-3 py-2 text-sm">
        <span><span class="font-semibold">{{ unitLabel(chosen) }}</span><span v-if="chosen.id !== property.id" class="ml-2 text-xs text-harbor-black/50">antes {{ unitLabel(property) }}</span></span>
        <button type="button" class="text-xs font-bold text-harbor-blue-dark underline" @click="picking = !picking">{{ picking ? 'No cambiar' : 'Elegir otro' }}</button>
      </div>
      <ContractsPropertyPicker v-if="picking" :selected-id="chosen.id" @select="choose" />
      <p class="text-xs text-harbor-black/50">Úsalo si el contrato quedó en el inmueble equivocado. Para corregir sus datos usa «Corregir inmueble».</p>
    </div>
  </ContractsFormDialog>
</template>
