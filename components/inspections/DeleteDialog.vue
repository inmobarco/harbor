<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LoaderCircle, Trash2, TriangleAlert } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '~/components/ui/dialog'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { referenceLine } from '~/lib/inspections'
import { DELETE_REASON_MAX, DELETE_REASON_MIN, inspectionStatusLabel } from '~/types/inspection'
import type { InspectionDeleteResult } from '~/types/inspection'

const props = defineProps<{
  /** Inventario a eliminar: la fila o el detalle. */
  target: {
    id: string
    propertyLabel: string
    propertyReference: string | null
    unitLabel: string | null
    status: string
    totalMedia: number
  } | null
  /** El PDF existe (o esta en proceso): tambien se borra. */
  hasPdf: boolean
}>()

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ deleted: [result: InspectionDeleteResult] }>()

const { deleteInspection } = useInspections()

const reason = ref('')
const confirmed = ref(false)
const touched = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)

watch(open, (isOpen) => {
  if (!isOpen) return
  reason.value = ''
  confirmed.value = false
  touched.value = false
  error.value = null
})

/** La API cuenta el motivo con los espacios repetidos colapsados. */
const normalizedReason = computed(() => reason.value.split(/\s+/).filter(Boolean).join(' '))
const reasonTooShort = computed(() => normalizedReason.value.length < DELETE_REASON_MIN)

async function submit() {
  if (busy.value || !props.target) return
  touched.value = true
  if (reasonTooShort.value || !confirmed.value) return
  busy.value = true
  error.value = null
  try {
    const result = await deleteInspection(props.target.id, normalizedReason.value)
    emit('deleted', result)
    open.value = false
  } catch (err: any) {
    error.value = err?.message || 'No se pudo eliminar el inventario'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="v => { if (!busy) open = v }">
    <DialogContent class="sm:max-w-[540px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">Eliminar inventario</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          Para duplicados, pruebas, errores o un inmueble que salió de la empresa.
        </DialogDescription>
      </DialogHeader>

      <form v-if="target" class="flex flex-col gap-4" @submit.prevent="submit">
        <div class="rounded-lg border border-harbor-gray bg-harbor-neutral-white px-3 py-2">
          <p class="font-bold text-harbor-black">{{ target.propertyLabel || 'Sin inmueble' }}</p>
          <p class="font-mono text-xs text-harbor-black/50">
            {{ referenceLine(target) || 'Sin referencia' }} · {{ inspectionStatusLabel(target.status) }}
          </p>
        </div>

        <div class="flex items-start gap-2 rounded-lg border border-harbor-error/30 bg-harbor-error/5 px-3 py-2 text-sm text-harbor-black/80">
          <TriangleAlert class="mt-0.5 h-4 w-4 shrink-0 text-harbor-error" />
          <p>
            <strong class="text-harbor-error">No se puede deshacer.</strong>
            Se borran {{ target.totalMedia }} {{ target.totalMedia === 1 ? 'foto' : 'fotos' }}<template v-if="hasPdf">, el PDF</template>
            y los datos de la firma. El inventario deja de aparecer en Harbor y la app del asesor deja de sincronizarlo.
            Solo queda su historial con el motivo.
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="delete-reason" class="text-xs font-semibold text-harbor-black/70">Motivo *</Label>
          <Textarea
            id="delete-reason"
            v-model="reason"
            :maxlength="DELETE_REASON_MAX"
            placeholder="Ej.: Inventario duplicado, el bueno es el del 12 de diciembre"
            :disabled="busy"
            class="min-h-[80px]"
            :class="touched && reasonTooShort ? 'border-harbor-error' : ''"
          />
          <div class="flex justify-between text-xs">
            <span :class="touched && reasonTooShort ? 'text-harbor-error' : 'text-harbor-black/40'">
              Mínimo {{ DELETE_REASON_MIN }} caracteres. Queda en el historial.
            </span>
            <span class="tabular-nums text-harbor-black/40">{{ reason.length }}/{{ DELETE_REASON_MAX }}</span>
          </div>
        </div>

        <label class="flex items-start gap-2 text-sm text-harbor-black/80">
          <input v-model="confirmed" type="checkbox" class="mt-0.5 h-4 w-4 accent-harbor-error" :disabled="busy" />
          <span>
            Entiendo que se elimina el inventario de <strong>{{ target.propertyLabel || 'este inmueble' }}</strong> y que no se puede recuperar.
          </span>
        </label>
        <p v-if="touched && !confirmed" class="-mt-2 text-xs text-harbor-error">Marca la casilla para confirmar.</p>

        <p v-if="error" class="rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">{{ error }}</p>

        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="busy" @click="open = false">Volver</Button>
          <Button type="submit" variant="destructive" :disabled="busy">
            <LoaderCircle v-if="busy" class="h-4 w-4 animate-spin" />
            <Trash2 v-else class="h-4 w-4" />
            Eliminar
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
