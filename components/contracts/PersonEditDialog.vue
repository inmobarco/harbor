<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import {
  applyStoredPerson,
  ctoList,
  emptyPersonDraft,
  personExtrasDraft,
  personExtrasPatch,
  personPatch,
  validatePercent,
  validatePerson,
} from '~/lib/contracts'
import { CONTRACT_ID_TYPES, type ContractPerson, type PersonRecord } from '~/types/contract'

/**
 * Corrige un tercero guardado (PATCH /staff/persons/{id}). Es la unica via para
 * cambiar nombre y documento. Desde el formulario de un contrato edita solo la
 * identidad: el contacto lo actualiza el contrato al guardarse. Con full edita
 * todo el registro y avisa a que contratos afecta.
 */
const props = defineProps<{
  open: boolean
  person: ContractPerson | null
  /** Nombre a proponer (p. ej. el enviado en un conflicto de nombre). */
  suggestedNames?: { firstNames: string, lastNames: string | null } | null
  full?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', person: ContractPerson): void
}>()

const { updatePerson, getPerson } = useContractRecords()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()

const form = reactive(emptyPersonDraft())
const extras = reactive(personExtrasDraft(null))
/** Registro completo, solo con full. */
const loader = useContractAction()
const loadError = loader.error
const record = ref<PersonRecord | null>(null)

watch(() => [props.open, props.person] as const, async ([isOpen, person]) => {
  record.value = null
  if (!isOpen || !person) return
  reset()
  applyStoredPerson(form, person)
  if (props.suggestedNames) {
    form.firstNames = props.suggestedNames.firstNames
    form.lastNames = props.suggestedNames.lastNames ?? ''
  }
  if (!props.full) return
  const found = await loader.run(() => getPerson(person.id))
  if (!found || !props.open || props.person?.id !== found.id) return
  record.value = found
  applyStoredPerson(form, found)
  Object.assign(extras, personExtrasDraft(found))
}, { immediate: true })

const legal = computed(() => form.kind === 'legal')
const ready = computed(() => !props.full || !!record.value)
const affected = computed(() => ctoList(record.value?.contracts ?? []))

function setKind(kind: 'natural' | 'legal') {
  form.kind = kind
  if (kind === 'legal') form.idType = 'NIT'
}

const IDENTITY = ['kind', 'first_names', 'last_names', 'id_type', 'id_number', 'id_check_digit']
const CONTACT = ['phone', 'email', 'emergency_contact_name', 'emergency_contact_phone', 'id_issue_place', 'withholding_pct', 'address', 'city', 'notes']
const shown = computed(() => (props.full ? [...IDENTITY, ...CONTACT] : IDENTITY))

function validate(changes: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {}
  validatePerson(form, 'p', errors, false)
  const percent = validatePercent(extras.withholdingPct)
  if (percent) errors['p.withholding_pct'] = percent
  // Un importado puede traer un dato que hoy no cumple: solo se revisa lo que cambio
  return Object.fromEntries(Object.entries(errors)
    .map(([k, m]) => [k.slice(2), m])
    .filter(([k]) => IDENTITY.includes(k) || k in changes))
}

async function save() {
  const person = record.value ?? props.person
  if (!person) return
  const changes: Record<string, unknown> = personPatch(person, form)
  if (record.value) Object.assign(changes, personExtrasPatch(record.value, extras))
  else for (const k of CONTACT) delete changes[k]
  if (!check(validate(changes))) return
  const updated = Object.keys(changes).length ? await run(() => updatePerson(person.id, changes)) : person
  if (!updated) return
  emit('saved', updated)
  emit('update:open', false)
}

const err = (field: string) => fieldErrors.value[field]
const cls = (field: string) => (fieldErrors.value[field] ? 'border-harbor-error' : '')
</script>

<template>
  <ContractsFormDialog
    :open="open"
    title="Editar tercero"
    :description="full ? 'Cambia en todos sus contratos. Los documentos ya generados conservan lo que se imprimió.' : 'Corrige nombre o documento. Los contratos ya generados no cambian: conservan lo que se imprimió.'"
    confirm-label="Guardar tercero"
    :busy="busy"
    :disabled="!ready"
    :error="error ?? loadError"
    :error-items="unplaced(k => shown.includes(k))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <Loader2 v-if="!ready && !loadError" class="mx-auto my-8 h-5 w-5 animate-spin text-harbor-black/40" />
    <div v-else-if="ready" class="grid grid-cols-6 gap-3">
      <ContractsNotice v-if="affected" class="col-span-6" tone="info" :items="[`Sus contratos: CTO ${affected}`]" />
      <div class="col-span-6">
        <div class="inline-flex rounded-lg bg-harbor-surface-gray p-0.5" role="radiogroup" aria-label="Tipo de persona">
          <button
            v-for="k in (['natural', 'legal'] as const)"
            :key="k"
            type="button"
            role="radio"
            :aria-checked="form.kind === k"
            class="rounded-md px-4 py-1.5 text-sm font-semibold transition-colors"
            :class="form.kind === k ? 'bg-harbor-pure-white text-harbor-black shadow-sm' : 'text-harbor-black/60 hover:text-harbor-black'"
            @click="setKind(k)"
          >
            {{ k === 'natural' ? 'Persona natural' : 'Persona jurídica' }}
          </button>
        </div>
      </div>

      <ContractsField :class="legal ? 'col-span-6' : 'col-span-3'" :label="legal ? 'Razón social' : 'Nombres'" for="pe-first" required :error="err('first_names')">
        <Input id="pe-first" v-model="form.firstNames" autocomplete="off" maxlength="120" :class="cls('first_names')" />
      </ContractsField>
      <ContractsField v-if="!legal" class="col-span-3" label="Apellidos" for="pe-last" required :error="err('last_names')">
        <Input id="pe-last" v-model="form.lastNames" autocomplete="off" maxlength="120" :class="cls('last_names')" />
      </ContractsField>
      <ContractsSelectField v-model="form.idType" class="col-span-2" label="Tipo de documento" required :options="CONTRACT_ID_TYPES.map(t => ({ value: t, label: t }))" :disabled="legal || busy" :error="err('id_type')" />
      <ContractsField :class="legal ? 'col-span-3' : 'col-span-4'" label="Número" for="pe-doc" required :error="err('id_number')">
        <Input id="pe-doc" v-model="form.idNumber" autocomplete="off" class="font-mono" :class="cls('id_number')" />
      </ContractsField>
      <ContractsField v-if="legal" class="col-span-1" label="DV" for="pe-dv" :error="err('id_check_digit')">
        <Input id="pe-dv" v-model="form.idCheckDigit" autocomplete="off" maxlength="1" inputmode="numeric" class="font-mono" :class="cls('id_check_digit')" />
      </ContractsField>
      <ContractsField v-if="full && !legal" class="col-span-6" label="Lugar de expedición" for="pe-issue" :error="err('id_issue_place')" hint="Se imprime en el contrato de propietario">
        <Input id="pe-issue" v-model="form.idIssuePlace" autocomplete="off" maxlength="100" :class="cls('id_issue_place')" />
      </ContractsField>

      <template v-if="full">
        <ContractsField class="col-span-2" label="Celular" for="pe-phone" :error="err('phone')">
          <Input id="pe-phone" v-model="form.phone" type="tel" autocomplete="off" class="font-mono" :class="cls('phone')" />
        </ContractsField>
        <ContractsField class="col-span-4" label="Correo" for="pe-email" :error="err('email')">
          <Input id="pe-email" v-model="form.email" type="email" autocomplete="off" maxlength="150" :class="cls('email')" />
        </ContractsField>
        <ContractsField class="col-span-4" label="Dirección de notificación" for="pe-address" :error="err('address')">
          <Input id="pe-address" v-model="form.address" autocomplete="off" maxlength="255" :class="cls('address')" />
        </ContractsField>
        <ContractsField class="col-span-2" label="Ciudad" for="pe-city" :error="err('city')">
          <Input id="pe-city" v-model="form.city" autocomplete="off" maxlength="100" :class="cls('city')" />
        </ContractsField>
        <ContractsField class="col-span-4" label="Contacto de emergencia" for="pe-ec-name" :error="err('emergency_contact_name')">
          <Input id="pe-ec-name" v-model="form.emergencyContactName" autocomplete="off" maxlength="150" :class="cls('emergency_contact_name')" />
        </ContractsField>
        <ContractsField class="col-span-2" label="Celular de emergencia" for="pe-ec-phone" :error="err('emergency_contact_phone')">
          <Input id="pe-ec-phone" v-model="form.emergencyContactPhone" type="tel" autocomplete="off" class="font-mono" :class="cls('emergency_contact_phone')" />
        </ContractsField>
        <ContractsField class="col-span-2" label="Retención (%)" for="pe-wh" required :error="err('withholding_pct')">
          <Input id="pe-wh" v-model="extras.withholdingPct" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('withholding_pct')" />
        </ContractsField>
        <ContractsField class="col-span-6" label="Notas" for="pe-notes" :error="err('notes')">
          <Textarea id="pe-notes" v-model="extras.notes" rows="2" maxlength="2000" />
        </ContractsField>
      </template>
    </div>
  </ContractsFormDialog>
</template>
