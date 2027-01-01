<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Loader2, Pencil, Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  ContractApiError,
  PERSON_FIELD_KEYS,
  bogotaDate,
  buildOwnerPayload,
  cleanSpaces,
  ctoList,
  emptyOwnerDraft,
  emptyPersonDraft,
  formatCop,
  formatDateOnly,
  leaseEnd,
  ownerPropertyCheck,
  parseDigits,
  personName,
  repeatedDocuments,
  textOrDash,
  validateOwnerContract,
} from '~/lib/contracts'
import { scrollToFirstError } from '~/lib/scrollToError'
import { MAX_OWNERS, type LeasePersonDraft, type OverviewLease, type PropertyRecord, type SelectOption } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

/**
 * Contrato de propietario nuevo con su inmueble, propietarios, apoderado y
 * cuentas. Con lease completa ese contrato de arrendatario, del que salen el
 * numero y el inmueble. Todo o nada: si algo falla no se guarda nada. Crear
 * no genera el documento: se genera desde la ficha.
 */
const props = defineProps<{
  lease: OverviewLease | null
  property: PropertyRecord | null
  complexes: ResidentialComplex[]
  propertyTypes: SelectOption[]
  advisors: SelectOption[]
}>()

const { createOwner } = useContracts()
const { getProperty, lookupProperty } = useContractRecords()

const draft = reactive(emptyOwnerDraft())
if (props.lease) {
  draft.source = 'lease'
  // Propuestos del arrendatario, editables
  draft.startDate = props.lease.startDate
  draft.termMonths = String(props.lease.termMonths)
  draft.advisorUserId = props.lease.advisorUserId ? String(props.lease.advisorUserId) : ''
  draft.arrendasoftCode = props.lease.arrendasoftCode ?? ''
}

// --- Inmueble: se busca por conjunto y apartamento ---------------------------
// Un inmueble registrado se usa tal como esta (property_id); uno nuevo se
// registra al guardar. Con propietario vigente no se puede usar.
type PropertyState = 'idle' | 'loading' | 'new' | 'found' | 'error'
const propertyState = ref<PropertyState>('idle')
const propertyError = ref<string | null>(null)
const found = ref<PropertyRecord | null>(null)
const today = bogotaDate()
const propertyCheck = computed(() => (found.value ? ownerPropertyCheck(found.value, today) : null))
let propertyCtrl: AbortController | null = null
let propertySeq = 0
onBeforeUnmount(() => propertyCtrl?.abort())

/** Suelta el inmueble elegido: el proximo envio lleva los datos escritos. */
function forgetProperty() {
  propertyCtrl?.abort()
  propertySeq++
  found.value = null
  draft.propertyId = null
  draft.source = 'new'
  propertyError.value = null
}

/** Aplica la regla del inmueble: solo uno que se puede usar queda elegido. */
function applyFound(record: PropertyRecord) {
  found.value = record
  const kind = ownerPropertyCheck(record, today).kind
  const usable = kind === 'free' || kind === 'owner_ending' || kind === 'previous_owner'
  draft.propertyId = usable ? record.id : null
  draft.source = usable ? 'existing' : 'new'
  propertyState.value = 'found'
}

async function lookupCurrentProperty() {
  if (props.lease) return
  forgetProperty()
  const p = draft.property
  const complexId = Number(p.residentialComplexId)
  const apartment = cleanSpaces(p.apartment)
  // Sin conjunto el lookup no aplica: si ya existe, la API responde property_exists
  if (!p.hasComplex || !complexId || !apartment || apartment.length > 20) {
    propertyState.value = 'idle'
    return
  }
  const seq = propertySeq
  const ctrl = new AbortController()
  propertyCtrl = ctrl
  propertyState.value = 'loading'
  try {
    const hit = await lookupProperty(complexId, apartment, ctrl.signal)
    if (seq !== propertySeq) return
    if (!hit) {
      propertyState.value = 'new'
      return
    }
    // El lookup no trae los contratos ni el tipo de inmueble
    const record = await getProperty(hit.id)
    if (seq === propertySeq) applyFound(record)
  } catch (e) {
    if (seq !== propertySeq) return
    propertyState.value = 'error'
    propertyError.value = e instanceof ContractApiError ? e.message : 'No se pudo buscar el inmueble'
  }
}

// Cambiar conjunto, unidad o apartamento suelta el inmueble anterior de inmediato
const propertyKey = computed(() => JSON.stringify([
  draft.property.hasComplex,
  draft.property.residentialComplexId,
  cleanSpaces(draft.property.unitName).toUpperCase(),
  cleanSpaces(draft.property.apartment).toUpperCase(),
]))
watch(propertyKey, () => {
  forgetProperty()
  propertyState.value = 'idle'
})
watchDebounced(propertyKey, lookupCurrentProperty, { debounce: 400 })

/** Por que no se puede crear con el inmueble encontrado, o null. */
const propertyBlocked = computed(() => {
  const c = propertyCheck.value
  if (c?.kind === 'blocked') return `Este inmueble ya tiene contrato de propietario: CTO ${c.contract.cto}.`
  if (c?.kind === 'complete_lease') return `Este inmueble tiene el contrato de arrendatario ${c.contract.cto} vigente y sin propietario: complétalo en vez de crear otro.`
  return null
})
/** El propietario vigente termina en una fecha futura. */
const ownerEndsOn = computed(() => (propertyCheck.value?.kind === 'owner_ending' ? propertyCheck.value.contract.terminatedOn!.slice(0, 10) : null))

const propertyDialogOpen = ref(false)

// --- Vista previa ------------------------------------------------------------
const rentPreview = computed(() => {
  const n = parseDigits(draft.ownerRentAmount)
  return n === null ? null : formatCop(n)
})
const endDate = computed(() => leaseEnd(draft.startDate, Number(String(draft.termMonths).trim())))
const people = computed(() => [...draft.owners, ...(draft.attorney ? [draft.attorney] : [])])
const duplicates = computed(() => repeatedDocuments(people.value))
const payeeOwners = computed(() => draft.owners.map(o => ({ localId: o.localId, personId: o.storedId, name: personName(o) })))

// --- Apoderado ---------------------------------------------------------------
/** Lo escrito, por si se apaga y se vuelve a encender el interruptor. */
let attorneyDraft: LeasePersonDraft | null = null
const hasAttorney = computed({
  get: () => draft.attorney !== null,
  set: (on: boolean) => {
    if (on) draft.attorney = attorneyDraft ?? (attorneyDraft = emptyPersonDraft())
    else draft.attorney = null
    fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith('attorney')))
  },
})

// --- Envio -------------------------------------------------------------------
const formEl = ref<HTMLFormElement | null>(null)
const { busy, error, fieldErrors, failure, check, run, unplaced } = useContractAction()

const FIELDS = ['contract_suffix', 'owner_rent_amount', 'commission_pct', 'payment_day', 'withholding_pct', 'start_date', 'term_months', 'advisor_user_id', 'arrendasoft_code', 'notes', 'owners', 'payees']
const PROPERTY_FIELDS = ['residential_complex_id', 'unit_name', 'apartment', 'address', 'city', 'parking', 'storage_room', 'epm_contract_number', 'property_type_id'].map(f => `property.${f}`)
const PAYEE_FIELDS = ['bank_account_id', 'share_pct', 'account.bank', 'account.account_number']
const shownKeys = computed(() => new Set([
  ...FIELDS,
  ...(props.lease ? [] : ['contract_number', 'property_id', ...(found.value ? [] : PROPERTY_FIELDS)]),
  ...draft.owners.flatMap((_, i) => [`owners.${i}`, ...PERSON_FIELD_KEYS.map(k => `owners.${i}.${k}`)]),
  ...(draft.attorney ? ['attorney', ...PERSON_FIELD_KEYS.map(k => `attorney.${k}`)] : []),
  ...draft.payees.flatMap((_, i) => PAYEE_FIELDS.map(k => `payees.${i}.${k}`)),
]))

const { conflicts, open: conflictOpen, receive, resolve } = useNameConflicts(
  c => (c.role === 'attorney' ? draft.attorney ?? undefined : draft.owners[c.position - 1]),
  () => submit(),
)

function validate(): Record<string, string> {
  const errors = validateOwnerContract(draft)
  if (propertyBlocked.value) errors.property_id = propertyBlocked.value
  if (ownerEndsOn.value && draft.startDate && draft.startDate < ownerEndsOn.value) {
    errors.start_date = `El propietario actual termina el ${formatDateOnly(ownerEndsOn.value)}: el nuevo debe empezar ese día o después`
  }
  return errors
}

async function submit() {
  if (propertyState.value === 'loading') return
  if (!check(validate())) return scrollToFirstError(formEl.value)
  const created = await run(() => createOwner(buildOwnerPayload(draft, props.lease?.id ?? null)))
  if (created) return navigateTo(`/documentos/contratos/${created.id}`)
  if (receive(failure.value)) error.value = null
  else scrollToFirstError(formEl.value)
}

/** 409 property_exists (p. ej. un inmueble sin conjunto): se revisa con la misma regla antes de usarlo. */
const existing = useContractAction()
async function useExisting() {
  const id = Number(failure.value?.detail.property_id)
  const record = await existing.run(() => getProperty(id))
  if (!record) return
  // Sin soltarlo al escribir: el inmueble es el de los datos escritos
  applyFound(record)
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
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Número e inmueble</h2>
          <span v-if="propertyState === 'loading'" class="flex items-center gap-1 text-xs text-harbor-black/40"><Loader2 class="h-3 w-3 animate-spin" /> Buscando inmueble…</span>
          <span v-else-if="found" class="text-xs font-semibold text-emerald-700">Inmueble registrado</span>
          <span v-else-if="propertyState === 'new'" class="text-xs text-harbor-black/50">Inmueble nuevo: se registra al guardar</span>
        </div>
        <div class="mb-4 grid grid-cols-6 gap-3">
          <ContractsField class="col-span-2" label="Número de contrato" for="ow-number" required :error="err('contract_number')">
            <Input id="ow-number" v-model="draft.contractNumber" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="1030" :class="cls('contract_number')" />
          </ContractsField>
        </div>
        <ContractsPropertyFields :property="draft.property" :complexes="complexes" :property-types="propertyTypes" :errors="fieldErrors" error-prefix="property." :identity-only="!!found" />
        <p v-if="propertyError" class="mt-2 flex items-center gap-2 text-xs text-harbor-error">
          {{ propertyError }}
          <button type="button" class="font-bold underline" @click="lookupCurrentProperty">Reintentar</button>
        </p>

        <template v-if="found && propertyCheck">
          <div class="mt-3 rounded-lg bg-harbor-surface-gray/50 p-3">
            <div class="mb-2 flex items-center justify-between gap-2">
              <p class="text-xs font-semibold text-harbor-black/60">Datos registrados (no se cambian desde aquí)</p>
              <button v-if="!propertyBlocked" type="button" class="inline-flex items-center gap-1 text-xs font-bold text-harbor-blue-dark hover:underline" @click="propertyDialogOpen = true">
                <Pencil class="h-3 w-3" /> Corregir inmueble
              </button>
            </div>
            <dl class="grid grid-cols-6 gap-x-4 gap-y-2 text-sm">
              <div class="col-span-4"><dt class="text-xs text-harbor-black/50">Dirección</dt><dd>{{ [found.address, found.city].filter(Boolean).join(', ') || '—' }}</dd></div>
              <div class="col-span-2"><dt class="text-xs text-harbor-black/50">Tipo de inmueble</dt><dd>{{ textOrDash(found.propertyTypeName) }}</dd></div>
              <div class="col-span-2"><dt class="text-xs text-harbor-black/50">Parqueadero</dt><dd class="font-mono">{{ textOrDash(found.parking) }}</dd></div>
              <div class="col-span-2"><dt class="text-xs text-harbor-black/50">Cuarto útil</dt><dd class="font-mono">{{ textOrDash(found.storageRoom) }}</dd></div>
              <div class="col-span-2"><dt class="text-xs text-harbor-black/50">Contrato EPM</dt><dd class="font-mono">{{ textOrDash(found.epmContractNumber) }}</dd></div>
              <div v-if="found.contracts.length" class="col-span-6"><dt class="text-xs text-harbor-black/50">Contratos</dt><dd class="font-mono">{{ ctoList(found.contracts) }}</dd></div>
            </dl>
          </div>

          <ContractsNotice v-if="propertyCheck.kind === 'blocked'" class="mt-3" tone="error" :title="propertyBlocked">
            <NuxtLink :to="`/documentos/contratos/${propertyCheck.contract.id}`" class="font-bold underline">Ver la ficha del CTO {{ propertyCheck.contract.cto }}</NuxtLink>
          </ContractsNotice>
          <ContractsNotice v-else-if="propertyCheck.kind === 'complete_lease'" class="mt-3" tone="warning" :title="propertyBlocked">
            <NuxtLink :to="{ path: '/documentos/elaborar-contrato', query: { lado: 'propietario', completa: propertyCheck.contract.id } }" class="font-bold underline">
              Completar el contrato {{ propertyCheck.contract.cto }}
            </NuxtLink>
          </ContractsNotice>
          <ContractsNotice
            v-else-if="propertyCheck.kind === 'owner_ending'"
            class="mt-3"
            tone="warning"
            :title="`Su contrato de propietario ${propertyCheck.contract.cto} termina el ${formatDateOnly(ownerEndsOn)}: el nuevo debe empezar ese día o después.`"
          />
          <ContractsNotice
            v-else-if="propertyCheck.kind === 'previous_owner'"
            class="mt-3"
            tone="warning"
            :title="`El arrendatario ${propertyCheck.contract.cto} sigue conectado al contrato de propietario anterior. Se cambia desde su ficha.`"
          >
            <NuxtLink :to="`/documentos/contratos/${propertyCheck.contract.id}`" class="font-bold underline">Ver la ficha del CTO {{ propertyCheck.contract.cto }}</NuxtLink>
          </ContractsNotice>
          <ContractsNotice v-if="!propertyBlocked && !found.propertyTypeId" class="mt-3" tone="warning" title="Este inmueble no tiene tipo: se imprime como apartamento y se trata como vivienda al renovar." />
        </template>
        <p v-else-if="err('property_id')" class="mt-2 text-xs text-harbor-error" role="alert">{{ err('property_id') }}</p>
        <ContractsPropertyDialog v-model:open="propertyDialogOpen" :property="found" @saved="applyFound" />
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

          <ContractsField class="col-span-2" label="Fecha de inicio" for="ow-start" required :error="err('start_date')" :hint="ownerEndsOn ? `Desde el ${formatDateOnly(ownerEndsOn)}` : null">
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
        owner
        @remove="removeOwner(i)"
      />
      <div>
        <p v-if="err('owners')" class="mb-2 text-xs text-harbor-error" role="alert">{{ err('owners') }}</p>
        <Button v-if="draft.owners.length < MAX_OWNERS" type="button" variant="outline" size="sm" @click="draft.owners.push(emptyPersonDraft())">
          <Plus class="h-4 w-4" /> Agregar propietario
        </Button>
      </div>

      <label class="flex w-fit items-center gap-2 text-sm text-harbor-black">
        <input v-model="hasAttorney" type="checkbox" class="h-4 w-4 accent-harbor-blue-dark">
        El propietario actúa por medio de apoderado
      </label>
      <ContractsLeasePersonFields
        v-if="draft.attorney"
        :person="draft.attorney"
        title="Apoderado"
        error-prefix="attorney"
        id-prefix="owner-attorney"
        :errors="fieldErrors"
        :duplicate="duplicates.has(draft.attorney.localId)"
        :disabled="busy"
        owner
      />

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Cuentas de giro</h2>
        <ContractsPayeesEditor :payees="draft.payees" :owners="payeeOwners" :errors="fieldErrors" />
      </section>
    </fieldset>

    <ContractsNotice v-if="error" tone="error" :title="error" :items="unplaced(k => shownKeys.has(k))">
      <NuxtLink v-if="failure?.code === 'property_has_owner_contract' && failure.detail.owner_contract_id" :to="`/documentos/contratos/${failure.detail.owner_contract_id}`" class="mt-1 block font-bold underline">
        Ver la ficha del CTO {{ failure.detail.cto }}
      </NuxtLink>
      <button v-if="failure?.code === 'property_exists'" type="button" class="mt-1 font-bold underline" :disabled="existing.busy.value" @click="useExisting">
        Usar el inmueble registrado
      </button>
      <p v-if="existing.error.value">{{ existing.error.value }}</p>
    </ContractsNotice>

    <div class="flex items-center justify-end gap-3 pb-6">
      <p class="text-xs text-harbor-black/50">Al crearlo se abre la ficha, donde se genera el documento.</p>
      <Button type="submit" :disabled="busy || propertyState === 'loading' || !!propertyBlocked">
        <Loader2 v-if="busy || propertyState === 'loading'" class="h-4 w-4 animate-spin" />
        {{ busy ? 'Guardando…' : 'Crear contrato' }}
      </Button>
    </div>

    <ContractsNameConflictDialog v-model:open="conflictOpen" :conflicts="conflicts" @use-stored="c => resolve(c, c.stored)" @corrected="resolve" />
  </form>
</template>
