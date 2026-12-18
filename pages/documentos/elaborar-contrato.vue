<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Plus } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  CONTRACT_FIELD_KEYS,
  ContractApiError,
  PERSON_FIELD_KEYS,
  applyStoredPerson,
  buildLeasePayload,
  describeFieldKey,
  draftFromDetail,
  duplicatedPersons,
  emptyLeaseDraft,
  emptyPersonDraft,
  formatCop,
  formatDateOnly,
  leaseEnd,
  parseDigits,
  startDateWarning,
  validateLease,
} from '~/lib/contracts'
import {
  CONTRACT_CUTOFF_DAYS,
  MAX_CO_DEBTORS,
  type ContractPerson,
  type LeaseDocumentsResult,
  type LeasePersonDraft,
  type NameConflict,
} from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

// Elaborar (POST) o corregir (PUT, con ?id=) un contrato de arrendatario.
// Habeas Data: los datos de terceros viven solo aqui, sin store ni
// almacenamiento del navegador, y se descartan al salir de la pagina.

definePageMeta({ layout: 'default' })

const route = useRoute()
const { fetchComplexes, lookupProperty, getContract, getDocuments, saveLease } = useContracts()

// --- Conjuntos ---------------------------------------------------------------
const complexes = ref<ResidentialComplex[]>([])
const complexesLoading = ref(false)
const complexesError = ref<string | null>(null)

async function loadComplexes() {
  if (complexes.value.length) return
  complexesLoading.value = true
  complexesError.value = null
  try {
    complexes.value = await fetchComplexes()
  } catch (err) {
    complexesError.value = err instanceof Error ? err.message : 'No se pudieron cargar los conjuntos'
  } finally {
    complexesLoading.value = false
  }
}

// --- Estado del formulario ---------------------------------------------------
const draft = reactive(emptyLeaseDraft())
const submitting = ref(false)
const formError = ref<string | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const result = ref<LeaseDocumentsResult | null>(null)

/** Contrato que se corrige (?id=). null: contrato nuevo. */
const editId = ref<number | null>(null)
const editCto = ref<string | null>(null)
const detailLoading = ref(false)
const detailError = ref<string | null>(null)

const selectedComplex = computed(() =>
  complexes.value.find(c => String(c.id) === draft.residentialComplexId) ?? null
)
const complexAddress = computed(() => selectedComplex.value?.address ?? null)

// --- Inmueble: precarga por conjunto y apartamento ---------------------------
type PropertyState = 'idle' | 'loading' | 'found' | 'new' | 'error'
const propertyState = ref<PropertyState>('idle')
const propertyError = ref<string | null>(null)
/**
 * Ultimo valor puesto automaticamente en cada campo. Se reemplaza solo si el
 * admin no lo cambio, para no pisar lo que escribio.
 */
const autoFilled = { address: '', parking: '', storageRoom: '' }
let propertyCtrl: AbortController | null = null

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
      autoSet('address', found.addressOverride ?? complexAddress.value ?? '')
      propertyState.value = 'found'
    } else {
      autoSet('address', complexAddress.value ?? '')
      propertyState.value = 'new'
    }
  } catch (e) {
    if (ctrl.signal.aborted) return
    propertyState.value = 'error'
    propertyError.value = e instanceof ContractApiError ? e.message : 'No se pudo buscar el inmueble'
  }
}

/** Con el evento y no con un watch: al cargar un contrato para corregir no debe dispararse. */
function onComplexChange(value: unknown) {
  draft.residentialComplexId = String(value ?? '')
  autoSet('address', complexAddress.value ?? '')
  if (draft.apartment.trim()) lookupCurrentProperty()
}

const addressChanged = computed(() => {
  const a = draft.address.replace(/\s+/g, ' ').trim()
  return !!a && a !== (complexAddress.value ?? '').replace(/\s+/g, ' ').trim()
})

function resetAddress() {
  draft.address = complexAddress.value ?? ''
}

// --- Codeudores --------------------------------------------------------------
function addCoDebtor() {
  if (draft.coDebtors.length < MAX_CO_DEBTORS) draft.coDebtors.push(emptyPersonDraft())
}

function removeCoDebtor(index: number) {
  if (draft.coDebtors.length <= 1) return
  draft.coDebtors.splice(index, 1)
  // Los indices de los errores ya no corresponden
  fieldErrors.value = Object.fromEntries(Object.entries(fieldErrors.value).filter(([k]) => !k.startsWith('co_debtors')))
}

const duplicates = computed(() => duplicatedPersons(draft))

// --- Vista previa y avisos ---------------------------------------------------
const rentPreview = computed(() => {
  const n = parseDigits(draft.rentAmount)
  return n === null ? null : formatCop(n)
})

const endDate = computed(() => {
  const months = Number(String(draft.termMonths).trim())
  return draft.startDate ? leaseEnd(draft.startDate, months) : null
})

const startWarning = computed(() => (draft.startDate ? startDateWarning(draft.startDate) : null))

// --- Errores -----------------------------------------------------------------
const shownKeys = computed(() => new Set([
  ...CONTRACT_FIELD_KEYS,
  'tenant',
  ...PERSON_FIELD_KEYS.map(k => `tenant.${k}`),
  ...draft.coDebtors.flatMap((_, i) => [`co_debtors.${i}`, ...PERSON_FIELD_KEYS.map(k => `co_debtors.${i}.${k}`)]),
]))

const unplacedErrors = computed(() =>
  Object.entries(fieldErrors.value)
    .filter(([key]) => !shownKeys.value.has(key))
    .map(([key, msg]) => (key === '_' ? msg : `${describeFieldKey(key)}: ${msg}`))
)

function err(key: string): string | undefined {
  return fieldErrors.value[key]
}
function errClass(key: string): string {
  return fieldErrors.value[key] ? 'border-harbor-error' : ''
}

async function scrollToFirstError() {
  await nextTick()
  const el = document.querySelector('form .border-harbor-error, form [role="alert"]')
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

// --- Envio -------------------------------------------------------------------
async function submit() {
  if (submitting.value) return
  formError.value = null
  const errors = validateLease(draft)
  fieldErrors.value = errors
  if (Object.keys(errors).length) {
    formError.value = 'Revisa los campos marcados.'
    scrollToFirstError()
    return
  }

  submitting.value = true
  try {
    result.value = await saveLease(buildLeasePayload(draft, complexAddress.value), editId.value)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e) {
    if (e instanceof ContractApiError && e.conflicts.length) {
      conflicts.value = e.conflicts
      conflictOpen.value = true
    } else if (e instanceof ContractApiError) {
      formError.value = e.message
      fieldErrors.value = e.fieldErrors
      scrollToFirstError()
    } else {
      formError.value = 'No se pudo elaborar el contrato.'
    }
  } finally {
    submitting.value = false
  }
}

// --- Conflicto de nombre (409) -----------------------------------------------
const conflicts = ref<NameConflict[]>([])
const conflictOpen = ref(false)

function personFor(c: NameConflict): LeasePersonDraft | undefined {
  return c.role === 'tenant' ? draft.tenant : draft.coDebtors[c.position - 1]
}

/** Toma la identidad guardada y conserva el contacto escrito en el formulario. */
function applyIdentity(target: LeasePersonDraft, stored: ContractPerson) {
  const { phone, email, emergencyContactName, emergencyContactPhone } = target
  applyStoredPerson(target, stored)
  Object.assign(target, { phone, email, emergencyContactName, emergencyContactPhone })
}

function resolveConflict(c: NameConflict, person: ContractPerson) {
  const target = personFor(c)
  if (target) applyIdentity(target, person)
  conflicts.value = conflicts.value.filter(x => x !== c)
  if (!conflicts.value.length) {
    conflictOpen.value = false
    submit()
  }
}

// --- Resultado ---------------------------------------------------------------
const refreshingLinks = ref(false)

/** Las URL vencen a los 15 minutos: se piden de nuevo, sin regenerar. */
async function refreshLinks() {
  if (!result.value || refreshingLinks.value) return
  refreshingLinks.value = true
  try {
    const fresh = await getDocuments(result.value.contractId)
    result.value = { ...fresh, warnings: result.value.warnings }
  } catch (e) {
    formError.value = e instanceof ContractApiError ? e.message : 'No se pudieron obtener los documentos'
  } finally {
    refreshingLinks.value = false
  }
}

// --- Carga inicial (nuevo o corregir) ----------------------------------------
function resetForm() {
  propertyCtrl?.abort()
  Object.assign(draft, emptyLeaseDraft())
  Object.assign(autoFilled, { address: '', parking: '', storageRoom: '' })
  propertyState.value = 'idle'
  propertyError.value = null
  result.value = null
  formError.value = null
  fieldErrors.value = {}
  conflicts.value = []
  editCto.value = null
  detailError.value = null
}

async function init() {
  resetForm()
  const raw = Number(route.query.id)
  editId.value = Number.isInteger(raw) && raw > 0 ? raw : null

  if (!editId.value) {
    await loadComplexes()
    return
  }

  detailLoading.value = true
  try {
    const [detail] = await Promise.all([getContract(editId.value), loadComplexes()])
    const address = complexes.value.find(c => c.id === detail.residentialComplexId)?.address ?? null
    Object.assign(draft, draftFromDetail(detail, address))
    Object.assign(autoFilled, { address: draft.address, parking: draft.parking, storageRoom: draft.storageRoom })
    propertyState.value = 'found'
    editCto.value = detail.cto
  } catch (e) {
    detailError.value = e instanceof ContractApiError ? e.message : 'No se pudo cargar el contrato'
  } finally {
    detailLoading.value = false
  }
}

watch(() => route.query.id, init, { immediate: true })
onBeforeUnmount(() => propertyCtrl?.abort())
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
        <h1 class="text-2xl font-bold text-harbor-black">
          {{ editId ? `Corregir contrato ${editCto ?? ''}` : 'Elaborar contrato' }}
        </h1>
        <p class="mt-0.5 text-sm text-harbor-black/50">
          <template v-if="editId">Al guardar se generan documentos nuevos con la fecha de hoy. Los codeudores quedan exactamente como se envían.</template>
          <template v-else>Contrato de arrendamiento de vivienda y carta de presentación del arrendatario, en Word y PDF.</template>
        </p>
      </div>
      <NuxtLink to="/documentos/contratos" class="inline-flex items-center gap-1 text-sm font-semibold text-harbor-blue-dark hover:underline">
        <ArrowLeft class="h-4 w-4" /> Contratos elaborados
      </NuxtLink>
    </div>

    <div v-if="detailLoading" class="flex items-center gap-3 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-6 text-sm text-harbor-black/60" role="status">
      <Loader2 class="h-5 w-5 animate-spin" /> Cargando el contrato…
    </div>

    <div v-else-if="detailError" class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
      {{ detailError }}
      <button type="button" class="ml-2 font-bold underline" @click="init">Reintentar</button>
    </div>

    <!-- Resultado -->
    <section v-else-if="result" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-6">
      <div class="flex items-start gap-3">
        <CheckCircle2 class="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
        <div>
          <p class="text-base font-bold text-harbor-black">{{ editId ? 'Contrato corregido' : 'Contrato elaborado' }}</p>
          <p class="text-sm text-harbor-black/60">Descarga el contrato y la carta de presentación.</p>
        </div>
      </div>

      <div
        v-if="result.warnings.length"
        class="mt-4 flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800"
        role="status"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
        <ul class="space-y-0.5">
          <li v-for="(w, i) in result.warnings" :key="i">{{ w }}</li>
        </ul>
      </div>

      <div class="mt-5">
        <div v-if="refreshingLinks" class="mb-2 flex items-center gap-2 text-xs text-harbor-black/50" role="status">
          <Loader2 class="h-3.5 w-3.5 animate-spin" /> Pidiendo enlaces nuevos…
        </div>
        <ContractsDocumentLinks :documents="result.documents" @expired="refreshLinks" />
      </div>

      <div class="mt-6 flex justify-end gap-2">
        <Button variant="outline" as-child>
          <NuxtLink to="/documentos/contratos">Ver contratos</NuxtLink>
        </Button>
        <Button v-if="editId" as-child>
          <NuxtLink to="/documentos/elaborar-contrato">Elaborar otro contrato</NuxtLink>
        </Button>
        <Button v-else @click="init">Elaborar otro contrato</Button>
      </div>
    </section>

    <!-- Formulario -->
    <form v-else novalidate class="flex flex-col gap-4" @submit.prevent="submit">
      <fieldset :disabled="submitting" class="flex flex-col gap-4">
        <!-- Contrato -->
        <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
          <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Contrato</h2>
          <div class="grid grid-cols-6 gap-3">
            <div class="col-span-2 space-y-1.5">
              <Label for="ct-number" class="text-xs font-semibold text-harbor-black/70">Número de contrato *</Label>
              <Input id="ct-number" v-model="draft.contractNumber" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="450" :class="errClass('contract_number')" />
              <p v-if="err('contract_number')" class="text-xs text-harbor-error">{{ err('contract_number') }}</p>
            </div>
            <div class="col-span-1 space-y-1.5">
              <Label for="ct-suffix" class="text-xs font-semibold text-harbor-black/70">Sufijo</Label>
              <Input id="ct-suffix" v-model="draft.contractSuffix" autocomplete="off" class="font-mono uppercase" placeholder="A" maxlength="3" :class="errClass('contract_suffix')" />
              <p v-if="err('contract_suffix')" class="text-xs text-harbor-error">{{ err('contract_suffix') }}</p>
            </div>
            <div class="col-span-3 space-y-1.5">
              <Label for="ct-rent" class="text-xs font-semibold text-harbor-black/70">
                Canon mensual *
                <span v-if="rentPreview" class="font-medium text-harbor-black/40">· {{ rentPreview }}</span>
              </Label>
              <Input id="ct-rent" v-model="draft.rentAmount" inputmode="numeric" autocomplete="off" class="font-mono" placeholder="2300000" :class="errClass('rent_amount')" />
              <p v-if="err('rent_amount')" class="text-xs text-harbor-error">{{ err('rent_amount') }}</p>
            </div>

            <div class="col-span-2 space-y-1.5">
              <Label for="ct-start" class="text-xs font-semibold text-harbor-black/70">Fecha de inicio *</Label>
              <Input id="ct-start" v-model="draft.startDate" type="date" :class="errClass('start_date')" />
              <p v-if="err('start_date')" class="text-xs text-harbor-error">{{ err('start_date') }}</p>
            </div>
            <div class="col-span-2 space-y-1.5">
              <Label for="ct-term" class="text-xs font-semibold text-harbor-black/70">Plazo (meses) *</Label>
              <Input id="ct-term" v-model="draft.termMonths" type="number" min="1" max="60" step="1" :class="errClass('term_months')" />
              <p v-if="err('term_months')" class="text-xs text-harbor-error">{{ err('term_months') }}</p>
            </div>
            <div class="col-span-2 space-y-1.5">
              <Label class="text-xs font-semibold text-harbor-black/70">Día de corte *</Label>
              <Select v-model="draft.cutoffDay">
                <SelectTrigger :class="errClass('cutoff_day')" aria-label="Día de corte">
                  <SelectValue placeholder="Elegir" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="d in CONTRACT_CUTOFF_DAYS" :key="d" :value="String(d)">{{ d }}</SelectItem>
                </SelectContent>
              </Select>
              <p v-if="err('cutoff_day')" class="text-xs text-harbor-error">{{ err('cutoff_day') }}</p>
            </div>

            <p v-if="endDate" class="col-span-6 -mt-1 text-xs text-harbor-black/60">
              Vigencia: del <span class="font-semibold text-harbor-black">{{ formatDateOnly(draft.startDate) }}</span>
              al <span class="font-semibold text-harbor-black">{{ formatDateOnly(endDate) }}</span>.
            </p>
            <p v-if="startWarning" class="col-span-6 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <AlertTriangle class="h-3.5 w-3.5 shrink-0" /> {{ startWarning }}
            </p>

            <div class="col-span-3 space-y-1.5">
              <Label for="ct-insurer" class="text-xs font-semibold text-harbor-black/70">Aseguradora *</Label>
              <Input id="ct-insurer" v-model="draft.insurer" autocomplete="off" placeholder="AFFI, SURA…" class="uppercase" :class="errClass('insurer')" />
              <p v-if="err('insurer')" class="text-xs text-harbor-error">{{ err('insurer') }}</p>
            </div>
            <div class="col-span-3 space-y-1.5">
              <Label for="ct-study" class="text-xs font-semibold text-harbor-black/70">Número de estudio (opcional)</Label>
              <Input id="ct-study" v-model="draft.insuranceStudyNumber" autocomplete="off" class="font-mono" :class="errClass('insurance_study_number')" />
              <p v-if="err('insurance_study_number')" class="text-xs text-harbor-error">{{ err('insurance_study_number') }}</p>
            </div>
          </div>
        </section>

        <!-- Inmueble -->
        <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h2>
            <span v-if="propertyState === 'loading'" class="flex items-center gap-1 text-xs text-harbor-black/40"><Loader2 class="h-3 w-3 animate-spin" /> Buscando inmueble…</span>
            <span v-else-if="propertyState === 'found'" class="text-xs font-semibold text-emerald-700">Inmueble registrado: datos precargados</span>
            <span v-else-if="propertyState === 'new'" class="text-xs text-harbor-black/50">Inmueble nuevo: se registra al elaborar</span>
          </div>
          <div class="grid grid-cols-6 gap-3">
            <div class="col-span-4 space-y-1.5">
              <Label class="text-xs font-semibold text-harbor-black/70">Conjunto *</Label>
              <Select
                :model-value="draft.residentialComplexId"
                :disabled="complexesLoading || !complexes.length || submitting"
                @update:model-value="onComplexChange"
              >
                <SelectTrigger :class="errClass('residential_complex_id')" aria-label="Conjunto">
                  <SelectValue :placeholder="complexesLoading ? 'Cargando conjuntos…' : 'Elegir conjunto'" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="c in complexes" :key="c.id" :value="String(c.id)">{{ c.name }}</SelectItem>
                </SelectContent>
              </Select>
              <p v-if="err('residential_complex_id')" class="text-xs text-harbor-error">{{ err('residential_complex_id') }}</p>
              <p v-if="complexesError" class="flex items-center gap-2 text-xs text-harbor-error">
                {{ complexesError }}
                <button type="button" class="font-bold underline" @click="loadComplexes">Reintentar</button>
              </p>
            </div>
            <div class="col-span-2 space-y-1.5">
              <Label for="ct-apt" class="text-xs font-semibold text-harbor-black/70">Apartamento *</Label>
              <Input id="ct-apt" v-model="draft.apartment" autocomplete="off" maxlength="20" class="font-mono uppercase" placeholder="2308" :class="errClass('apartment')" @change="lookupCurrentProperty" />
              <p v-if="err('apartment')" class="text-xs text-harbor-error">{{ err('apartment') }}</p>
            </div>
            <p v-if="propertyError" class="col-span-6 flex items-center gap-2 text-xs text-harbor-error">
              {{ propertyError }}
              <button type="button" class="font-bold underline" @click="lookupCurrentProperty">Reintentar</button>
            </p>

            <div class="col-span-6 space-y-1.5">
              <Label for="ct-address" class="flex items-center gap-2 text-xs font-semibold text-harbor-black/70">
                Dirección
                <span v-if="addressChanged" class="font-medium text-amber-700">· distinta de la del conjunto</span>
                <button v-if="addressChanged && complexAddress" type="button" class="font-bold text-harbor-blue-dark underline" @click="resetAddress">Usar la del conjunto</button>
              </Label>
              <Input id="ct-address" v-model="draft.address" autocomplete="off" :placeholder="complexAddress ?? 'Elige el conjunto'" :class="errClass('address_override')" />
              <p v-if="err('address_override')" class="text-xs text-harbor-error">{{ err('address_override') }}</p>
            </div>

            <div class="col-span-3 space-y-1.5">
              <Label for="ct-parking" class="text-xs font-semibold text-harbor-black/70">Parqueadero <span class="font-medium text-harbor-black/40">· vacío se imprime N/A</span></Label>
              <Input id="ct-parking" v-model="draft.parking" autocomplete="off" class="font-mono" :class="errClass('parking')" />
              <p v-if="err('parking')" class="text-xs text-harbor-error">{{ err('parking') }}</p>
            </div>
            <div class="col-span-3 space-y-1.5">
              <Label for="ct-storage" class="text-xs font-semibold text-harbor-black/70">Cuarto útil <span class="font-medium text-harbor-black/40">· vacío se imprime N/A</span></Label>
              <Input id="ct-storage" v-model="draft.storageRoom" autocomplete="off" class="font-mono" :class="errClass('storage_room')" />
              <p v-if="err('storage_room')" class="text-xs text-harbor-error">{{ err('storage_room') }}</p>
            </div>
          </div>
        </section>

        <!-- Arrendatario -->
        <ContractsLeasePersonFields
          :key="draft.tenant.localId"
          :person="draft.tenant"
          title="Arrendatario"
          error-prefix="tenant"
          id-prefix="tenant"
          :errors="fieldErrors"
          :duplicate="duplicates.has(draft.tenant.localId)"
          :disabled="submitting"
        />

        <!-- Codeudores -->
        <ContractsLeasePersonFields
          v-for="(p, i) in draft.coDebtors"
          :key="p.localId"
          :person="p"
          :title="draft.coDebtors.length > 1 ? `Codeudor ${i + 1}` : 'Codeudor'"
          :error-prefix="`co_debtors.${i}`"
          :id-prefix="`codebtor-${p.localId}`"
          :errors="fieldErrors"
          :duplicate="duplicates.has(p.localId)"
          :removable="draft.coDebtors.length > 1"
          :disabled="submitting"
          @remove="removeCoDebtor(i)"
        />

        <div>
          <Button
            v-if="draft.coDebtors.length < MAX_CO_DEBTORS"
            type="button"
            variant="outline"
            size="sm"
            @click="addCoDebtor"
          >
            <Plus class="h-4 w-4" /> Agregar codeudor ({{ draft.coDebtors.length }}/{{ MAX_CO_DEBTORS }})
          </Button>
          <p v-else class="text-xs text-harbor-black/50">Máximo {{ MAX_CO_DEBTORS }} codeudores.</p>
        </div>
      </fieldset>

      <div
        v-if="formError"
        class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error"
        role="alert"
      >
        <p class="font-semibold">{{ formError }}</p>
        <ul v-if="unplacedErrors.length" class="mt-1 list-disc space-y-0.5 pl-5">
          <li v-for="(m, i) in unplacedErrors" :key="i">{{ m }}</li>
        </ul>
      </div>

      <div class="flex items-center justify-end gap-3 pb-6">
        <p v-if="submitting" class="text-sm text-harbor-black/50" role="status">
          Generando contrato y carta en Word y PDF. Puede tardar unos segundos…
        </p>
        <p v-else-if="startWarning" class="flex items-center gap-1 text-xs text-amber-700">
          <AlertTriangle class="h-3.5 w-3.5" /> Revisa la fecha de inicio.
        </p>
        <Button type="submit" :disabled="submitting || complexesLoading">
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          {{ submitting ? 'Generando…' : editId ? 'Guardar y regenerar' : 'Elaborar contrato' }}
        </Button>
      </div>
    </form>

    <ContractsNameConflictDialog
      v-model:open="conflictOpen"
      :conflicts="conflicts"
      @use-stored="c => resolveConflict(c, c.stored)"
      @corrected="resolveConflict"
    />
  </div>
</template>
