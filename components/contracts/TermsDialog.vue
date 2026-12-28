<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { formatCop, leaseEnd, parseDigits, parseInteger, rentFromRenewal, termsChanges, termsDraft, validateTerms } from '~/lib/contracts'
import type { ContractSide, OverviewLease, OverviewOwner, SelectOption, TermsDraft } from '~/types/contract'

/** Condiciones de un lado del contrato. Guarda solo lo que cambio; no genera documentos. */
const props = defineProps<{ open: boolean, side: ContractSide, contract: OverviewLease | OverviewOwner }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void, (e: 'saved'): void }>()

const { updateSide } = useContracts()
const { fetchAdvisors } = useContractRecords()
const { busy, error, fieldErrors, reset, check, run, unplaced } = useContractAction()

const before = ref<TermsDraft>(termsDraft(props.contract))
const draft = reactive<TermsDraft>(termsDraft(props.contract))
const advisors = ref<SelectOption[]>([])
watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  reset()
  before.value = termsDraft(props.contract)
  Object.assign(draft, before.value)
  // Sin la lista queda el asesor guardado
  if (!advisors.value.length) fetchAdvisors().then((found) => { advisors.value = found }).catch(() => {})
}, { immediate: true })

const owner = computed(() => props.side === 'owner')
const rentKey = computed(() => (owner.value ? 'owner_rent_amount' : 'rent_amount'))
const dayKey = computed(() => (owner.value ? 'payment_day' : 'cutoff_day'))
const rentLocked = computed(() => rentFromRenewal(props.contract))
const renewed = computed(() => props.contract.renewals.some(r => !r.cancelledAt))
/** La retencion es del tercero: sin arrendatario no hay a quien ponersela. */
const hasPerson = computed(() => ('parties' in props.contract ? true : !!props.contract.tenant))
const cop = (value: string) => {
  const n = parseDigits(value)
  return n ? formatCop(n) : null
}

/** Al cambiar inicio o plazo se propone el fin, como lo calcula la API. Con renovaciones el fin es el de la ultima. */
function proposeEnd() {
  if (renewed.value) return
  draft.endDate = leaseEnd(draft.startDate, parseInteger(draft.termMonths) ?? 0) ?? draft.endDate
}

const shown = computed(() => [
  'contract_suffix', rentKey.value, dayKey.value, 'start_date', 'term_months', 'end_date', 'withholding_pct', 'advisor_user_id', 'notes',
  ...(owner.value ? ['commission_pct'] : ['insurer', 'insurance_study_number', 'security_deposit_amount', 'security_deposit_returned_on']),
])

async function save() {
  if (!check(validateTerms(before.value, draft, props.side))) return
  const changes = termsChanges(before.value, draft, props.side)
  if (Object.keys(changes).length) {
    if (!await run(() => updateSide(props.side, props.contract.id, changes))) return
    emit('saved')
  }
  emit('update:open', false)
}

const err = (key: string) => fieldErrors.value[key]
const cls = (key: string) => (fieldErrors.value[key] ? 'border-harbor-error' : '')
</script>

<template>
  <ContractsFormDialog
    :open="open"
    wide
    :title="owner ? 'Editar condiciones del propietario' : 'Editar condiciones del arrendamiento'"
    :description="owner ? 'No cambia la parte arrendataria.' : 'No cambia la parte propietaria. Los documentos no se generan de nuevo solos: hazlo después si hace falta.'"
    confirm-label="Guardar condiciones"
    :busy="busy"
    :error="error"
    :error-items="unplaced(k => shown.includes(k))"
    @update:open="v => emit('update:open', v)"
    @submit="save"
  >
    <div class="grid grid-cols-6 gap-3">
      <ContractsField
        class="col-span-2"
        :label="owner ? 'Canon del propietario' : 'Canon'"
        for="tm-rent"
        required
        :error="err(rentKey)"
        :hint="rentLocked ? 'Viene de una renovación: deshazla para corregirlo' : cop(draft.rent)"
      >
        <Input id="tm-rent" v-model="draft.rent" inputmode="numeric" autocomplete="off" class="font-mono" :disabled="rentLocked" :class="cls(rentKey)" />
      </ContractsField>
      <ContractsField class="col-span-2" label="Día de pago" for="tm-day" required :error="err(dayKey)">
        <Input id="tm-day" v-model="draft.day" inputmode="numeric" maxlength="2" autocomplete="off" class="font-mono" :class="cls(dayKey)" />
      </ContractsField>
      <ContractsField class="col-span-2" label="Sufijo del CTO" for="tm-suffix" :error="err('contract_suffix')" :hint="`CTO ${contract.contractNumber}${draft.suffix.trim().toUpperCase()}`">
        <Input id="tm-suffix" v-model="draft.suffix" maxlength="3" autocomplete="off" class="font-mono uppercase" :class="cls('contract_suffix')" />
      </ContractsField>

      <ContractsField class="col-span-2" label="Inicio" for="tm-start" required :error="err('start_date')">
        <Input id="tm-start" v-model="draft.startDate" type="date" :class="cls('start_date')" @change="proposeEnd" />
      </ContractsField>
      <ContractsField class="col-span-2" label="Plazo inicial (meses)" for="tm-term" required :error="err('term_months')">
        <Input id="tm-term" v-model="draft.termMonths" inputmode="numeric" maxlength="2" autocomplete="off" class="font-mono" :class="cls('term_months')" @change="proposeEnd" />
      </ContractsField>
      <ContractsField class="col-span-2" label="Fin" for="tm-end" required :error="err('end_date')" :hint="renewed ? 'Es el fin de la última renovación' : null">
        <Input id="tm-end" v-model="draft.endDate" type="date" :class="cls('end_date')" />
      </ContractsField>

      <template v-if="owner">
        <ContractsField class="col-span-2" label="Comisión (%)" for="tm-commission" required :error="err('commission_pct')">
          <Input id="tm-commission" v-model="draft.commissionPct" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('commission_pct')" />
        </ContractsField>
        <label class="col-span-2 flex items-center gap-2 self-start pt-8 text-sm text-harbor-black">
          <input v-model="draft.gmfExempt" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark"> Exento de 4×1000
        </label>
      </template>
      <template v-else>
        <ContractsField class="col-span-2" label="Aseguradora" for="tm-insurer" required :error="err('insurer')">
          <Input id="tm-insurer" v-model="draft.insurer" maxlength="80" autocomplete="off" class="uppercase" :class="cls('insurer')" />
        </ContractsField>
        <ContractsField class="col-span-2" label="Número de estudio" for="tm-study" :error="err('insurance_study_number')">
          <Input id="tm-study" v-model="draft.insuranceStudyNumber" maxlength="30" autocomplete="off" class="font-mono" :class="cls('insurance_study_number')" />
        </ContractsField>
      </template>
      <ContractsField
        v-if="hasPerson"
        class="col-span-2"
        label="Retención (%)"
        for="tm-wh"
        required
        :error="err('withholding_pct')"
        :hint="owner ? 'Del primer propietario: cambia en todos sus contratos' : 'Del arrendatario: cambia en todos sus contratos'"
      >
        <Input id="tm-wh" v-model="draft.withholdingPct" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('withholding_pct')" />
      </ContractsField>

      <template v-if="!owner">
        <ContractsField class="col-span-2" label="Depósito de seguridad" for="tm-deposit" :error="err('security_deposit_amount')" :hint="cop(draft.depositAmount)">
          <Input id="tm-deposit" v-model="draft.depositAmount" inputmode="numeric" autocomplete="off" class="font-mono" :class="cls('security_deposit_amount')" />
        </ContractsField>
        <ContractsField class="col-span-2" label="Depósito devuelto el" for="tm-returned" :error="err('security_deposit_returned_on')">
          <Input id="tm-returned" v-model="draft.depositReturnedOn" type="date" :class="cls('security_deposit_returned_on')" />
        </ContractsField>
      </template>
      <ContractsSelectField v-model="draft.advisorUserId" :class="owner ? 'col-span-3' : 'col-span-2'" label="Asesor" :options="advisors" empty-label="Sin asesor" :current-label="contract.advisorName" :error="err('advisor_user_id')" />
      <ContractsField class="col-span-6" label="Notas" for="tm-notes" :error="err('notes')">
        <Textarea id="tm-notes" v-model="draft.notes" rows="2" maxlength="2000" />
      </ContractsField>
    </div>
  </ContractsFormDialog>
</template>
