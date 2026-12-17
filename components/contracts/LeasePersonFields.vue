<script setup lang="ts">
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import { CONTRACT_ID_TYPES, type LeasePersonDraft } from '~/types/contract'

/**
 * Campos de una persona del contrato (arrendatario o codeudor). Edita el
 * objeto recibido en su lugar, como los editores de mantenimiento.
 */
const props = defineProps<{
  person: LeasePersonDraft
  /** Prefijo de las llaves de error de la API: "tenant" o "co_debtors.0". */
  errorPrefix: string
  /** Prefijo de los id de los inputs, unico en la pagina. */
  idPrefix: string
  errors: Record<string, string>
}>()

function err(field: string): string | undefined {
  return props.errors[`${props.errorPrefix}.${field}`]
}

function inputClass(field: string): string {
  return err(field) ? 'border-harbor-error' : ''
}

const id = (field: string) => `${props.idPrefix}-${field}`
</script>

<template>
  <div class="grid grid-cols-6 gap-3">
    <div class="col-span-3 space-y-1.5">
      <Label :for="id('first')" class="text-xs font-semibold text-harbor-black/70">Nombres *</Label>
      <Input :id="id('first')" v-model="person.firstNames" autocomplete="off" :class="inputClass('first_names')" />
      <p v-if="err('first_names')" class="text-xs text-harbor-error">{{ err('first_names') }}</p>
    </div>
    <div class="col-span-3 space-y-1.5">
      <Label :for="id('last')" class="text-xs font-semibold text-harbor-black/70">Apellidos *</Label>
      <Input :id="id('last')" v-model="person.lastNames" autocomplete="off" :class="inputClass('last_names')" />
      <p v-if="err('last_names')" class="text-xs text-harbor-error">{{ err('last_names') }}</p>
    </div>

    <div class="col-span-2 space-y-1.5">
      <Label class="text-xs font-semibold text-harbor-black/70">Tipo de documento *</Label>
      <Select v-model="person.idType">
        <SelectTrigger :class="inputClass('id_type')" aria-label="Tipo de documento">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem v-for="t in CONTRACT_ID_TYPES" :key="t" :value="t">{{ t }}</SelectItem>
        </SelectContent>
      </Select>
      <p v-if="err('id_type')" class="text-xs text-harbor-error">{{ err('id_type') }}</p>
    </div>
    <div class="col-span-4 space-y-1.5">
      <Label :for="id('doc')" class="text-xs font-semibold text-harbor-black/70">Número de documento *</Label>
      <Input :id="id('doc')" v-model="person.idNumber" autocomplete="off" class="font-mono" :class="inputClass('id_number')" />
      <p v-if="err('id_number')" class="text-xs text-harbor-error">{{ err('id_number') }}</p>
    </div>

    <div class="col-span-2 space-y-1.5">
      <Label :for="id('phone')" class="text-xs font-semibold text-harbor-black/70">Celular *</Label>
      <Input :id="id('phone')" v-model="person.phone" type="tel" autocomplete="off" class="font-mono" placeholder="3001234567" :class="inputClass('phone')" />
      <p v-if="err('phone')" class="text-xs text-harbor-error">{{ err('phone') }}</p>
    </div>
    <div class="col-span-4 space-y-1.5">
      <Label :for="id('email')" class="text-xs font-semibold text-harbor-black/70">Correo *</Label>
      <Input :id="id('email')" v-model="person.email" type="email" autocomplete="off" :class="inputClass('email')" />
      <p v-if="err('email')" class="text-xs text-harbor-error">{{ err('email') }}</p>
    </div>

    <div class="col-span-4 space-y-1.5">
      <Label :for="id('ec-name')" class="text-xs font-semibold text-harbor-black/70">Contacto de emergencia (opcional)</Label>
      <Input :id="id('ec-name')" v-model="person.emergencyContactName" autocomplete="off" :class="inputClass('emergency_contact_name')" />
      <p v-if="err('emergency_contact_name')" class="text-xs text-harbor-error">{{ err('emergency_contact_name') }}</p>
    </div>
    <div class="col-span-2 space-y-1.5">
      <Label :for="id('ec-phone')" class="text-xs font-semibold text-harbor-black/70">Celular de emergencia</Label>
      <Input :id="id('ec-phone')" v-model="person.emergencyContactPhone" type="tel" autocomplete="off" class="font-mono" :class="inputClass('emergency_contact_phone')" />
      <p v-if="err('emergency_contact_phone')" class="text-xs text-harbor-error">{{ err('emergency_contact_phone') }}</p>
    </div>
  </div>
</template>
