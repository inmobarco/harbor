<script setup lang="ts">
import { computed } from 'vue'
import { textOrDash, type OverviewField } from '~/lib/contracts'
import type { PropertyRecord } from '~/types/contract'

const props = defineProps<{ property: PropertyRecord }>()

const fields = computed<OverviewField[]>(() => {
  const p = props.property
  return [
    p.residentialComplexName
      ? { label: 'Conjunto', value: p.residentialComplexName }
      : { label: 'Unidad (sin conjunto)', value: textOrDash(p.unitName) },
    { label: 'Apartamento', value: textOrDash(p.apartment), mono: true },
    { label: 'Dirección', value: textOrDash(p.address), wide: true },
    { label: 'Ciudad', value: textOrDash(p.city) },
    { label: 'Tipo de inmueble', value: textOrDash(p.propertyTypeName) },
    { label: 'Parqueadero', value: textOrDash(p.parking), mono: true },
    { label: 'Cuarto útil', value: textOrDash(p.storageRoom), mono: true },
    { label: 'Contrato EPM', value: textOrDash(p.epmContractNumber), mono: true },
    { label: 'Código Wasi', value: textOrDash(p.wasiPropertyId), mono: true },
    // El nombre original de los importados con conjunto TEMPORAL
    ...(p.residentialComplexName && p.unitName && p.unitName !== p.residentialComplexName
      ? [{ label: 'Nombre original', value: p.unitName }]
      : []),
  ]
})
</script>

<template>
  <ContractsOverviewSection title="Inmueble">
    <template #actions><slot name="actions" /></template>
    <ContractsOverviewFields :fields="fields" />
  </ContractsOverviewSection>
</template>
