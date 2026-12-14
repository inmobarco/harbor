<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useEventListener } from '@vueuse/core'
import {
  DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle,
} from 'reka-ui'
import { AlertTriangle, CheckCircle2, Plus, RotateCw, X } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  MaintenanceApiError, buildCreatePayload, canPreview, emptyDraft, emptyIssue,
  isUploading, localId, uploadContentType, uploadFileError, validateDraft,
} from '~/lib/maintenanceCreate'
import type { DraftAttachment, DraftErrors, DraftIssue, MaintenanceDraft } from '~/lib/maintenanceCreate'
import { formatCop } from '~/lib/maintenanceView'
import {
  AVAILABLE_DAYS, CLIENT_TYPES, MAINTENANCE_CITIES, MAX_ATTACHMENTS_PER_ISSUE, MAX_ISSUES, TIME_SLOTS,
} from '~/types/maintenance'
import type { MaintenanceCategory, MaintenanceCreateResult } from '~/types/maintenance'

/**
 * Panel "Nueva solicitud". El borrador sobrevive a cerrar el panel (con su
 * submission_id y sus adjuntos ya subidos) hasta que se crea o se descarta:
 * asi un cierre accidental o un reintento no obligan a volver a empezar.
 */
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ openRequest: [requestId: number] }>()

const { fetchCategories, uploadAttachment, createRequest } = useMaintenanceCreate()

const draft = ref<MaintenanceDraft>(emptyDraft())

// ─── Catalogo ───────────────────────────────────────────────────────────────
const categories = ref<MaintenanceCategory[]>([])
const categoriesLoading = ref(false)
const categoriesError = ref<string | null>(null)

async function loadCategories() {
  categoriesLoading.value = true
  categoriesError.value = null
  try {
    categories.value = await fetchCategories()
  } catch (err: any) {
    categoriesError.value = err?.message || 'No se pudieron cargar las categorias'
  } finally {
    categoriesLoading.value = false
  }
}

// El catalogo cambia poco: se pide cada vez que se abre el formulario
watch(open, (isOpen) => {
  if (isOpen) {
    if (result.value) resetDraft()
    loadCategories()
  }
})

// ─── Adjuntos ───────────────────────────────────────────────────────────────
const controllers = new Map<string, AbortController>()
/** Archivos rechazados antes de subir (tipo o tamano), por dano. */
const fileNotices = ref<Record<string, string>>({})

function findIssue(issueLocalId: string): DraftIssue | undefined {
  return draft.value.issues.find(i => i.localId === issueLocalId)
}

async function startUpload(att: DraftAttachment) {
  controllers.get(att.localId)?.abort()
  const controller = new AbortController()
  controllers.set(att.localId, controller)
  const submissionId = draft.value.submissionId
  att.status = 'uploading'
  att.progress = 0
  att.error = null
  try {
    const key = await uploadAttachment({
      submissionId,
      file: att.file,
      contentType: att.contentType,
      signal: controller.signal,
      onProgress: (f) => { att.progress = f },
    })
    if (controller.signal.aborted || submissionId !== draft.value.submissionId) return
    att.key = key
    att.progress = 1
    att.status = 'done'
  } catch (err: any) {
    if (controller.signal.aborted) return
    att.status = 'error'
    att.error = err?.message || 'No se pudo subir'
  } finally {
    if (controllers.get(att.localId) === controller) controllers.delete(att.localId)
  }
}

function addFiles(issue: DraftIssue, files: File[]) {
  const notices: string[] = []
  const free = MAX_ATTACHMENTS_PER_ISSUE - issue.attachments.length
  if (files.length > free) {
    notices.push(`Solo caben ${MAX_ATTACHMENTS_PER_ISSUE} archivos por daño: se omitieron ${files.length - free}`)
  }
  for (const file of files.slice(0, Math.max(0, free))) {
    const problem = uploadFileError(file)
    if (problem) {
      notices.push(problem)
      continue
    }
    const contentType = uploadContentType(file)!
    issue.attachments.push({
      localId: localId(),
      file,
      name: file.name,
      size: file.size,
      contentType,
      status: 'uploading',
      progress: 0,
      key: null,
      error: null,
      previewUrl: canPreview(contentType) ? URL.createObjectURL(file) : null,
    })
    // El elemento ya reactivo, para que el avance se vea en pantalla
    startUpload(issue.attachments[issue.attachments.length - 1])
  }
  const next = { ...fileNotices.value }
  if (notices.length) next[issue.localId] = notices.join('. ')
  else delete next[issue.localId]
  fileNotices.value = next
}

function discardAttachment(att: DraftAttachment) {
  controllers.get(att.localId)?.abort()
  controllers.delete(att.localId)
  if (att.previewUrl) URL.revokeObjectURL(att.previewUrl)
}

function removeAttachment(issue: DraftIssue, attLocalId: string) {
  const att = issue.attachments.find(a => a.localId === attLocalId)
  if (!att) return
  discardAttachment(att)
  issue.attachments = issue.attachments.filter(a => a.localId !== attLocalId)
}

function retryAttachment(issue: DraftIssue, attLocalId: string) {
  const att = issue.attachments.find(a => a.localId === attLocalId)
  if (att) startUpload(att)
}

// ─── Danos ──────────────────────────────────────────────────────────────────
function addIssue() {
  if (draft.value.issues.length < MAX_ISSUES) draft.value.issues.push(emptyIssue())
}

function removeIssue(issueLocalId: string) {
  const issue = findIssue(issueLocalId)
  if (!issue || draft.value.issues.length <= 1) return
  issue.attachments.forEach(discardAttachment)
  draft.value.issues = draft.value.issues.filter(i => i.localId !== issueLocalId)
}

// ─── Validacion y envio ─────────────────────────────────────────────────────
/** Los errores se muestran desde el primer intento de envio. */
const showErrors = ref(false)
const submitting = ref(false)
const submitError = ref<MaintenanceApiError | null>(null)
const result = ref<MaintenanceCreateResult | null>(null)
/** Etiquetas de cada dano al enviar, para el resumen de radicados. */
const resultIssues = ref<{ title: string; description: string }[]>([])

const validation = computed(() => validateDraft(draft.value, categories.value))
const errors = computed<DraftErrors>(() => {
  const merged: DraftErrors = showErrors.value ? { ...validation.value } : {}
  draft.value.issues.forEach((issue, i) => {
    const notice = fileNotices.value[issue.localId]
    const key = `issues.${i}.attachments`
    if (notice && !merged[key]) merged[key] = notice
  })
  return merged
})
const errorCount = computed(() => Object.keys(validation.value).length)
const uploading = computed(() => isUploading(draft.value))

const bodyEl = ref<HTMLElement | null>(null)

async function submit() {
  if (submitting.value) return
  showErrors.value = true
  submitError.value = null
  if (errorCount.value) {
    await nextTick()
    bodyEl.value?.querySelector('.text-harbor-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }
  if (uploading.value) return

  submitting.value = true
  try {
    const titles = draft.value.issues.map((issue) => {
      const cat = categories.value.find(c => c.code === issue.category)
      const sub = cat?.subcategories.find(s => s.code === issue.subcategory)
      return { title: [cat?.label, sub?.label].filter(Boolean).join(' · '), description: issue.description.trim() }
    })
    result.value = await createRequest(buildCreatePayload(draft.value))
    resultIssues.value = titles
    bodyEl.value?.scrollTo({ top: 0 })
  } catch (err: any) {
    submitError.value = err instanceof MaintenanceApiError
      ? err
      : new MaintenanceApiError(err?.message || 'No se pudo crear la solicitud', undefined)
  } finally {
    submitting.value = false
  }
}

/** Nueva solicitud: otro submission_id. Uno ya registrado no acepta mas adjuntos. */
function resetDraft() {
  draft.value.issues.forEach(i => i.attachments.forEach(discardAttachment))
  draft.value = emptyDraft()
  fileNotices.value = {}
  showErrors.value = false
  submitError.value = null
  result.value = null
  resultIssues.value = []
  bodyEl.value?.scrollTo({ top: 0 })
}

const dirty = computed(() => {
  const d = draft.value
  return !!(d.clientType || d.reporterName || d.reporterDocument || d.reporterEmail || d.reporterPhone
    || d.contractNumber || d.city || d.unit || d.aptNum || d.propertyAddress || d.availableDays.length
    || d.timeSlot || d.availabilityNotes || d.entryAuthorization !== null
    || d.issues.length > 1 || d.issues.some(i => i.category || i.description || i.estimatedCost || i.attachments.length))
})

function discard() {
  if (dirty.value && !window.confirm('¿Descartar el formulario? Se pierden los datos y los archivos subidos.')) return
  resetDraft()
}

// Cerrar la pestana con un borrador a medias
useEventListener(window, 'beforeunload', (e: BeforeUnloadEvent) => {
  if (dirty.value && !result.value) e.preventDefault()
})

onBeforeUnmount(() => {
  draft.value.issues.forEach(i => i.attachments.forEach(discardAttachment))
})

// ─── Selectores ─────────────────────────────────────────────────────────────
function toggleDay(code: string) {
  const days = draft.value.availableDays
  draft.value.availableDays = days.includes(code) ? days.filter(d => d !== code) : [...days, code]
}

function toggleSlot(code: string) {
  draft.value.timeSlot = draft.value.timeSlot === code ? null : code
}

const submitLabel = computed(() => {
  if (submitting.value) return 'Creando...'
  if (uploading.value) return 'Subiendo archivos...'
  if (submitError.value?.retryable) return 'Reintentar'
  const n = draft.value.issues.length
  return n === 1 ? 'Crear solicitud' : `Crear ${n} solicitudes`
})

const chip = (active: boolean) => active
  ? 'border-harbor-blue bg-harbor-blue/10 text-harbor-black'
  : 'border-harbor-gray text-harbor-black/60 hover:border-harbor-blue/60 hover:text-harbor-black'
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-harbor-black/40 drawer-fade" />
      <DialogContent
        class="drawer-slide fixed inset-y-0 right-0 z-50 flex w-[760px] max-w-full flex-col bg-harbor-neutral-white shadow-2xl focus:outline-none"
        @interact-outside="(e: Event) => { if (submitting) e.preventDefault() }"
        @escape-key-down="(e: Event) => { if (submitting) e.preventDefault() }"
      >
        <!-- Encabezado -->
        <div class="flex items-start justify-between gap-3 border-b border-harbor-gray bg-harbor-pure-white px-6 py-4">
          <div>
            <DialogTitle class="text-lg font-bold text-harbor-black">Nueva solicitud de mantenimiento</DialogTitle>
            <DialogDescription class="mt-0.5 text-sm text-harbor-black/60">
              Cada daño crea su propio radicado. El cliente lo recibe por correo, igual que desde la web.
            </DialogDescription>
          </div>
          <DialogClose
            class="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-harbor-black/60 hover:bg-harbor-surface-gray disabled:opacity-40"
            aria-label="Cerrar panel"
            :disabled="submitting"
          >
            <X class="h-4 w-4" />
          </DialogClose>
        </div>

        <!-- Resultado -->
        <div v-if="result" ref="bodyEl" class="flex-1 overflow-y-auto px-6 py-6">
          <div class="flex items-start gap-3">
            <CheckCircle2 class="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <p class="text-base font-bold text-harbor-black">
                {{ result.tickets.length === 1 ? 'Solicitud creada' : `Se crearon ${result.tickets.length} solicitudes` }}
              </p>
              <p class="text-sm text-harbor-black/60">
                <template v-if="!result.created">Ya estaba registrada: estos son sus radicados. </template>
                El cliente recibira {{ result.tickets.length === 1 ? 'el radicado' : 'los radicados' }} en
                <span class="font-semibold text-harbor-black">{{ draft.reporterEmail.trim() }}</span>.
              </p>
            </div>
          </div>

          <ul class="mt-5 space-y-2">
            <li
              v-for="(t, i) in result.tickets"
              :key="t.requestId"
              class="flex items-center gap-3 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3"
            >
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-2">
                  <span class="font-mono text-sm font-bold text-harbor-black">{{ t.ticket }}</span>
                  <MaintenancePriorityPill :priority="t.priority" />
                  <span v-if="t.needsReview" class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700" :title="t.reviewReason ?? undefined">
                    <AlertTriangle class="h-3.5 w-3.5" /> Revisar
                  </span>
                </p>
                <p class="mt-0.5 truncate text-sm font-semibold text-harbor-black/80">
                  {{ resultIssues[(t.issueIndex || i + 1) - 1]?.title || `Daño ${t.issueIndex || i + 1}` }}
                </p>
                <p class="truncate text-xs text-harbor-black/50">
                  {{ resultIssues[(t.issueIndex || i + 1) - 1]?.description }}
                </p>
                <p v-if="t.needsReview && t.reviewReason" class="mt-0.5 text-xs text-amber-700">{{ t.reviewReason }}</p>
              </div>
              <div class="text-right">
                <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Costo estimado</p>
                <p class="text-sm font-semibold tabular-nums text-harbor-black">{{ formatCop(t.estimatedCost) }}</p>
              </div>
              <Button size="sm" variant="outline" @click="emit('openRequest', t.requestId)">Abrir</Button>
            </li>
          </ul>
        </div>

        <!-- Formulario -->
        <form v-else id="create-maintenance-form" ref="bodyEl" class="flex-1 overflow-y-auto px-6 py-5" novalidate @submit.prevent="submit">
          <fieldset :disabled="submitting" class="flex flex-col gap-6">
            <!-- Cliente -->
            <section>
              <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Quien reporta</h3>
              <div class="mb-3 space-y-1.5">
                <div class="inline-flex rounded-lg bg-harbor-surface-gray p-0.5" role="radiogroup" aria-label="Tipo de cliente">
                  <button
                    v-for="c in CLIENT_TYPES"
                    :key="c.value"
                    type="button"
                    role="radio"
                    :aria-checked="draft.clientType === c.value"
                    class="rounded-md px-4 py-1.5 text-sm font-semibold transition-colors"
                    :class="draft.clientType === c.value ? 'bg-harbor-pure-white text-harbor-black shadow-sm' : 'text-harbor-black/60 hover:text-harbor-black'"
                    @click="draft.clientType = c.value"
                  >
                    {{ c.label }}
                  </button>
                </div>
                <p v-if="errors.clientType" class="text-xs text-harbor-error">{{ errors.clientType }}</p>
              </div>

              <div class="grid grid-cols-2 gap-3">
                <div class="col-span-2 space-y-1.5">
                  <Label for="mnt-name" class="text-xs font-semibold text-harbor-black/70">Nombre completo *</Label>
                  <Input id="mnt-name" v-model="draft.reporterName" autocomplete="off" :class="errors.reporterName ? 'border-harbor-error' : ''" />
                  <p v-if="errors.reporterName" class="text-xs text-harbor-error">{{ errors.reporterName }}</p>
                </div>
                <div class="space-y-1.5">
                  <Label for="mnt-doc" class="text-xs font-semibold text-harbor-black/70">Documento *</Label>
                  <Input id="mnt-doc" v-model="draft.reporterDocument" autocomplete="off" class="font-mono" :class="errors.reporterDocument ? 'border-harbor-error' : ''" />
                  <p v-if="errors.reporterDocument" class="text-xs text-harbor-error">{{ errors.reporterDocument }}</p>
                </div>
                <div class="space-y-1.5">
                  <Label for="mnt-phone" class="text-xs font-semibold text-harbor-black/70">Telefono *</Label>
                  <Input id="mnt-phone" v-model="draft.reporterPhone" type="tel" autocomplete="off" class="font-mono" :class="errors.reporterPhone ? 'border-harbor-error' : ''" />
                  <p v-if="errors.reporterPhone" class="text-xs text-harbor-error">{{ errors.reporterPhone }}</p>
                </div>
                <div class="space-y-1.5">
                  <Label for="mnt-email" class="text-xs font-semibold text-harbor-black/70">Correo * <span class="font-medium text-harbor-black/40">· ahi llega el radicado</span></Label>
                  <Input id="mnt-email" v-model="draft.reporterEmail" type="email" autocomplete="off" :class="errors.reporterEmail ? 'border-harbor-error' : ''" />
                  <p v-if="errors.reporterEmail" class="text-xs text-harbor-error">{{ errors.reporterEmail }}</p>
                </div>
                <div class="space-y-1.5">
                  <Label for="mnt-contract" class="text-xs font-semibold text-harbor-black/70">Contrato (opcional)</Label>
                  <Input id="mnt-contract" v-model="draft.contractNumber" autocomplete="off" class="font-mono uppercase" placeholder="512" :class="errors.contractNumber ? 'border-harbor-error' : ''" />
                  <p v-if="errors.contractNumber" class="text-xs text-harbor-error">{{ errors.contractNumber }}</p>
                </div>
              </div>
            </section>

            <!-- Inmueble -->
            <section>
              <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Inmueble</h3>
              <div class="grid grid-cols-6 gap-3">
                <div class="col-span-4 space-y-1.5">
                  <Label for="mnt-unit" class="text-xs font-semibold text-harbor-black/70">Conjunto o unidad *</Label>
                  <Input id="mnt-unit" v-model="draft.unit" autocomplete="off" :class="errors.unit ? 'border-harbor-error' : ''" />
                  <p v-if="errors.unit" class="text-xs text-harbor-error">{{ errors.unit }}</p>
                </div>
                <div class="col-span-2 space-y-1.5">
                  <Label for="mnt-apt" class="text-xs font-semibold text-harbor-black/70">Apto o local *</Label>
                  <Input id="mnt-apt" v-model="draft.aptNum" autocomplete="off" :class="errors.aptNum ? 'border-harbor-error' : ''" />
                  <p v-if="errors.aptNum" class="text-xs text-harbor-error">{{ errors.aptNum }}</p>
                </div>
                <div class="col-span-2 space-y-1.5">
                  <Label class="text-xs font-semibold text-harbor-black/70">Municipio *</Label>
                  <Select v-model="draft.city">
                    <SelectTrigger :class="errors.city ? 'border-harbor-error' : ''" aria-label="Municipio">
                      <SelectValue placeholder="Elegir" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem v-for="c in MAINTENANCE_CITIES" :key="c.value" :value="c.value">{{ c.label }}</SelectItem>
                    </SelectContent>
                  </Select>
                  <p v-if="errors.city" class="text-xs text-harbor-error">{{ errors.city }}</p>
                </div>
                <div class="col-span-4 space-y-1.5">
                  <Label for="mnt-address" class="text-xs font-semibold text-harbor-black/70">Direccion (opcional)</Label>
                  <Input id="mnt-address" v-model="draft.propertyAddress" autocomplete="off" :class="errors.propertyAddress ? 'border-harbor-error' : ''" />
                  <p v-if="errors.propertyAddress" class="text-xs text-harbor-error">{{ errors.propertyAddress }}</p>
                </div>
              </div>
            </section>

            <!-- Danos -->
            <section>
              <div class="mb-3 flex items-baseline justify-between">
                <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
                  Daños ({{ draft.issues.length }}/{{ MAX_ISSUES }})
                </h3>
                <span v-if="categoriesLoading" class="text-xs text-harbor-black/40">Cargando categorias...</span>
              </div>

              <p v-if="categoriesError" class="mb-3 flex items-center gap-2 rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error">
                {{ categoriesError }}
                <button type="button" class="font-bold underline" @click="loadCategories">Reintentar</button>
              </p>
              <p v-if="errors.issues" class="mb-3 text-xs text-harbor-error">{{ errors.issues }}</p>

              <div class="flex flex-col gap-3">
                <MaintenanceCreateIssueEditor
                  v-for="(issue, i) in draft.issues"
                  :key="issue.localId"
                  :issue="issue"
                  :index="i"
                  :categories="categories"
                  :errors="errors"
                  :removable="draft.issues.length > 1"
                  :disabled="submitting"
                  @remove="removeIssue(issue.localId)"
                  @add-files="files => addFiles(issue, files)"
                  @remove-attachment="id => removeAttachment(issue, id)"
                  @retry-attachment="id => retryAttachment(issue, id)"
                />
              </div>

              <Button
                v-if="draft.issues.length < MAX_ISSUES"
                type="button"
                variant="outline"
                size="sm"
                class="mt-3"
                @click="addIssue"
              >
                <Plus class="h-4 w-4" /> Agregar otro daño
              </Button>
            </section>

            <!-- Visita -->
            <section>
              <h3 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Visita del tecnico</h3>

              <div class="space-y-1.5">
                <p class="text-xs font-semibold text-harbor-black/70">¿El cliente autoriza el ingreso del tecnico? *</p>
                <div class="flex gap-2" role="radiogroup" aria-label="Autoriza ingreso">
                  <button
                    v-for="opt in [{ v: true, label: 'Si, autoriza' }, { v: false, label: 'No autoriza' }]"
                    :key="String(opt.v)"
                    type="button"
                    role="radio"
                    :aria-checked="draft.entryAuthorization === opt.v"
                    class="rounded-lg border px-4 py-1.5 text-sm font-semibold transition-colors"
                    :class="chip(draft.entryAuthorization === opt.v)"
                    @click="draft.entryAuthorization = opt.v"
                  >
                    {{ opt.label }}
                  </button>
                </div>
                <p v-if="errors.entryAuthorization" class="text-xs text-harbor-error">{{ errors.entryAuthorization }}</p>
              </div>

              <div class="mt-4 grid grid-cols-2 gap-4">
                <div class="space-y-1.5">
                  <p class="text-xs font-semibold text-harbor-black/70">Dias disponibles</p>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="d in AVAILABLE_DAYS"
                      :key="d.value"
                      type="button"
                      :aria-pressed="draft.availableDays.includes(d.value)"
                      class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                      :class="chip(draft.availableDays.includes(d.value))"
                      @click="toggleDay(d.value)"
                    >
                      {{ d.label }}
                    </button>
                  </div>
                </div>
                <div class="space-y-1.5">
                  <p class="text-xs font-semibold text-harbor-black/70">Franja horaria</p>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="s in TIME_SLOTS"
                      :key="s.value"
                      type="button"
                      :aria-pressed="draft.timeSlot === s.value"
                      class="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                      :class="chip(draft.timeSlot === s.value)"
                      @click="toggleSlot(s.value)"
                    >
                      {{ s.label }}
                    </button>
                  </div>
                </div>
              </div>

              <div class="mt-4 space-y-1.5">
                <Label for="mnt-notes" class="text-xs font-semibold text-harbor-black/70">Indicaciones para la visita (opcional)</Label>
                <Textarea
                  id="mnt-notes"
                  v-model="draft.availabilityNotes"
                  placeholder="Ej.: Llamar 30 minutos antes. La llave esta en porteria."
                  class="min-h-[64px]"
                  :class="errors.availabilityNotes ? 'border-harbor-error' : ''"
                />
                <p v-if="errors.availabilityNotes" class="text-xs text-harbor-error">{{ errors.availabilityNotes }}</p>
              </div>
            </section>
          </fieldset>
        </form>

        <!-- Pie -->
        <div class="border-t border-harbor-gray bg-harbor-pure-white px-6 py-3">
          <template v-if="result">
            <div class="flex items-center justify-end gap-2">
              <Button variant="outline" @click="resetDraft">
                <Plus class="h-4 w-4" /> Crear otra solicitud
              </Button>
              <Button @click="open = false">Listo</Button>
            </div>
          </template>
          <template v-else>
            <div
              v-if="submitError"
              class="mb-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm"
              :class="submitError.retryable ? 'bg-harbor-warning/15 text-amber-700' : 'bg-harbor-error/10 text-harbor-error'"
              role="alert"
            >
              <RotateCw v-if="submitError.retryable" class="mt-0.5 h-4 w-4 shrink-0" />
              <AlertTriangle v-else class="mt-0.5 h-4 w-4 shrink-0" />
              <span class="whitespace-pre-line">{{ submitError.message }}</span>
            </div>
            <div class="flex items-center gap-3">
              <p v-if="showErrors && errorCount" class="text-sm font-semibold text-harbor-error">
                {{ errorCount === 1 ? 'Falta 1 dato' : `Faltan o hay errores en ${errorCount} datos` }}
              </p>
              <p v-else class="text-xs text-harbor-black/50">* Obligatorio</p>
              <div class="ml-auto flex items-center gap-2">
                <Button type="button" variant="ghost" :disabled="submitting || !dirty" @click="discard">Descartar</Button>
                <Button
                  type="submit"
                  form="create-maintenance-form"
                  :disabled="submitting || uploading || categoriesLoading && !categories.length"
                >
                  {{ submitLabel }}
                </Button>
              </div>
            </div>
          </template>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.drawer-fade[data-state='open'] {
  animation: drawer-fade-in 0.2s ease-out;
}
.drawer-slide[data-state='open'] {
  animation: drawer-slide-in 0.25s ease-out;
}
@keyframes drawer-fade-in {
  from { opacity: 0; }
}
@keyframes drawer-slide-in {
  from { transform: translateX(100%); }
}
@media (prefers-reduced-motion: reduce) {
  .drawer-fade[data-state='open'],
  .drawer-slide[data-state='open'] {
    animation: none;
  }
}
</style>
