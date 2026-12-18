<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { ArrowLeft, CheckCircle2, ClipboardList, Info, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { formatDateTime } from '~/lib/contracts'
import {
  CTO_PATTERN,
  ReceptionApiError,
  draftFromPrefill,
  emptyHeaderDraft,
  headerPayload,
  normalizeCto,
  statusLabel,
  validateHeader,
} from '~/lib/receptions'
import type { ReceptionPrefill, ReceptionRef } from '~/types/reception'

// Crear una recepcion: primero el CTO, que trae la precarga del contrato y
// los inventarios de recepcion; despues los datos del caso, todos editables.
// Los cobros se agregan en el detalle. Habeas Data: los datos del
// arrendatario viven solo en esta pagina.

definePageMeta({ layout: 'default' })

const { prefill: fetchPrefill, create } = useReceptions()

const ctoInput = ref('')
const cto = computed(() => normalizeCto(ctoInput.value))
const ctoValid = computed(() => CTO_PATTERN.test(cto.value))

const prefill = ref<ReceptionPrefill | null>(null)
const prefillLoading = ref(false)
const prefillError = ref<string | null>(null)
let controller: AbortController | null = null

const draft = reactive(emptyHeaderDraft())
const inspectionId = ref<string | null>(null)
const notes = ref('')

async function runPrefill() {
  controller?.abort()
  prefill.value = null
  prefillError.value = null
  formError.value = null
  existing.value = null
  fieldErrors.value = {}
  if (!ctoValid.value) {
    prefillLoading.value = false
    return
  }
  const current = cto.value
  const ac = new AbortController()
  controller = ac
  prefillLoading.value = true
  try {
    const data = await fetchPrefill(current, ac.signal)
    if (ac.signal.aborted) return
    prefill.value = data
    Object.assign(draft, draftFromPrefill(data.contractNumber || current, data.contract))
    inspectionId.value = data.inspections[0]?.id ?? null
    notes.value = ''
  } catch (e) {
    if (ac.signal.aborted) return
    prefillError.value = e instanceof ReceptionApiError ? e.message : 'No se pudo consultar el contrato'
  } finally {
    if (controller === ac) prefillLoading.value = false
  }
}

watchDebounced(cto, runPrefill, { debounce: 500 })
// Mientras llega el debounce no se muestra la precarga del CTO anterior
watch(cto, () => {
  if (prefill.value && prefill.value.contractNumber !== cto.value) prefill.value = null
})
onBeforeUnmount(() => controller?.abort())

// --- Crear -------------------------------------------------------------------
const submitting = ref(false)
const fieldErrors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const existing = ref<ReceptionRef | null>(null)

async function submit() {
  if (submitting.value || !prefill.value) return
  formError.value = null
  existing.value = null
  draft.contractNumber = prefill.value.contractNumber || cto.value
  fieldErrors.value = validateHeader(draft)
  if (notes.value.length > 2000) fieldErrors.value.notes = 'Máximo 2000 caracteres'
  if (Object.keys(fieldErrors.value).length) {
    formError.value = 'Revisa los campos marcados.'
    return
  }

  const body: Record<string, unknown> = { ...headerPayload(draft) }
  if (prefill.value.contract) body.contract_id = prefill.value.contract.contractId
  if (inspectionId.value) body.inspection_report_id = inspectionId.value
  if (notes.value.trim()) body.notes = notes.value.trim()

  submitting.value = true
  try {
    const created = await create(body)
    await navigateTo(`/recepciones/${created.id}`)
  } catch (e) {
    if (e instanceof ReceptionApiError) {
      fieldErrors.value = e.fieldErrors
      formError.value = e.message
      existing.value = e.existing
    } else {
      formError.value = 'No se pudo crear la recepción'
    }
  } finally {
    submitting.value = false
  }
}

function inspectionLabel(i: ReceptionPrefill['inspections'][number]): string {
  return [i.propertyLabel, i.unitLabel].filter(Boolean).join(' · ') || 'Inventario de recepción'
}
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-4">
    <div>
      <NuxtLink to="/recepciones" class="inline-flex items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-black">
        <ArrowLeft class="h-3.5 w-3.5" /> Recepciones
      </NuxtLink>
      <h1 class="text-2xl font-bold text-harbor-black">Nueva recepción de inmueble</h1>
      <p class="mt-0.5 text-sm text-harbor-black/50">Escribe el CTO: se precargan el arrendatario, el inmueble y los inventarios de recepción.</p>
    </div>

    <!-- Paso 1: CTO -->
    <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
      <div class="flex flex-wrap items-end gap-4">
        <div class="w-56 space-y-1.5">
          <Label for="rn-cto" class="text-xs font-semibold text-harbor-black/70">CTO del contrato *</Label>
          <Input
            id="rn-cto"
            v-model="ctoInput"
            maxlength="24"
            autocomplete="off"
            placeholder="512"
            class="h-12 font-mono text-lg font-bold uppercase"
            :class="ctoInput && !ctoValid ? 'border-harbor-error' : ''"
            autofocus
          />
        </div>
        <div class="flex min-h-[48px] items-center text-sm">
          <span v-if="prefillLoading" class="flex items-center gap-2 text-harbor-black/50"><Loader2 class="h-4 w-4 animate-spin" /> Consultando el contrato…</span>
          <span v-else-if="ctoInput && !ctoValid" class="text-harbor-error">Hasta 20 caracteres: números, letras y guion.</span>
          <span v-else-if="prefillError" class="flex items-center gap-2 text-harbor-error">
            {{ prefillError }}
            <button type="button" class="font-bold underline" @click="runPrefill">Reintentar</button>
          </span>
          <span v-else-if="prefill?.contract" class="flex items-center gap-1.5 font-semibold text-emerald-700">
            <CheckCircle2 class="h-4 w-4" /> Contrato encontrado: datos precargados
          </span>
          <span v-else-if="prefill && !prefill.existingReception" class="flex items-center gap-1.5 text-harbor-black/60">
            <Info class="h-4 w-4" /> Contrato anterior al módulo de contratos: llena los datos a mano.
          </span>
        </div>
      </div>
    </section>

    <!-- Ya existe -->
    <section
      v-if="prefill?.existingReception"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4"
    >
      <p class="text-sm text-amber-900">
        Ese contrato ya tiene la recepción
        <span class="font-mono font-bold">{{ prefill.existingReception.code }}</span>
        ({{ statusLabel(prefill.existingReception.status) }}). Cancélala si necesitas crear otra.
      </p>
      <Button size="sm" as-child>
        <NuxtLink :to="`/recepciones/${prefill.existingReception.id}`">Abrir {{ prefill.existingReception.code }}</NuxtLink>
      </Button>
    </section>

    <!-- Paso 2: datos del caso -->
    <form v-else-if="prefill" class="flex flex-col gap-4" @submit.prevent="submit">
      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <ReceptionsHeaderFields :draft="draft" :errors="fieldErrors" :disabled="submitting" hide-cto id-prefix="rn" />
      </section>

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <h3 class="mb-1 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inventario de recepción</h3>
        <p class="mb-3 text-xs text-harbor-black/50">Opcional. Inventarios de salida (move out) de este CTO, del más reciente al más antiguo.</p>
        <p v-if="!prefill.inspections.length" class="text-sm text-harbor-black/50">Este CTO no tiene inventarios de recepción.</p>
        <div v-else class="flex flex-col gap-1.5" role="radiogroup" aria-label="Inventario de recepción">
          <label
            v-for="i in prefill.inspections"
            :key="i.id"
            class="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors"
            :class="inspectionId === i.id ? 'border-harbor-blue bg-harbor-blue/5' : 'border-harbor-gray hover:border-harbor-black/30'"
          >
            <input v-model="inspectionId" type="radio" name="rn-inspection" :value="i.id" class="accent-harbor-blue-dark" :disabled="submitting">
            <ClipboardList class="h-4 w-4 shrink-0 text-harbor-black/40" />
            <span class="min-w-0 flex-1 text-sm">
              <span class="font-semibold text-harbor-black">{{ inspectionLabel(i) }}</span>
              <span class="block text-xs text-harbor-black/50">
                {{ i.submittedAt ? `Enviado ${formatDateTime(i.submittedAt)}` : `Creado ${formatDateTime(i.createdAt)} · sin enviar` }}
              </span>
            </span>
          </label>
          <label
            class="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors"
            :class="inspectionId === null ? 'border-harbor-blue bg-harbor-blue/5' : 'border-harbor-gray hover:border-harbor-black/30'"
          >
            <input v-model="inspectionId" type="radio" name="rn-inspection" :value="null" class="accent-harbor-blue-dark" :disabled="submitting">
            <span class="text-harbor-black/70">Sin inventario</span>
          </label>
        </div>
        <p v-if="fieldErrors.inspection_report_id" class="mt-1 text-xs text-harbor-error">{{ fieldErrors.inspection_report_id }}</p>
      </section>

      <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
        <Label for="rn-notes" class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Notas internas <span class="font-medium normal-case tracking-normal">· opcional, no se imprimen</span></Label>
        <Textarea id="rn-notes" v-model="notes" maxlength="2000" class="mt-2 min-h-[70px]" :disabled="submitting" />
        <p v-if="fieldErrors.notes" class="mt-1 text-xs text-harbor-error">{{ fieldErrors.notes }}</p>
      </section>

      <div v-if="formError" class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
        {{ formError }}
        <NuxtLink v-if="existing" :to="`/recepciones/${existing.id}`" class="ml-1 font-bold underline">Abrir {{ existing.code }}</NuxtLink>
      </div>

      <div class="flex items-center justify-end gap-2 pb-6">
        <Button type="button" variant="ghost" as-child><NuxtLink to="/recepciones">Cancelar</NuxtLink></Button>
        <Button type="submit" :disabled="submitting">
          <Loader2 v-if="submitting" class="h-4 w-4 animate-spin" />
          Crear recepción
        </Button>
      </div>
    </form>
  </div>
</template>
