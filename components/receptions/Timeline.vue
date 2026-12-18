<script setup lang="ts">
import { computed, ref } from 'vue'
import { Activity, ArrowRight, FileText, MessageSquare, Plus, Receipt } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Textarea } from '~/components/ui/textarea'
import { formatDateTime } from '~/lib/contracts'
import { ReceptionApiError, describeEvent } from '~/lib/receptions'
import type { ReceptionDetail, ReceptionEvent } from '~/types/reception'

/** Bitacora de la recepcion, de la mas reciente a la mas antigua, con notas a mano. */
const props = defineProps<{
  receptionId: number
  events: ReceptionEvent[]
  loading?: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  (e: 'retry'): void
  (e: 'noteAdded', detail: ReceptionDetail): void
}>()

const { update } = useReceptions()

const note = ref('')
const sending = ref(false)
const noteError = ref<string | null>(null)

async function submitNote() {
  const text = note.value.trim()
  if (!text || sending.value) return
  sending.value = true
  noteError.value = null
  try {
    emit('noteAdded', await update(props.receptionId, { note: text }))
    note.value = ''
  } catch (e) {
    noteError.value = e instanceof ReceptionApiError ? e.message : 'No se pudo agregar la nota'
  } finally {
    sending.value = false
  }
}

const STYLES: Record<string, { icon: any, cls: string }> = {
  cambio_estado: { icon: ArrowRight, cls: 'bg-harbor-blue/15 text-harbor-blue-dark' },
  emision: { icon: FileText, cls: 'bg-harbor-blue/15 text-harbor-blue-dark' },
  nota: { icon: MessageSquare, cls: 'bg-harbor-purple/10 text-harbor-purple' },
  creada: { icon: Plus, cls: 'bg-harbor-success/15 text-emerald-700' },
  cobro_agregado: { icon: Receipt, cls: 'bg-harbor-surface-gray text-harbor-black/60' },
  cobro_modificado: { icon: Receipt, cls: 'bg-harbor-surface-gray text-harbor-black/60' },
  cobro_eliminado: { icon: Receipt, cls: 'bg-harbor-surface-gray text-harbor-black/60' },
}
const DEFAULT_STYLE = { icon: Activity, cls: 'bg-harbor-surface-gray text-harbor-black/60' }

const items = computed(() =>
  [...props.events].reverse().map(e => ({ ...e, d: describeEvent(e), style: STYLES[e.eventType] ?? DEFAULT_STYLE })),
)
</script>

<template>
  <div class="flex flex-col gap-4">
    <form class="flex flex-col gap-2" @submit.prevent="submitNote">
      <Textarea
        v-model="note"
        maxlength="2000"
        placeholder="Agrega una nota a la bitácora…"
        class="min-h-[64px]"
        @keydown.ctrl.enter.prevent="submitNote"
        @keydown.meta.enter.prevent="submitNote"
      />
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs text-harbor-black/40">No se imprime ni se puede borrar</span>
        <Button type="submit" size="sm" :disabled="sending || !note.trim()">
          {{ sending ? 'Guardando…' : 'Agregar nota' }}
        </Button>
      </div>
      <p v-if="noteError" class="text-xs text-harbor-error">{{ noteError }}</p>
    </form>

    <p v-if="loading && !events.length" class="text-sm text-harbor-black/50">Cargando bitácora…</p>
    <div v-else-if="error" class="flex items-center gap-3 text-sm">
      <p class="text-harbor-error">{{ error }}</p>
      <button type="button" class="font-bold text-harbor-blue-dark hover:underline" @click="emit('retry')">Reintentar</button>
    </div>
    <p v-else-if="!events.length" class="text-sm text-harbor-black/50">Aún no hay eventos.</p>

    <ol v-else class="flex flex-col">
      <li v-for="(e, i) in items" :key="e.id" class="relative grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 pb-4">
        <span v-if="i < items.length - 1" class="absolute bottom-0 left-[13px] top-7 w-0.5 bg-harbor-gray/60" aria-hidden="true" />
        <span class="grid h-7 w-7 place-items-center rounded-full" :class="e.style.cls">
          <component :is="e.style.icon" class="h-3.5 w-3.5" />
        </span>
        <div class="min-w-0">
          <p class="text-xs text-harbor-black/50">
            <span class="font-bold text-harbor-black">{{ e.actorName || 'Sistema' }}</span>
            {{ e.d.title }}
          </p>
          <time :datetime="e.createdAt" class="text-[11px] text-harbor-black/40">{{ formatDateTime(e.createdAt) }}</time>

          <div v-if="e.eventType === 'cambio_estado' && e.toStatus" class="mt-1 flex flex-wrap items-center gap-1.5">
            <ReceptionsStatusPill v-if="e.fromStatus" :status="e.fromStatus" />
            <ArrowRight v-if="e.fromStatus" class="h-3.5 w-3.5 text-harbor-black/40" />
            <ReceptionsStatusPill :status="e.toStatus" />
          </div>
          <p v-for="(line, j) in e.d.lines" :key="j" class="mt-0.5 break-words text-sm text-harbor-black">{{ line }}</p>
          <p
            v-if="e.note"
            class="mt-1 whitespace-pre-line rounded-lg border border-harbor-gray/60 bg-harbor-neutral-white px-2.5 py-2 text-sm text-harbor-black"
          >{{ e.note }}</p>
        </div>
      </li>
    </ol>
  </div>
</template>
