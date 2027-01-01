<script setup lang="ts">
import { computed } from 'vue'
import { Input } from '~/components/ui/input'
import type { PropertyDraft, SelectOption } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

/**
 * Datos de un inmueble. Edita el objeto recibido. Con conjunto, la direccion y
 * la ciudad son las del conjunto; sin conjunto se escriben.
 */
const props = defineProps<{
  property: PropertyDraft
  complexes: ResidentialComplex[]
  propertyTypes: SelectOption[]
  errors: Record<string, string>
  /** Prefijo de las llaves de error: "property." o vacio. */
  errorPrefix?: string
  showWasi?: boolean
  /** Solo conjunto o unidad y apartamento: el resto es de un inmueble registrado, que no se edita aqui. */
  identityOnly?: boolean
}>()

const complexOptions = computed(() => props.complexes.map(c => ({ value: String(c.id), label: c.name })))
const complexAddress = computed(() =>
  props.complexes.find(c => String(c.id) === props.property.residentialComplexId)?.address ?? null)

const err = (field: string) => props.errors[`${props.errorPrefix ?? ''}${field}`]
const cls = (field: string) => (err(field) ? 'border-harbor-error' : '')
</script>

<template>
  <div class="grid grid-cols-6 gap-3">
    <label class="col-span-6 flex w-fit items-center gap-2 text-sm text-harbor-black">
      <input v-model="property.hasComplex" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark">
      El inmueble está en un conjunto registrado
    </label>

    <ContractsSelectField
      v-if="property.hasComplex"
      v-model="property.residentialComplexId"
      class="col-span-4"
      label="Conjunto"
      required
      :options="complexOptions"
      placeholder="Elegir conjunto"
      :error="err('residential_complex_id')"
      :hint="complexAddress ? `Dirección: ${complexAddress}` : null"
    />
    <ContractsField v-else class="col-span-4" label="Nombre de la unidad" for="pf-unit" required :error="err('unit_name')">
      <Input id="pf-unit" v-model="property.unitName" maxlength="150" autocomplete="off" class="uppercase" :class="cls('unit_name')" />
    </ContractsField>
    <ContractsField class="col-span-2" label="Apartamento" for="pf-apt" required :error="err('apartment')">
      <Input id="pf-apt" v-model="property.apartment" maxlength="20" autocomplete="off" class="font-mono uppercase" :class="cls('apartment')" />
    </ContractsField>

    <template v-if="!property.hasComplex && !identityOnly">
      <ContractsField class="col-span-4" label="Dirección" for="pf-address" required :error="err('address')">
        <Input id="pf-address" v-model="property.address" maxlength="255" autocomplete="off" :class="cls('address')" />
      </ContractsField>
      <ContractsField class="col-span-2" label="Ciudad" for="pf-city" required :error="err('city')">
        <Input id="pf-city" v-model="property.city" maxlength="100" autocomplete="off" :class="cls('city')" />
      </ContractsField>
    </template>

    <template v-if="!identityOnly">
    <ContractsField class="col-span-2" label="Parqueadero" for="pf-parking" :error="err('parking')">
      <Input id="pf-parking" v-model="property.parking" maxlength="20" autocomplete="off" class="font-mono" :class="cls('parking')" />
    </ContractsField>
    <ContractsField class="col-span-2" label="Cuarto útil" for="pf-storage" :error="err('storage_room')">
      <Input id="pf-storage" v-model="property.storageRoom" maxlength="20" autocomplete="off" class="font-mono" :class="cls('storage_room')" />
    </ContractsField>
    <ContractsField class="col-span-2" label="Contrato EPM" for="pf-epm" :error="err('epm_contract_number')">
      <Input id="pf-epm" v-model="property.epmContractNumber" maxlength="30" autocomplete="off" class="font-mono" :class="cls('epm_contract_number')" />
    </ContractsField>
    <ContractsSelectField
      v-model="property.propertyTypeId"
      class="col-span-3"
      label="Tipo de inmueble"
      :options="propertyTypes"
      empty-label="Sin definir"
      :error="err('property_type_id')"
      hint="Sin tipo se imprime como apartamento y se trata como vivienda al renovar"
    />
    <ContractsField v-if="showWasi" class="col-span-3" label="Código Wasi" for="pf-wasi" :error="err('wasi_property_id')">
      <Input id="pf-wasi" v-model="property.wasiPropertyId" maxlength="9" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls('wasi_property_id')" />
    </ContractsField>
    </template>
  </div>
</template>
