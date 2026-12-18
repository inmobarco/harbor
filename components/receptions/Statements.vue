<script setup lang="ts">
import { computed, reactive } from 'vue'
import { FileText, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatDateTime } from '~/lib/contracts'
import { ReceptionApiError, formatCop, statementFilename, statementLabel } from '~/lib/receptions'
import type { ReceptionDetail, ReceptionStatement } from '~/types/reception'

/**
 * Documentos emitidos, del mas reciente al mas antiguo. Cada descarga se
 * genera en el momento (unos segundos) y sale igual a como se emitio.
 */
const props = defineProps<{
  reception: ReceptionDetail
  /** Resalta el que se acaba de emitir. */
  highlightId?: number | null
}>()

const { downloadStatement } = useReceptions()

const busy = reactive<Record<string, boolean>>({})
const errors = reactive<Record<number, string>>({})

const items = computed(() => [...props.reception.statements].reverse())

function key(s: ReceptionStatement, format: 'pdf' | 'docx') {
  return `${s.id}:${format}`
}

async function download(s: ReceptionStatement, format: 'pdf' | 'docx') {
  const k = key(s, format)
  if (busy[k]) return
  busy[k] = true
  delete errors[s.id]
  try {
    const blob = await downloadStatement(props.reception.id, s.id, format)
    saveBlob(blob, statementFilename(s.kind, props.reception.code, s.version, props.reception.contractNumber, format))
  } catch (e) {
    errors[s.id] = e instanceof ReceptionApiError ? e.message : 'No se pudo descargar el documento'
  } finally {
    busy[k] = false
  }
}

defineExpose({ download })
</script>

<template>
  <div>
    <p v-if="!items.length" class="text-sm text-harbor-black/50">Aún no se ha emitido ningún documento.</p>
    <ul v-else class="flex flex-col gap-2">
      <li
        v-for="s in items"
        :key="s.id"
        class="rounded-xl border px-3 py-2.5"
        :class="s.id === highlightId ? 'border-harbor-blue bg-harbor-blue/5' : 'border-harbor-gray'"
      >
        <div class="flex items-start gap-2.5">
          <FileText class="mt-0.5 h-4 w-4 shrink-0" :class="s.kind === 'liquidacion_final' ? 'text-harbor-blue-dark' : 'text-amber-600'" />
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold text-harbor-black">{{ statementLabel(s.kind, s.version) }}</p>
            <p class="text-xs text-harbor-black/50">
              {{ formatDateTime(s.issuedAt) }}<template v-if="s.issuedByName"> · {{ s.issuedByName }}</template>
            </p>
          </div>
          <span class="whitespace-nowrap text-sm font-semibold tabular-nums text-harbor-black">{{ formatCop(s.total) }}</span>
        </div>
        <div class="mt-2 flex gap-1.5 pl-6">
          <Button size="sm" variant="outline" class="h-8" :disabled="busy[key(s, 'pdf')]" @click="download(s, 'pdf')">
            <Loader2 v-if="busy[key(s, 'pdf')]" class="h-3.5 w-3.5 animate-spin" />
            PDF
          </Button>
          <Button size="sm" variant="outline" class="h-8" :disabled="busy[key(s, 'docx')]" @click="download(s, 'docx')">
            <Loader2 v-if="busy[key(s, 'docx')]" class="h-3.5 w-3.5 animate-spin" />
            Word
          </Button>
          <span v-if="busy[key(s, 'pdf')] || busy[key(s, 'docx')]" class="self-center text-xs text-harbor-black/50" role="status">Generando…</span>
        </div>
        <p v-if="errors[s.id]" class="mt-2 pl-6 text-xs text-harbor-error" role="alert">{{ errors[s.id] }}</p>
      </li>
    </ul>
  </div>
</template>
