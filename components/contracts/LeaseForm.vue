<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { AlertTriangle, CheckCircle2, Loader2, Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  CONTRACT_FIELD_KEYS,
  ContractApiError,
  PERSON_FIELD_KEYS,
  buildLeasePayload,
  emptyLeaseDraft,
  emptyPersonDraft,
  formatCop,
  formatDateOnly,
  leaseEnd,
  parseDigits,
  repeatedDocuments,
  startDateWarning,
  validateLease,
} from '~/lib/contracts'
import { scrollToFirstError } from '~/lib/scrollToError'
import {
  CONTRACT_CUTOFF_DAYS,
  MAX_CO_DEBTORS,
  MIN_CO_DEBTORS_NEW,
  type LeaseDocumentsResult,
  type OverviewOwner,
  type PropertyRecord,
  type SelectOption,
} from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

/**
 * Contrato de arrendatario nuevo: guarda y genera contrato y carta. Con owner
 * completa ese contrato de propietario, del que salen el numero y el inmueble.
 * Habeas Data: los datos de terceros viven solo aqui y se descartan al salir.
 */
const props = defineProps<{
  owner: OverviewOwner | null
  property: PropertyRecord | null
  complexes: ResidentialComplex[]
  advisors: SelectOption[]
}>()
const emit = defineEmits<{ (e: 'again'): void }>()

const { createLease, getDocuments } = useContracts()
const { lookupProperty } = useContractRecords()

const draft = reactive(emptyLeaseDraft())
if (props.owner) {
  // Propuestos y editables. Los dos lados llevan el mismo codigo de Arrendasoft
  draft.advisorUserId = props.owner.advisorUserId ? String(props.owner.advisorUserId) : ''
  draft.arrendasoftCode = props.owner.arrendasoftCode ?? ''
}

const complexOptions = computed(() => props.complexes.map(c => ({ value: String(c.id), label: c.name })))
const complexAddress = computed(() => props.complexes.find(c => String(c.id) === draft.residentialComplexId)?.address ?? null)

// --- Inmueble: precarga por conjunto y apartamento ---------------------------
type PropertyState = 'idle' | 'loading' | 'found' | 'new' | 'error'
const propertyState = ref<PropertyState>('idle')
const propertyError = ref<string | null>(null)
/** Ultimo valor puesto automaticamente: se reemplaza solo si el admin no lo cambio. */
const autoFilled = { address: '', parking: '', storageRoom: '' }
let propertyCtrl: AbortController | null = null
onBeforeUnmount(() => propertyCtrl?.abort())

function autoSet(field: 'address' | 'parking' | 'storageRoom', value: string) {
  if (draft[field] === '' || draft[field] === autoFilled[field]) draft[field] = value
  autoFilled[field] = value
}

async function lookupCurrentProperty() {
  const complexId = Number(draft.residentialComplexId)
  const apartment = draft.apartment.replace(/\s+/g, ' ').trim()
  propertyCtrl?.abort()
  if (!complexId || !apartment || apartment.length > 20) {
    propertyState.value = 'idle'
    return
  }
  const ctrl = new AbortController()
  propertyCtrl = ctrl
  propertyState.value = 'loading'
  propertyError.value = null
  try {
    const found = await lookupProperty(complexId, apartment, ctrl.signal)
    if (ctrl.signal.aborted) return
    if (found) {
      autoSet('parking', found.parking ?? '')
      autoSet('storageRoom', found.storageRoom ?? '')
    }
    autoSet('address', found?.addressOverride ?? complexAddress.value ?? '')
    propertyState.value = found ? 'found' : 'new'
  } catch (e) {
    if (ctrl.signal.aborted) return
    propertyState.value = 'error'
    propertyError.value = e instanceof ContractApiError ? e.message : 'No se pudo buscar el inmueble'
  }
}

function onComplexChange(value: string) {
  draft.residentialComplexId = value
  autoSet('address', complexAddress.value ?? '')
  if (draft.apartment.trim()) lookupCurrentProperty()
}

const addressChanged = computed(() => {
  const a = draft.address.replace(/\s+/g, ' ').trim()
  return !!a && a !== (complexAddress.value ?? '').replace(/\s+/g, ' ').trim()
})

// --- Vista previa y avisos ---------------------------------------------------
const rentPreview = computed(() => {
  const n = parseDigits(draft.rentAmount)
  return n === null ? null : formatCop(n)
})
const endDate = computed(() => leaseEnd(draft.startDate, Number(String(draft.termMonths).trim())))
const startWarning = computed(() => (draft.startDate ? startDateWarning(draft.startDate) : null))
const duplicates = computed(() => repeatedDocuments([draft.tenant, ...draft.coDebtors]))
/** Los CTO de arrendatarios anteriores no se pueden repetir. */
const usedCtos = computed(() => props.owner?.leases.map(l => l.cto) ?? [])
const activeLease = computed(() => props.owner?.leases.find(l => l.status !== 'terminated') ?? null)
const cutoffOptions = CONTRACT_CUTOFF_DAYS.map(d => ({ value: String(d), label: String(d) }))

// --- Envio -------------------------------------------------------------------
const formEl = ref<HTMLFormElement | null>(null)
const result = ref<LeaseDocumentsResult | null>(null)
const { busy, error, fieldErrors, failure, check, run, unplaced } = useContractAction()

const shownKeys = computed(() => new Set([
  // Los del inmueble no se muestran al completar un propietario
  ...(props.owner ? ['contract_suffix', 'rent_amount', 'insurer', 'insurance_study_number', 'start_date', 'term_months', 'cutoff_day'] : CONTRACT_FIELD_KEYS),
  'withholding_pct', 'advisor_user_id', 'arrendasoft_code', 'notes', 'co_debtors', 'tenant',
  ...PERSON_FIELD_KEYS.map(k => `tenant.${k}`),
  ...draft.coDebtors.flatMap((_, i) => [`co_debtors.${i}`, ...PERSON_FIELD_KEYS.map(k => `co_debtors.${i}.${k}`)]),
]))

const { conflicts, open: conflictOpen, receive, resolve } = useNameConflicts(
  c => (c.role === 'tenant' ? draft.tenant : draft.coDebtors[c.position - 1]),
  () => submit(),
)

async function submit() {
  if (!check(validateLease(draft, !!props.owner))) return scrollToFirstError(formEl.value)
  const created = await run(() => createLease(buildLeasePayload(draft, complexAddress.value, props.owner?.id ?? null)))
  if (created) {
    result.value = created
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } else if (receive(failure.value)) error.value = null
  else scrollToFirstError(formEl.value)
}

function removeCoDebtor(index: number) {
  draft.coDebtors.splice(index, 1)
  // Los indices de los errores ya no corresponden
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith('co_debtors')))
}

const err = (key: string) => fieldErrors.value[key]
const cls = (key: string) => (fieldErrors.value[key] ? 'border-harbor-error' : '')

// --- Resultado ---------------------------------------------------------------
const links = useContractAction()

/** Las URL vencen a los 15 minutos: se piden de nuevo, sin regenerar. */
async function refreshLinks() {
  const current = result.value
  if (!current) return
  const fresh = await links.run(() => getDocuments(current.contractId))
  if (fresh) result.value = { ...fresh, warnings: current.warnings }
}
</script>

<template>
  <section v-if="result" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-6">
    <div class="flex items-start gap-3">
      <CheckCircle2 class="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
      <div>
        <p class="text-base font-bold text-harbor-black">Contrato elaborado</p>
        <p class="text-sm text-harbor-black/60">Descarga el contrato y la carta de presentación.</p>
      </div>
    </div>
    <ContractsNotice v-if="result.warnings.length" class="mt-4" tone="warning" :items="result.warnings" />
    <div class="mt-5">
      <p v-if="links.busy.value" class="mb-2 flex items-center gap-2 text-xs text-harbor-black/50" role="status">
        <Loader2 class="h-3.5 w-3.5 animate-spin" /> Pidiendo enlaces nuevos…
      </p>
      <p v-if="links.error.value" class="mb-2 text-xs text-harbor-error" role="alert">{{ links.error.value }}</p>
      <ContractsDocumentLinks :documents="result.documents" @expired="refreshLinks" />
    </div>
    <div class="mt-6 flex justify-end gap-2">
      <Button variant="outline" @click="emit('again')">Elaborar otro contrato</Button>
      <Button as-child><NuxtLink :to="`/documentos/contratos/${result.contractId}`">Ver la ficha</NuxtLink></Button>
    </div>
  </section>

  <form v-else ref="formEl" novalidate class="flex flex-col gap-4" @submit.prevent="submit">
    <fieldset :disabled="busy" class="flex min-w-0 flex-col gap-4">
      <ContractsLinkedContract v-if="owner && property" :contract="owner" :property="property" source="del propietario" />
      <ContractsNotice v-if="activeLease" tone="warning" :items="[`Este propietario ya tiene un arrendatario vigente: ${activeLease.cto}. Termínalo antes si el nuevo lo reemplaza.`]" />

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Contrato</h2>
        <div class="grid grid-cols-6 gap-3">
          <ContractsField v-if="!owner" class="col-span-2" label="Número de contrato" for="ct-number" required :error="err('contract_number')">
            <Input id="ct-number" v-model="draft.contractNumber" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="450" :class="cls('contract_number')" />
          </ContractsField>
          <ContractsField
            :class="owner ? 'col-span-2' : 'col-span-1'"
            label="Sufijo"
            for="ct-suffix"
            :error="err('contract_suffix') ?? err('contract_number')"
            :hint="usedCtos.length ? `Ya usados: ${usedCtos.join(', ')}` : null"
          >
            <Input id="ct-suffix" v-model="draft.contractSuffix" autocomplete="off" class="font-mono uppercase" placeholder="A" maxlength="3" :class="cls('contract_suffix')" />
          </ContractsField>
          <ContractsField :class="owner ? 'col-span-4' : 'col-span-3'" label="Canon mensual" for="ct-rent" required :error="err('rent_amount')" :hint="rentPreview">
            <Input id="ct-rent" v-model="draft.rentAmount" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="2300000" :class="cls('rent_amount')" />
          </ContractsField>

          <ContractsField class="col-span-2" label="Fecha de inicio" for="ct-start" required :error="err('start_date')">
            <Input id="ct-start" v-model="draft.startDate" type="date" :class="cls('start_date')" />
          </ContractsField>
          <ContractsField class="col-span-2" label="Plazo (meses)" for="ct-term" required :error="err('term_months')">
            <Input id="ct-term" v-model="draft.termMonths" type="number" min="1" max="60" step="1" :class="cls('term_months')" />
          </ContractsField>
          <ContractsSelectField v-model="draft.cutoffDay" class="col-span-2" label="Día de corte" required :options="cutoffOptions" :error="err('cutoff_day')" />
          <p v-if="endDate" class="col-span-6 -mt-1 text-xs text-harbor-black/60">
            Vigencia: del <span class="font-semibold text-harbor-black">{{ formatDateOnly(draft.startDate) }}</span>
            al <span class="font-semibold text-harbor-black">{{ formatDateOnly(endDate) }}</span>.
          </p>
          <ContractsNotice v-if="startWarning" class="col-span-6" tone="warning" :items="[startWarning]" />

          <ContractsField class="col-span-2" label="Aseguradora" for="ct-insurer" required :error="err('insurer')">
            <Input id="ct-insurer" v-model="draft.insurer" autocomplete="off" placeholder="AFFI, SURA…" class="uppercase" :class="cls('insurer')" />
          </ContractsField>
          <ContractsField class="col-span-2" label="Número de estudio" for="ct-study" :error="err('insurance_study_number')">
            <Input id="ct-study" v-model="draft.insuranceStudyNumber" autocomplete="off" class="font-mono" :class="cls('insurance_study_number')" />
          </ContractsField>
          <ContractsField class="col-span-2" label="Retención del arrendatario (%)" for="ct-withholding" :error="err('withholding_pct')" hint="Vacío: la que tenga guardada">
            <Input id="ct-withholding" v-model="draft.withholdingPct" inputmode="decimal" autocomplete="off" class="font-mono" :class="cls('withholding_pct')" />
          </ContractsField>

          <ContractsSelectField v-model="draft.advisorUserId" class="col-span-3" label="Asesor" :options="advisors" empty-label="Sin asesor" :current-label="owner?.advisorName" :error="err('advisor_user_id')" />
          <ContractsField class="col-span-3" label="Código Arrendasoft" for="ct-arrendasoft" :error="err('arrendasoft_code')">
            <Input id="ct-arrendasoft" v-model="draft.arrendasoftCode" autocomplete="off" maxlength="20" class="font-mono" :class="cls('arrendasoft_code')" />
          </ContractsField>
          <ContractsField class="col-span-6" label="Notas" for="ct-notes" :error="err('notes')">
            <Input id="ct-notes" v-model="draft.notes" autocomplete="off" maxlength="2000" :class="cls('notes')" />
          </ContractsField>
        </div>
      </section>

      <section v-if="!owner" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h2>
          <span v-if="propertyState === 'loading'" class="flex items-center gap-1 text-xs text-harbor-black/40"><Loader2 class="h-3 w-3 animate-spin" /> Buscando inmueble…</span>
          <span v-else-if="propertyState === 'found'" class="text-xs font-semibold text-emerald-700">Inmueble registrado: datos precargados</span>
          <span v-else-if="propertyState === 'new'" class="text-xs text-harbor-black/50">Inmueble nuevo: se registra al elaborar</span>
        </div>
        <div class="grid grid-cols-6 gap-3">
          <ContractsSelectField
            :model-value="draft.residentialComplexId"
            class="col-span-4"
            label="Conjunto"
            required
            :options="complexOptions"
            placeholder="Elegir conjunto"
            :error="err('residential_complex_id')"
            @update:model-value="onComplexChange"
          />
          <ContractsField class="col-span-2" label="Apartamento" for="ct-apt" required :error="err('apartment')">
            <Input id="ct-apt" v-model="draft.apartment" autocomplete="off" maxlength="20" class="font-mono uppercase" placeholder="2308" :class="cls('apartment')" @change="lookupCurrentProperty" />
          </ContractsField>
          <p v-if="propertyError" class="col-span-6 flex items-center gap-2 text-xs text-harbor-error">
            {{ propertyError }}
            <button type="button" class="font-bold underline" @click="lookupCurrentProperty">Reintentar</button>
          </p>
          <ContractsField class="col-span-6" label="Dirección" for="ct-address" :error="err('address_override')">
            <template v-if="addressChanged" #label>
              <span class="ml-1 font-medium text-amber-700">· distinta de la del conjunto</span>
              <button v-if="complexAddress" type="button" class="ml-2 font-bold text-harbor-blue-dark underline" @click="draft.address = complexAddress ?? ''">Usar la del conjunto</button>
            </template>
            <Input id="ct-address" v-model="draft.address" autocomplete="off" :placeholder="complexAddress ?? 'Elige el conjunto'" :class="cls('address_override')" />
          </ContractsField>
          <ContractsField class="col-span-3" label="Parqueadero" for="ct-parking" :error="err('parking')" hint="Vacío se imprime N/A">
            <Input id="ct-parking" v-model="draft.parking" autocomplete="off" class="font-mono" :class="cls('parking')" />
          </ContractsField>
          <ContractsField class="col-span-3" label="Cuarto útil" for="ct-storage" :error="err('storage_room')" hint="Vacío se imprime N/A">
            <Input id="ct-storage" v-model="draft.storageRoom" autocomplete="off" class="font-mono" :class="cls('storage_room')" />
          </ContractsField>
        </div>
      </section>

      <ContractsLeasePersonFields
        :person="draft.tenant"
        title="Arrendatario"
        error-prefix="tenant"
        id-prefix="tenant"
        :errors="fieldErrors"
        :duplicate="duplicates.has(draft.tenant.localId)"
        :disabled="busy"
      />
      <ContractsLeasePersonFields
        v-for="(p, i) in draft.coDebtors"
        :key="p.localId"
        :person="p"
        :title="draft.coDebtors.length > 1 ? `Codeudor ${i + 1}` : 'Codeudor'"
        :error-prefix="`co_debtors.${i}`"
        :id-prefix="`codebtor-${p.localId}`"
        :errors="fieldErrors"
        :duplicate="duplicates.has(p.localId)"
        :removable="draft.coDebtors.length > MIN_CO_DEBTORS_NEW"
        :disabled="busy"
        @remove="removeCoDebtor(i)"
      />
      <div class="space-y-2">
        <p v-if="err('co_debtors')" class="text-xs text-harbor-error" role="alert">{{ err('co_debtors') }}</p>
        <Button v-if="draft.coDebtors.length < MAX_CO_DEBTORS" type="button" variant="outline" size="sm" @click="draft.coDebtors.push(emptyPersonDraft())">
          <Plus class="h-4 w-4" /> Agregar codeudor ({{ draft.coDebtors.length }}/{{ MAX_CO_DEBTORS }})
        </Button>
        <p v-else class="text-xs text-harbor-black/50">Máximo {{ MAX_CO_DEBTORS }} codeudores.</p>
      </div>
    </fieldset>

    <ContractsNotice v-if="error" tone="error" :title="error" :items="unplaced(k => shownKeys.has(k))" />

    <div class="flex items-center justify-end gap-3 pb-6">
      <p v-if="busy" class="text-sm text-harbor-black/50" role="status">Generando contrato y carta en Word y PDF. Puede tardar unos segundos…</p>
      <p v-else-if="startWarning" class="flex items-center gap-1 text-xs text-amber-700">
        <AlertTriangle class="h-3.5 w-3.5" /> Revisa la fecha de inicio.
      </p>
      <Button type="submit" :disabled="busy">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
        {{ busy ? 'Generando…' : 'Elaborar contrato' }}
      </Button>
    </div>

    <ContractsNameConflictDialog v-model:open="conflictOpen" :conflicts="conflicts" @use-stored="c => resolve(c, c.stored)" @corrected="resolve" />
  </form>
</template>
