<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Loader2, Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  PERSON_FIELD_KEYS,
  buildOwnerPayload,
  emptyOwnerDraft,
  emptyPersonDraft,
  formatCop,
  formatDateOnly,
  leaseEnd,
  parseDigits,
  personName,
  repeatedDocuments,
  unitLabel,
  validateOwnerContract,
} from '~/lib/contracts'
import { scrollToFirstError } from '~/lib/scrollToError'
import { MAX_OWNERS, type OverviewLease, type PropertyRecord, type SelectOption } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

/**
 * Contrato de propietario nuevo con su inmueble, propietarios y cuentas. Con
 * lease completa ese contrato de arrendatario, del que salen el numero y el
 * inmueble. Todo o nada: si algo falla no se guarda nada.
 */
const props = defineProps<{
  lease: OverviewLease | null
  property: PropertyRecord | null
  complexes: ResidentialComplex[]
  propertyTypes: SelectOption[]
  advisors: SelectOption[]
}>()

const { createOwner } = useContracts()
const { getProperty } = useContractRecords()

const draft = reactive(emptyOwnerDraft())
if (props.lease) {
  draft.source = 'lease'
  // Propuestos del arrendatario, editables
  draft.startDate = props.lease.startDate
  draft.termMonths = String(props.lease.termMonths)
  draft.advisorUserId = props.lease.advisorUserId ? String(props.lease.advisorUserId) : ''
  draft.arrendasoftCode = props.lease.arrendasoftCode ?? ''
}

const chosen = ref<PropertyRecord | null>(null)
function choose(p: PropertyRecord) {
  chosen.value = p
  draft.propertyId = p.id
  draft.source = 'existing'
}

const rentPreview = computed(() => {
  const n = parseDigits(draft.ownerRentAmount)
  return n === null ? null : formatCop(n)
})
const endDate = computed(() => leaseEnd(draft.startDate, Number(String(draft.termMonths).trim())))
const duplicates = computed(() => repeatedDocuments(draft.owners))
const payeeOwners = computed(() => draft.owners.map(o => ({ localId: o.localId, personId: o.storedId, name: personName(o) })))

const formEl = ref<HTMLFormElement | null>(null)
const { busy, error, fieldErrors, failure, check, run, unplaced } = useContractAction()

const FIELDS = ['contract_suffix', 'owner_rent_amount', 'commission_pct', 'payment_day', 'withholding_pct', 'start_date', 'term_months', 'advisor_user_id', 'arrendasoft_code', 'notes', 'owners', 'payees']
const PROPERTY_FIELDS = ['residential_complex_id', 'unit_name', 'apartment', 'address', 'city', 'parking', 'storage_room', 'epm_contract_number', 'property_type_id'].map(f => `property.${f}`)
const PAYEE_FIELDS = ['bank_account_id', 'share_pct', 'account.bank', 'account.account_number']
const shownKeys = computed(() => new Set([
  ...FIELDS,
  ...(props.lease ? [] : ['contract_number', 'property_id', ...PROPERTY_FIELDS]),
  ...draft.owners.flatMap((_, i) => [`owners.${i}`, ...PERSON_FIELD_KEYS.map(k => `owners.${i}.${k}`)]),
  ...draft.payees.flatMap((_, i) => PAYEE_FIELDS.map(k => `payees.${i}.${k}`)),
]))

const { conflicts, open: conflictOpen, receive, resolve } = useNameConflicts(c => draft.owners[c.position - 1], () => submit())

async function submit() {
  if (!check(validateOwnerContract(draft))) return scrollToFirstError(formEl.value)
  const created = await run(() => createOwner(buildOwnerPayload(draft, props.lease?.id ?? null)))
  if (created) return navigateTo(`/documentos/contratos/${created.id}`)
  if (receive(failure.value)) error.value = null
  else scrollToFirstError(formEl.value)
}

/** 409 property_exists: el inmueble escrito ya esta registrado. */
const existing = useContractAction()
async function useExisting() {
  const id = Number(failure.value?.detail.property_id)
  const found = await existing.run(() => getProperty(id))
  if (!found) return
  choose(found)
  error.value = null
  failure.value = null
}

function removeOwner(index: number) {
  draft.owners.splice(index, 1)
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith('owners')))
}

const err = (key: string) => fieldErrors.value[key]
const cls = (key: string) => (fieldErrors.value[key] ? 'border-harbor-error' : '')
</script>

<template>
  <form ref="formEl" novalidate class="flex flex-col gap-4" @submit.prevent="submit">
    <fieldset :disabled="busy" class="flex min-w-0 flex-col gap-4">
      <ContractsLinkedContract v-if="lease && property" :contract="lease" :property="property" source="del arrendatario" />

      <section v-else class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Número e inmueble</h2>
        <div class="mb-4 grid grid-cols-6 gap-3">
          <ContractsField class="col-span-2" label="Número de contrato" for="ow-number" required :error="err('contract_number')">
            <Input id="ow-number" v-model="draft.contractNumber" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="1030" :class="cls('contract_number')" />
          </ContractsField>
        </div>
        <div class="mb-3 inline-flex rounded-lg bg-harbor-surface-gray p-0.5" role="radiogroup" aria-label="Inmueble">
          <button
            v-for="s in ([['existing', 'Inmueble registrado'], ['new', 'Inmueble nuevo']] as const)"
            :key="s[0]"
            type="button"
            role="radio"
            :aria-checked="draft.source === s[0]"
            class="rounded-md px-3 py-1 text-xs font-semibold transition-colors"
            :class="draft.source === s[0] ? 'bg-harbor-pure-white text-harbor-black shadow-sm' : 'text-harbor-black/60 hover:text-harbor-black'"
            @click="draft.source = s[0]"
          >
            {{ s[1] }}
          </button>
        </div>
        <template v-if="draft.source === 'existing'">
          <p v-if="chosen" class="mb-2 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <span class="font-semibold">{{ unitLabel(chosen) }}</span>
            <span class="text-xs">{{ [chosen.address, chosen.city].filter(Boolean).join(', ') }}</span>
          </p>
          <p v-if="err('property_id')" class="mb-2 text-xs text-harbor-error" role="alert">{{ err('property_id') }}</p>
          <ContractsPropertyPicker :selected-id="draft.propertyId" @select="choose" />
        </template>
        <ContractsPropertyFields v-else :property="draft.property" :complexes="complexes" :property-types="propertyTypes" :errors="fieldErrors" error-prefix="property." />
      </section>

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Condiciones</h2>
        <div class="grid grid-cols-6 gap-3">
          <ContractsField class="col-span-2" label="Canon del propietario" for="ow-rent" required :error="err('owner_rent_amount')" :hint="rentPreview">
            <Input id="ow-rent" v-model="draft.ownerRentAmount" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="1600000" :class="cls('owner_rent_amount')" />
          </ContractsField>
          <ContractsField class="col-span-1" label="Comisión (%)" for="ow-commission" required :error="err('commission_pct')">
            <Input id="ow-commission" v-model="draft.commissionPct" inputmode="decimal" autocomplete="off" class="font-mono" placeholder="8,5" :class="cls('commission_pct')" />
          </ContractsField>
          <ContractsField class="col-span-1" label="Día de pago" for="ow-day" required :error="err('payment_day')">
            <Input id="ow-day" v-model="draft.paymentDay" inputmode="numeric" maxlength="2" autocomplete="off" class="font-mono" placeholder="20" :class="cls('payment_day')" />
          </ContractsField>
          <ContractsField class="col-span-1" label="Retención (%)" for="ow-withholding" required :error="err('withholding_pct')">
            <Input id="ow-withholding" v-model="draft.withholdingPct" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('withholding_pct')" />
          </ContractsField>
          <ContractsField class="col-span-1" label="Sufijo" for="ow-suffix" :error="err('contract_suffix') ?? (lease ? err('contract_number') : undefined)">
            <Input id="ow-suffix" v-model="draft.contractSuffix" autocomplete="off" class="font-mono uppercase" maxlength="3" :class="cls('contract_suffix')" />
          </ContractsField>
          <p class="col-span-6 -mt-1 text-xs text-harbor-black/50">La retención es del primer propietario y aplica en todos sus contratos.</p>

          <ContractsField class="col-span-2" label="Fecha de inicio" for="ow-start" required :error="err('start_date')">
            <Input id="ow-start" v-model="draft.startDate" type="date" :class="cls('start_date')" />
          </ContractsField>
          <ContractsField class="col-span-2" label="Plazo (meses)" for="ow-term" required :error="err('term_months')" :hint="endDate ? `Hasta el ${formatDateOnly(endDate)}` : null">
            <Input id="ow-term" v-model="draft.termMonths" type="number" min="1" max="60" step="1" :class="cls('term_months')" />
          </ContractsField>
          <label class="col-span-2 flex items-center gap-2 self-center pt-4 text-sm text-harbor-black">
            <input v-model="draft.gmfExempt" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark"> Exento de 4×1000
          </label>

          <ContractsSelectField v-model="draft.advisorUserId" class="col-span-3" label="Asesor" :options="advisors" empty-label="Sin asesor" :current-label="lease?.advisorName" :error="err('advisor_user_id')" />
          <ContractsField class="col-span-3" label="Código Arrendasoft" for="ow-arrendasoft" :error="err('arrendasoft_code')">
            <Input id="ow-arrendasoft" v-model="draft.arrendasoftCode" autocomplete="off" maxlength="20" class="font-mono" :class="cls('arrendasoft_code')" />
          </ContractsField>
          <ContractsField class="col-span-6" label="Notas" for="ow-notes" :error="err('notes')">
            <Input id="ow-notes" v-model="draft.notes" autocomplete="off" maxlength="2000" :class="cls('notes')" />
          </ContractsField>
          <p v-if="lease" class="col-span-6 text-xs text-harbor-black/50">Inicio, plazo, asesor y código se proponen del arrendatario {{ lease.cto }}. Puedes cambiarlos.</p>
        </div>
      </section>

      <ContractsLeasePersonFields
        v-for="(p, i) in draft.owners"
        :key="p.localId"
        :person="p"
        :title="draft.owners.length > 1 ? `Propietario ${i + 1}` : 'Propietario'"
        :error-prefix="`owners.${i}`"
        :id-prefix="`owner-${p.localId}`"
        :errors="fieldErrors"
        :duplicate="duplicates.has(p.localId)"
        :removable="draft.owners.length > 1"
        :disabled="busy"
        contact-optional
        @remove="removeOwner(i)"
      />
      <div>
        <p v-if="err('owners')" class="mb-2 text-xs text-harbor-error" role="alert">{{ err('owners') }}</p>
        <Button v-if="draft.owners.length < MAX_OWNERS" type="button" variant="outline" size="sm" @click="draft.owners.push(emptyPersonDraft())">
          <Plus class="h-4 w-4" /> Agregar propietario
        </Button>
      </div>

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Cuentas de giro</h2>
        <ContractsPayeesEditor :payees="draft.payees" :owners="payeeOwners" :errors="fieldErrors" />
      </section>
    </fieldset>

    <ContractsNotice v-if="error" tone="error" :title="error" :items="unplaced(k => shownKeys.has(k))">
      <button v-if="failure?.code === 'property_exists'" type="button" class="mt-1 font-bold underline" :disabled="existing.busy.value" @click="useExisting">
        Usar el inmueble registrado
      </button>
      <p v-if="existing.error.value">{{ existing.error.value }}</p>
    </ContractsNotice>

    <div class="flex justify-end pb-6">
      <Button type="submit" :disabled="busy">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
        {{ busy ? 'Guardando…' : 'Crear contrato' }}
      </Button>
    </div>

    <ContractsNameConflictDialog v-model:open="conflictOpen" :conflicts="conflicts" @use-stored="c => resolve(c, c.stored)" @corrected="resolve" />
  </form>
</template>
