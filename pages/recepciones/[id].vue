<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertCircle, ArrowLeft, Ban, CheckCircle2, FileCheck2, FileClock, Loader2, Lock, Pencil, Plus, RefreshCw,
} from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { formatDateOnly, formatDateTime } from '~/lib/contracts'
import {
  ReceptionApiError,
  canClose,
  canEditBilling,
  canIssueFinal,
  canIssuePre,
  isOpen,
  statementLabel,
} from '~/lib/receptions'
import { MAX_CHARGES, type ReceptionCharge, type ReceptionDetail, type ReceptionEvent, type StatementKind } from '~/types/reception'

// Detalle de una recepcion: datos del caso, cobros por seccion, documentos
// emitidos y bitacora. Cada cambio devuelve el detalle completo y la pagina
// se repinta con el. Habeas Data: los datos viven solo en esta pagina.

definePageMeta({ layout: 'default' })

const route = useRoute()
const api = useReceptions()

const id = computed(() => Number(route.params.id))

const reception = ref<ReceptionDetail | null>(null)
const loading = ref(false)
const loadError = ref<string | null>(null)
const notFound = ref(false)

const events = ref<ReceptionEvent[]>([])
const eventsLoading = ref(false)
const eventsError = ref<string | null>(null)

/** Aviso de una accion rechazada fuera de un dialogo (409, 404…). */
const pageError = ref<string | null>(null)

async function load() {
  if (!Number.isInteger(id.value) || id.value <= 0) {
    notFound.value = true
    return
  }
  loading.value = true
  loadError.value = null
  notFound.value = false
  try {
    reception.value = await api.get(id.value)
    loadEvents()
  } catch (e) {
    const msg = e instanceof ReceptionApiError ? e.message : 'No se pudo cargar la recepción'
    if (e instanceof ReceptionApiError && e.status === 404) notFound.value = true
    else if (reception.value) pageError.value = `${msg.replace(/\.$/, '')}. Lo que ves puede estar desactualizado.`
    else loadError.value = msg
  } finally {
    loading.value = false
  }
}

async function loadEvents() {
  eventsLoading.value = true
  eventsError.value = null
  try {
    events.value = await api.events(id.value)
  } catch (e) {
    eventsError.value = e instanceof ReceptionApiError ? e.message : 'No se pudo cargar la bitácora'
  } finally {
    eventsLoading.value = false
  }
}

/** Repinta con el detalle que devolvio la API y refresca la bitacora. */
function apply(detail: ReceptionDetail) {
  reception.value = detail
  pageError.value = null
  loadEvents()
}

/** Un 409 o 404 en una accion: muestra el mensaje y trae el estado vigente. */
function handleActionError(e: unknown, fallback: string): string {
  const msg = e instanceof ReceptionApiError ? e.message : fallback
  if (e instanceof ReceptionApiError && (e.status === 409 || e.status === 404)) load()
  return msg
}

const r = computed(() => reception.value)
const open = computed(() => !!r.value && isOpen(r.value.status))
const hasCharges = computed(() => !!r.value?.charges.length)

// --- Encabezado ----------------------------------------------------------------
const headerOpen = ref(false)

// --- Cobros ------------------------------------------------------------------
const chargeOpen = ref(false)
const chargeEditing = ref<ReceptionCharge | null>(null)
const busyChargeId = ref<number | null>(null)

function addCharge() {
  chargeEditing.value = null
  chargeOpen.value = true
}

function editCharge(c: ReceptionCharge) {
  chargeEditing.value = c
  chargeOpen.value = true
}

async function moveCharge(c: ReceptionCharge, position: number) {
  if (!r.value || busyChargeId.value) return
  busyChargeId.value = c.id
  try {
    apply(await api.updateCharge(r.value.id, c.id, { position }))
  } catch (e) {
    pageError.value = handleActionError(e, 'No se pudo mover el cobro')
  } finally {
    busyChargeId.value = null
  }
}

// --- Acciones con confirmacion -------------------------------------------------
type Action =
  | { type: 'issue', kind: StatementKind }
  | { type: 'close' }
  | { type: 'cancel' }
  | { type: 'delete', charge: ReceptionCharge }

const action = ref<Action | null>(null)
const actionOpen = ref(false)
const actionBusy = ref(false)
const actionError = ref<string | null>(null)

function startAction(a: Action) {
  action.value = a
  actionError.value = null
  actionOpen.value = true
}

const nextVersion = (kind: StatementKind) =>
  (r.value?.statements.filter(s => s.kind === kind).length ?? 0) + 1

const actionDialog = computed(() => {
  const a = action.value
  if (!a || !r.value) return null
  switch (a.type) {
    case 'issue': {
      const label = statementLabel(a.kind, nextVersion(a.kind))
      return {
        title: `Emitir ${label.toLowerCase()}`,
        description: `El documento queda fijo con los cobros actuales (${r.value.totalLabel}). Para corregirlo después, edita los cobros y emite otra versión.`
          + (a.kind === 'liquidacion_final' && r.value.status !== 'liquidacion_final' ? ' Después de la definitiva ya no se puede emitir pre-liquidación.' : ''),
        confirmLabel: `Emitir ${label}`,
        destructive: false,
        field: { label: 'Nota para la bitácora', multiline: true, maxlength: 2000, placeholder: 'Ej.: Ajuste con la factura real de EPM' },
      }
    }
    case 'close':
      return {
        title: `Cerrar ${r.value.code}`,
        description: 'Ciérrala cuando el cobro ya quedó hecho en Nuby. Después solo se pueden cambiar la referencia de Nuby y las notas.',
        confirmLabel: 'Cerrar recepción',
        destructive: false,
        field: { label: 'Referencia del cobro en Nuby', maxlength: 100, placeholder: 'NUBY-4521', initial: r.value.billingReference ?? '' },
      }
    case 'cancel':
      return {
        title: `Cancelar ${r.value.code}`,
        description: 'Queda en solo lectura y el CTO se libera: después se puede crear otra recepción del mismo contrato.',
        confirmLabel: 'Cancelar recepción',
        destructive: true,
        field: { label: 'Motivo', required: true, multiline: true, maxlength: 2000, placeholder: 'Ej.: Creada por error' },
      }
    case 'delete':
      return {
        title: 'Borrar cobro',
        description: `«${a.charge.description}» (${a.charge.subtotalLabel}). Los demás cobros se renumeran.`,
        confirmLabel: 'Borrar cobro',
        destructive: true,
        field: undefined,
      }
  }
  return null
})

/** Documento recien emitido: se ofrece la descarga del PDF. */
const justIssued = ref<{ statementId: number } | null>(null)
const statementsRef = ref<{ download: (s: any, f: 'pdf' | 'docx') => Promise<void> } | null>(null)
const justIssuedStatement = computed(() =>
  justIssued.value ? r.value?.statements.find(s => s.id === justIssued.value!.statementId) ?? null : null)

async function confirmAction(text: string | null) {
  const a = action.value
  if (!a || !r.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = null
  const recId = r.value.id
  try {
    if (a.type === 'issue') {
      const issued = await api.issue(recId, a.kind, text)
      // Ya quedo emitido: el dialogo se cierra aunque falle la recarga, para
      // no emitir otra version por reintentar
      actionOpen.value = false
      justIssued.value = { statementId: issued.id }
      // La emision no devuelve el detalle: se pide de nuevo para ver el estado
      await load()
      return
    } else if (a.type === 'close') {
      const body: Record<string, unknown> = { status: 'cerrada' }
      if (text !== (r.value.billingReference ?? null)) body.billing_reference = text
      apply(await api.update(recId, body))
    } else if (a.type === 'cancel') {
      apply(await api.update(recId, { status: 'cancelada', note: text }))
      justIssued.value = null
    } else {
      busyChargeId.value = a.charge.id
      apply(await api.deleteCharge(recId, a.charge.id))
    }
    actionOpen.value = false
  } catch (e) {
    actionError.value = handleActionError(e, 'No se pudo completar la acción')
  } finally {
    actionBusy.value = false
    busyChargeId.value = null
  }
}

// --- Referencia de Nuby y notas internas --------------------------------------
const billingEditing = ref(false)
const billingText = ref('')
const billingSaving = ref(false)
const billingError = ref<string | null>(null)

function startBilling() {
  billingText.value = r.value?.billingReference ?? ''
  billingError.value = null
  billingEditing.value = true
}

async function saveBilling() {
  if (!r.value || billingSaving.value) return
  const next = billingText.value.trim() || null
  if (next === r.value.billingReference) {
    billingEditing.value = false
    return
  }
  billingSaving.value = true
  billingError.value = null
  try {
    apply(await api.update(r.value.id, { billing_reference: next }))
    billingEditing.value = false
  } catch (e) {
    billingError.value = handleActionError(e, 'No se pudo guardar la referencia')
  } finally {
    billingSaving.value = false
  }
}

const notesEditing = ref(false)
const notesText = ref('')
const notesSaving = ref(false)
const notesError = ref<string | null>(null)

function startNotes() {
  notesText.value = r.value?.notes ?? ''
  notesError.value = null
  notesEditing.value = true
}

async function saveNotes() {
  if (!r.value || notesSaving.value) return
  const next = notesText.value.trim() || null
  if (next === r.value.notes) {
    notesEditing.value = false
    return
  }
  notesSaving.value = true
  notesError.value = null
  try {
    apply(await api.update(r.value.id, { notes: next }))
    notesEditing.value = false
  } catch (e) {
    notesError.value = handleActionError(e, 'No se pudieron guardar las notas')
  } finally {
    notesSaving.value = false
  }
}

const caseFields = computed(() => {
  const x = r.value
  if (!x) return []
  return [
    { label: 'CTO', value: x.contractNumber, mono: true },
    { label: 'Fin de contrato', value: formatDateOnly(x.contractEndDate) },
    { label: 'Fecha de entrega', value: formatDateOnly(x.moveOutDate) },
    { label: 'Arrendatario', value: x.tenantName, wide: true },
    { label: 'Documento', value: x.tenantDocument ?? '—', mono: true },
    { label: 'Celular', value: x.tenantPhone ?? '—', mono: true },
    { label: 'Correo', value: x.tenantEmail ?? '—' },
    { label: 'Inmueble', value: `${x.unitName} ${x.apartment}`, wide: true },
    { label: 'Municipio', value: x.city },
    { label: 'Dirección', value: x.address ?? '—', wide: true },
    { label: 'Inventario de recepción', value: x.inspectionReportId ? 'Vinculado' : 'Sin inventario' },
  ]
})

// Al final a proposito: con immediate corre ya en el setup y toca refs
// declarados arriba (justIssued); antes de ellos fallaria por TDZ.
watch(id, () => {
  reception.value = null
  events.value = []
  justIssued.value = null
  pageError.value = null
  load()
}, { immediate: true })
</script>

<template>
  <div class="flex flex-col gap-4">
    <NuxtLink to="/recepciones" class="inline-flex w-fit items-center gap-1 text-xs font-semibold text-harbor-black/50 hover:text-harbor-black">
      <ArrowLeft class="h-3.5 w-3.5" /> Recepciones
    </NuxtLink>

    <div v-if="loading && !r" class="flex justify-center py-16 text-harbor-black/50">
      <Loader2 class="h-6 w-6 animate-spin" />
    </div>

    <div v-else-if="notFound" class="rounded-xl border border-harbor-gray bg-harbor-pure-white px-6 py-10 text-center">
      <p class="font-semibold text-harbor-black">Esta recepción no existe.</p>
      <Button class="mt-4" size="sm" as-child><NuxtLink to="/recepciones">Volver al listado</NuxtLink></Button>
    </div>

    <div v-else-if="loadError && !r" class="flex flex-col items-start gap-2 rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
      {{ loadError }}
      <Button size="sm" variant="outline" @click="load">Reintentar</Button>
    </div>

    <template v-else-if="r">
      <!-- Encabezado y acciones -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="font-mono text-2xl font-bold text-harbor-black">{{ r.code }}</h1>
            <ReceptionsStatusPill :status="r.status" :label="r.statusLabel" />
          </div>
          <p class="mt-0.5 text-sm text-harbor-black/60">
            CTO <span class="font-mono font-semibold text-harbor-black">{{ r.contractNumber }}</span>
            · {{ r.tenantName }} · {{ r.unitName }} {{ r.apartment }}, {{ r.city }}
          </p>
          <p class="text-xs text-harbor-black/40">
            Creada {{ formatDateTime(r.createdAt) }}<template v-if="r.createdByName"> por {{ r.createdByName }}</template>
            <template v-if="r.closedAt"> · cerrada {{ formatDateTime(r.closedAt) }}</template>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" :disabled="loading" aria-label="Actualizar" title="Actualizar" @click="load">
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': loading }" />
          </Button>
          <Button
            v-if="canIssuePre(r.status)"
            variant="outline"
            size="sm"
            :disabled="!hasCharges"
            :title="hasCharges ? undefined : 'Agrega al menos un cobro'"
            @click="startAction({ type: 'issue', kind: 'pre_liquidacion' })"
          >
            <FileClock class="h-4 w-4" /> Emitir pre-liquidación
          </Button>
          <Button
            v-if="canIssueFinal(r.status)"
            size="sm"
            :disabled="!hasCharges"
            :title="hasCharges ? undefined : 'Agrega al menos un cobro'"
            @click="startAction({ type: 'issue', kind: 'liquidacion_final' })"
          >
            <FileCheck2 class="h-4 w-4" /> Emitir liquidación definitiva
          </Button>
          <Button v-if="canClose(r.status)" variant="outline" size="sm" @click="startAction({ type: 'close' })">
            <CheckCircle2 class="h-4 w-4" /> Cerrar
          </Button>
          <Button v-if="open" variant="ghost" size="sm" class="text-harbor-error hover:text-harbor-error" @click="startAction({ type: 'cancel' })">
            <Ban class="h-4 w-4" /> Cancelar
          </Button>
        </div>
      </div>

      <!-- Avisos -->
      <div v-if="pageError" class="rounded-xl border border-harbor-error/30 bg-harbor-error/5 px-4 py-3 text-sm text-harbor-error" role="alert">
        {{ pageError }}
      </div>

      <div
        v-if="justIssuedStatement"
        class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-harbor-blue/40 bg-harbor-blue/10 px-4 py-3"
      >
        <p class="flex items-center gap-2 text-sm text-harbor-black">
          <CheckCircle2 class="h-4 w-4 text-harbor-blue-dark" />
          Se emitió la <span class="font-bold">{{ statementLabel(justIssuedStatement.kind, justIssuedStatement.version).toLowerCase() }}</span>.
        </p>
        <div class="flex gap-2">
          <Button size="sm" @click="statementsRef?.download(justIssuedStatement, 'pdf')">Descargar PDF</Button>
          <Button size="sm" variant="ghost" @click="justIssued = null">Cerrar aviso</Button>
        </div>
      </div>

      <div
        v-if="r.hasUnissuedChanges && open"
        class="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        role="status"
      >
        <AlertCircle class="h-4 w-4 shrink-0" />
        <span><span class="font-bold">Hay cambios sin emitir.</span> El último documento emitido no los incluye: emite otra versión si debe salir con ellos.</span>
      </div>

      <div
        v-if="!open"
        class="flex items-center gap-2 rounded-xl border border-harbor-gray bg-harbor-surface-gray/40 px-4 py-3 text-sm text-harbor-black/70"
      >
        <Lock class="h-4 w-4 shrink-0" />
        <span v-if="r.status === 'cerrada'">Recepción cerrada: solo se pueden cambiar la referencia de Nuby y las notas.</span>
        <span v-else>Recepción cancelada: solo se pueden agregar notas.</span>
      </div>

      <div class="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <!-- Columna principal -->
        <div class="flex min-w-0 flex-col gap-4">
          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Datos del caso</h2>
              <Button v-if="open" variant="ghost" size="sm" class="h-8" @click="headerOpen = true">
                <Pencil class="h-3.5 w-3.5" /> Editar
              </Button>
            </div>
            <dl class="grid grid-cols-3 gap-x-4 gap-y-3">
              <div v-for="f in caseFields" :key="f.label" :class="f.wide ? 'col-span-2' : ''">
                <dt class="text-xs font-semibold text-harbor-black/50">{{ f.label }}</dt>
                <dd class="break-words text-sm text-harbor-black" :class="f.mono ? 'font-mono' : ''">{{ f.value }}</dd>
              </div>
            </dl>
          </section>

          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <div class="mb-3 flex items-center justify-between gap-2">
              <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
                Cobros <span class="font-medium normal-case tracking-normal">· {{ r.charges.length }}/{{ MAX_CHARGES }}</span>
              </h2>
              <Button v-if="open && hasCharges" size="sm" class="h-8" :disabled="r.charges.length >= MAX_CHARGES" @click="addCharge">
                <Plus class="h-4 w-4" /> Agregar cobro
              </Button>
            </div>
            <ReceptionsChargesTable
              :reception="r"
              :editable="open"
              :busy-id="busyChargeId"
              @add="addCharge"
              @edit="editCharge"
              @remove="c => startAction({ type: 'delete', charge: c })"
              @move="moveCharge"
            />
          </section>
        </div>

        <!-- Columna lateral -->
        <div class="flex min-w-0 flex-col gap-4">
          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Documentos emitidos</h2>
            <ReceptionsStatements ref="statementsRef" :reception="r" :highlight-id="justIssued?.statementId ?? null" />
          </section>

          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Cobro en Nuby</h2>
              <Button v-if="canEditBilling(r.status) && !billingEditing" variant="ghost" size="sm" class="h-8" @click="startBilling">
                <Pencil class="h-3.5 w-3.5" /> {{ r.billingReference ? 'Editar' : 'Agregar' }}
              </Button>
            </div>
            <form v-if="billingEditing" class="flex items-center gap-1.5" @submit.prevent="saveBilling" @keydown.esc="billingEditing = false">
              <Input v-model="billingText" maxlength="100" placeholder="NUBY-4521" class="h-9 font-mono" :disabled="billingSaving" autofocus />
              <Button type="submit" size="sm" :disabled="billingSaving">{{ billingSaving ? '…' : 'Guardar' }}</Button>
              <Button type="button" size="sm" variant="ghost" :disabled="billingSaving" @click="billingEditing = false">Cancelar</Button>
            </form>
            <p v-else-if="r.billingReference" class="font-mono text-sm font-semibold text-harbor-black">{{ r.billingReference }}</p>
            <p v-else class="text-sm text-harbor-black/50">Sin referencia. Se anota cuando el cobro quede hecho en Nuby.</p>
            <p v-if="billingError" class="mt-1 text-xs text-harbor-error">{{ billingError }}</p>
          </section>

          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <div class="mb-2 flex items-center justify-between gap-2">
              <h2 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Notas internas <span class="font-medium normal-case tracking-normal">· no se imprimen</span></h2>
              <Button v-if="!notesEditing" variant="ghost" size="sm" class="h-8" @click="startNotes">
                <Pencil class="h-3.5 w-3.5" /> Editar
              </Button>
            </div>
            <form v-if="notesEditing" class="flex flex-col gap-2" @submit.prevent="saveNotes">
              <Textarea v-model="notesText" maxlength="2000" class="min-h-[90px]" :disabled="notesSaving" />
              <div class="flex justify-end gap-1.5">
                <Button type="button" size="sm" variant="ghost" :disabled="notesSaving" @click="notesEditing = false">Cancelar</Button>
                <Button type="submit" size="sm" :disabled="notesSaving">{{ notesSaving ? 'Guardando…' : 'Guardar' }}</Button>
              </div>
            </form>
            <p v-else-if="r.notes" class="whitespace-pre-line text-sm text-harbor-black">{{ r.notes }}</p>
            <p v-else class="text-sm text-harbor-black/50">Sin notas.</p>
            <p v-if="notesError" class="mt-1 text-xs text-harbor-error">{{ notesError }}</p>
          </section>

          <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
            <h2 class="mb-3 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Bitácora</h2>
            <ReceptionsTimeline
              :reception-id="r.id"
              :events="events"
              :loading="eventsLoading"
              :error="eventsError"
              @retry="loadEvents"
              @note-added="apply"
            />
          </section>
        </div>
      </div>

      <ReceptionsHeaderDialog v-model:open="headerOpen" :reception="r" @saved="apply" />
      <ReceptionsChargeDialog v-model:open="chargeOpen" :reception-id="r.id" :charge="chargeEditing" @saved="apply" />
      <ReceptionsActionDialog
        v-if="actionDialog"
        v-model:open="actionOpen"
        :title="actionDialog.title"
        :description="actionDialog.description"
        :confirm-label="actionDialog.confirmLabel"
        :destructive="actionDialog.destructive"
        :field="actionDialog.field"
        :busy="actionBusy"
        :error="actionError"
        @confirm="confirmAction"
      >
        <ContractsNotice v-if="action?.type === 'close'" tone="info" title="Esto no termina el contrato.">
          <p>
            La terminación se registra en su ficha<template v-if="r.contractId">:
              <NuxtLink :to="`/documentos/contratos/${r.contractId}`" target="_blank" class="font-bold underline">abrir la ficha del CTO {{ r.contractNumber }}</NuxtLink></template>.
          </p>
        </ContractsNotice>
      </ReceptionsActionDialog>
    </template>
  </div>
</template>
