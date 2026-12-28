<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { changedFields, ctoList, emptyPropertyDraft, propertyDraftFrom, propertyPayload, unitLabel, validateProperty } from '~/lib/contracts'
import type { PropertyRecord, SelectOption } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

/** Corrige un inmueble en todos los contratos que lo usan. */
const props = defineProps<{ open: boolean, property: PropertyRecord | null }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved', property: PropertyRecord): void }>()

const { fetchComplexes, fetchPropertyTypes, updateProperty } = useContractRecords()
const { busy, error, fieldErrors, failure, reset, check, run, unplaced } = useContractAction()

const draft = reactive(emptyPropertyDraft())
const catalogs = useContractAction()
const catalogError = catalogs.error
const complexes = ref<ResidentialComplex[] | null>(null)
const types = ref<SelectOption[]>([])
watch(() => props.open, async (isOpen) => {
  if (!isOpen || !props.property) return
  reset()
  Object.assign(draft, propertyDraftFrom(props.property))
  if (complexes.value) return
  const found = await catalogs.run(() => Promise.all([fetchComplexes(), fetchPropertyTypes()]))
  if (found) [complexes.value, types.value] = found
}, { immediate: true })

const affected = computed(() => ctoList(props.property?.contracts ?? []))
/** Contratos de la unidad que ya existe con esos datos (409 property_in_use). */
const otherCtos = computed(() => {
  const ctos = failure.value?.code === 'property_in_use' ? failure.value.detail.ctos : null
  return Array.isArray(ctos) && ctos.length ? [`Sus contratos: CTO ${ctos.join(', ')}`] : []
})

const FIELDS = ['residential_complex_id', 'unit_name', 'apartment', 'address', 'city', 'parking', 'storage_room', 'epm_contract_number', 'property_type_id', 'wasi_property_id']

async function save() {
  const current = props.property
  if (!current) return
  const errors: Record<string, string> = {}
  validateProperty(draft, '', errors)
  if (!check(errors)) return
  const changes = changedFields(propertyPayload(propertyDraftFrom(current)), propertyPayload(draft))
  const updated = Object.keys(changes).length ? await run(() => updateProperty(current.id, changes)) : current
  if (!updated) return
  emit('saved', updated)
  emit('update:open', false)
}
</script>

<template>
  <ContractsFormDialog
    :open="open"
    wide
    title="Corregir inmueble"
    :description="property ? `${unitLabel(property)}. Cambia en todos los contratos que lo usan.` : ''"
    confirm-label="Guardar inmueble"
    :busy="busy"
    :disabled="!complexes"
    :error="error ?? catalogError"
    :error-items="[...unplaced(k => FIELDS.includes(k)), ...otherCtos]"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <ContractsNotice v-if="affected" tone="info" :items="[`Lo usan los contratos: CTO ${affected}`]" />
    <Loader2 v-if="!complexes && !catalogError" class="mx-auto my-8 h-5 w-5 animate-spin text-harbor-black/40" />
    <ContractsPropertyFields v-else-if="complexes" :property="draft" :complexes="complexes" :property-types="types" :errors="fieldErrors" show-wasi />
  </ContractsFormDialog>
</template>
