<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useNow } from '@vueuse/core'
import { AlertTriangle, CheckCircle2, Download, FileText, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  ContractApiError,
  DOCUMENT_KIND_LABELS,
  buildLeasePayload,
  describeFieldKey,
  emptyLeaseDraft,
  parseDigits,
} from '~/lib/contracts'
import { formatCop } from '~/lib/maintenanceView'
import { CONTRACT_CUTOFF_DAYS, type LeaseResult } from '~/types/contract'
import type { ResidentialComplex } from '~/types/route'

// Etapa 1: formulario minimo para probar la generacion real (Word + PDF).
// Los datos de terceros viven solo aqui: sin store ni almacenamiento del navegador.

definePageMeta({ layout: 'default' })

const { fetchComplexes, createLease } = useContracts()

// --- Conjuntos ---------------------------------------------------------------
const complexes = ref<ResidentialComplex[]>([])
const complexesLoading = ref(false)
const complexesError = ref<string | null>(null)

async function loadComplexes() {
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

onMounted(loadComplexes)

// --- Formulario --------------------------------------------------------------
const draft = reactive(emptyLeaseDraft())
const submitting = ref(false)
const formError = ref<string | null>(null)
const fieldErrors = ref<Record<string, string>>({})
const result = ref<LeaseResult | null>(null)

/** Llaves que el formulario muestra junto a su campo; el resto va al aviso general. */
const CONTRACT_KEYS = [
  'contract_number', 'contract_suffix', 'residential_complex_id', 'apartment', 'parking',
  'storage_room', 'rent_amount', 'insurer', 'insurance_study_number', 'start_date',
  'term_months', 'cutoff_day',
]
const PERSON_KEYS = [
  'first_names', 'last_names', 'id_type', 'id_number', 'phone', 'email',
  'emergency_contact_name', 'emergency_contact_phone',
]
const shownKeys = new Set([
  ...CONTRACT_KEYS,
  ...PERSON_KEYS.map(k => `tenant.${k}`),
  ...PERSON_KEYS.map(k => `co_debtors.0.${k}`),
])

const unplacedErrors = computed(() =>
  Object.entries(fieldErrors.value)
    .filter(([key]) => !shownKeys.has(key))
    .map(([key, msg]) => (key === '_' ? msg : `${describeFieldKey(key)}: ${msg}`))
)

function err(key: string): string | undefined {
  return fieldErrors.value[key]
}
function errClass(key: string): string {
  return fieldErrors.value[key] ? 'border-harbor-error' : ''
}

const rentPreview = computed(() => {
  const n = parseDigits(draft.rentAmount)
  return n === null ? null : formatCop(n)
})

async function submit() {
  if (submitting.value) return
  submitting.value = true
  formError.value = null
  fieldErrors.value = {}
  try {
    result.value = await createLease(buildLeasePayload(draft))
  } catch (e) {
    if (e instanceof ContractApiError) {
      formError.value = e.message
      fieldErrors.value = e.fieldErrors
    } else {
      formError.value = 'No se pudo elaborar el contrato.'
    }
  } finally {
    submitting.value = false
  }
}

/** Limpia todo, incluidas las URL firmadas: no se conservan. */
function startOver() {
  Object.assign(draft, emptyLeaseDraft())
  result.value = null
  formError.value = null
  fieldErrors.value = {}
}

// --- Descargas ---------------------------------------------------------------
const now = useNow({ interval: 15_000 })

function isExpired(iso: string | null): boolean {
  if (!iso) return false
  const t = new Date(iso).getTime()
  return !Number.isNaN(t) && now.value.getTime() >= t
}

const linksExpired = computed(() =>
  !!result.value && result.value.documents.some(d => isExpired(d.urlExpiresAt))
)

const expiresLabel = computed(() => {
  const iso = result.value?.documents.find(d => d.urlExpiresAt)?.urlExpiresAt
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
})
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
      <h1 class="text-2xl font-bold text-harbor-black">Elaborar contrato</h1>
      <p class="mt-0.5 text-sm text-harbor-black/50">
        Contrato de arrendamiento de vivienda y carta de presentación del arrendatario, en Word y PDF.
      </p>
    </div>

    <!-- Resultado -->
    <section v-if="result" class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-6">
      <div class="flex items-start gap-3">
        <CheckCircle2 class="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
        <div>
          <p class="text-base font-bold text-harbor-black">Contrato elaborado</p>
          <p class="text-sm text-harbor-black/60">
            <template v-if="!linksExpired && expiresLabel">
              Los enlaces de descarga vencen a las {{ expiresLabel }}. No los compartas: cualquiera con el enlace descarga el archivo.
            </template>
            <template v-else-if="linksExpired">
              Los enlaces de descarga vencieron. Podrás volver a descargar los archivos desde el listado de contratos.
            </template>
          </p>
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

      <ul class="mt-5 space-y-2">
        <li
          v-for="doc in result.documents"
          :key="`${doc.kind}-${doc.format}`"
          class="flex items-center gap-3 rounded-xl border border-harbor-gray px-4 py-3"
        >
          <FileText class="h-5 w-5 shrink-0" :class="doc.format === 'pdf' ? 'text-red-600' : 'text-harbor-blue-dark'" />
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
              {{ DOCUMENT_KIND_LABELS[doc.kind] }} · {{ doc.format.toUpperCase() }}
            </p>
            <a
              v-if="!isExpired(doc.urlExpiresAt)"
              :href="doc.url"
              target="_blank"
              rel="noopener noreferrer"
              referrerpolicy="no-referrer"
              class="block truncate font-mono text-sm font-semibold text-harbor-blue-dark hover:underline"
            >{{ doc.filename }}</a>
            <span v-else class="block truncate font-mono text-sm text-harbor-black/40 line-through">{{ doc.filename }}</span>
          </div>
          <a
            v-if="!isExpired(doc.urlExpiresAt)"
            :href="doc.url"
            target="_blank"
            rel="noopener noreferrer"
            referrerpolicy="no-referrer"
            class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-harbor-black/60 hover:bg-harbor-surface-gray"
            :aria-label="`Descargar ${doc.filename}`"
          >
            <Download class="h-4 w-4" />
          </a>
        </li>
      </ul>

      <div class="mt-6 flex justify-end">
        <Button variant="outline" @click="startOver">Elaborar otro contrato</Button>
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

            <div class="col-span-3 space-y-1.5">
              <Label for="ct-insurer" class="text-xs font-semibold text-harbor-black/70">Aseguradora *</Label>
              <Input id="ct-insurer" v-model="draft.insurer" autocomplete="off" placeholder="AFFI, SURA…" :class="errClass('insurer')" />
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
          <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h2>
          <div class="grid grid-cols-6 gap-3">
            <div class="col-span-4 space-y-1.5">
              <Label class="text-xs font-semibold text-harbor-black/70">Conjunto *</Label>
              <Select v-model="draft.residentialComplexId" :disabled="complexesLoading || !complexes.length">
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
              <Input id="ct-apt" v-model="draft.apartment" autocomplete="off" maxlength="20" class="font-mono" placeholder="2308" :class="errClass('apartment')" />
              <p v-if="err('apartment')" class="text-xs text-harbor-error">{{ err('apartment') }}</p>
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
        <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
          <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Arrendatario</h2>
          <ContractsLeasePersonFields :person="draft.tenant" error-prefix="tenant" id-prefix="tenant" :errors="fieldErrors" />
        </section>

        <!-- Codeudor -->
        <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
          <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Codeudor</h2>
          <ContractsLeasePersonFields :person="draft.coDebtor" error-prefix="co_debtors.0" id-prefix="codebtor" :errors="fieldErrors" />
        </section>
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
        <Button type="submit" :disabled="submitting">
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          {{ submitting ? 'Generando…' : 'Elaborar contrato' }}
        </Button>
      </div>
    </form>
  </div>
</template>
