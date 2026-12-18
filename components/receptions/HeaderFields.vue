<script setup lang="ts">
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import type { ReceptionHeaderDraft } from '~/types/reception'

/**
 * Datos del caso: arrendatario, inmueble y fechas. Los errores llegan por
 * nombre de campo de la API (tenant_name, contract_end_date…).
 */
const props = defineProps<{
  draft: ReceptionHeaderDraft
  errors: Record<string, string>
  disabled?: boolean
  /** En la creacion el CTO se escribe arriba, antes de la precarga. */
  hideCto?: boolean
  idPrefix: string
}>()

function err(field: string): string | undefined {
  return props.errors[field]
}

function errClass(field: string): string {
  return err(field) ? 'border-harbor-error focus-visible:ring-harbor-error' : ''
}
</script>

<template>
  <fieldset :disabled="disabled" class="flex flex-col gap-5">
    <section>
      <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Contrato</h3>
      <div class="grid grid-cols-6 gap-3">
        <div v-if="!hideCto" class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-cto`" class="text-xs font-semibold text-harbor-black/70">CTO *</Label>
          <Input :id="`${idPrefix}-cto`" v-model="draft.contractNumber" maxlength="24" autocomplete="off" class="font-mono uppercase" :class="errClass('contract_number')" />
          <p v-if="err('contract_number')" class="text-xs text-harbor-error">{{ err('contract_number') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-end`" class="text-xs font-semibold text-harbor-black/70">Fin de contrato *</Label>
          <Input :id="`${idPrefix}-end`" v-model="draft.contractEndDate" type="date" :class="errClass('contract_end_date')" />
          <p v-if="err('contract_end_date')" class="text-xs text-harbor-error">{{ err('contract_end_date') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-moveout`" class="text-xs font-semibold text-harbor-black/70">Fecha de entrega <span class="font-medium text-harbor-black/40">· llaves</span></Label>
          <Input :id="`${idPrefix}-moveout`" v-model="draft.moveOutDate" type="date" :class="errClass('move_out_date')" />
          <p v-if="err('move_out_date')" class="text-xs text-harbor-error">{{ err('move_out_date') }}</p>
        </div>
      </div>
    </section>

    <section>
      <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Arrendatario</h3>
      <div class="grid grid-cols-6 gap-3">
        <div class="col-span-4 space-y-1.5">
          <Label :for="`${idPrefix}-tenant`" class="text-xs font-semibold text-harbor-black/70">Nombre *</Label>
          <Input :id="`${idPrefix}-tenant`" v-model="draft.tenantName" maxlength="150" autocomplete="off" class="uppercase" :class="errClass('tenant_name')" />
          <p v-if="err('tenant_name')" class="text-xs text-harbor-error">{{ err('tenant_name') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-doc`" class="text-xs font-semibold text-harbor-black/70">Documento</Label>
          <Input :id="`${idPrefix}-doc`" v-model="draft.tenantDocument" maxlength="20" autocomplete="off" class="font-mono" :class="errClass('tenant_document')" />
          <p v-if="err('tenant_document')" class="text-xs text-harbor-error">{{ err('tenant_document') }}</p>
        </div>
        <div class="col-span-4 space-y-1.5">
          <Label :for="`${idPrefix}-email`" class="text-xs font-semibold text-harbor-black/70">Correo</Label>
          <Input :id="`${idPrefix}-email`" v-model="draft.tenantEmail" type="email" maxlength="160" autocomplete="off" :class="errClass('tenant_email')" />
          <p v-if="err('tenant_email')" class="text-xs text-harbor-error">{{ err('tenant_email') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-phone`" class="text-xs font-semibold text-harbor-black/70">Celular</Label>
          <Input :id="`${idPrefix}-phone`" v-model="draft.tenantPhone" maxlength="20" inputmode="tel" autocomplete="off" class="font-mono" :class="errClass('tenant_phone')" />
          <p v-if="err('tenant_phone')" class="text-xs text-harbor-error">{{ err('tenant_phone') }}</p>
        </div>
      </div>
    </section>

    <section>
      <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h3>
      <div class="grid grid-cols-6 gap-3">
        <div class="col-span-3 space-y-1.5">
          <Label :for="`${idPrefix}-unit`" class="text-xs font-semibold text-harbor-black/70">Unidad o conjunto *</Label>
          <Input :id="`${idPrefix}-unit`" v-model="draft.unitName" maxlength="150" autocomplete="off" class="uppercase" :class="errClass('unit_name')" />
          <p v-if="err('unit_name')" class="text-xs text-harbor-error">{{ err('unit_name') }}</p>
        </div>
        <div class="col-span-1 space-y-1.5">
          <Label :for="`${idPrefix}-apt`" class="text-xs font-semibold text-harbor-black/70">Apto *</Label>
          <Input :id="`${idPrefix}-apt`" v-model="draft.apartment" maxlength="20" autocomplete="off" class="font-mono uppercase" :class="errClass('apartment')" />
          <p v-if="err('apartment')" class="text-xs text-harbor-error">{{ err('apartment') }}</p>
        </div>
        <div class="col-span-2 space-y-1.5">
          <Label :for="`${idPrefix}-city`" class="text-xs font-semibold text-harbor-black/70">Municipio *</Label>
          <Input :id="`${idPrefix}-city`" v-model="draft.city" maxlength="100" autocomplete="off" :class="errClass('city')" />
          <p v-if="err('city')" class="text-xs text-harbor-error">{{ err('city') }}</p>
        </div>
        <div class="col-span-6 space-y-1.5">
          <Label :for="`${idPrefix}-address`" class="text-xs font-semibold text-harbor-black/70">Dirección</Label>
          <Input :id="`${idPrefix}-address`" v-model="draft.address" maxlength="255" autocomplete="off" :class="errClass('address')" />
          <p v-if="err('address')" class="text-xs text-harbor-error">{{ err('address') }}</p>
        </div>
      </div>
    </section>
  </fieldset>
</template>
