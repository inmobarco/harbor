<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { DialogScrollContent, Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import {
  ReceptionApiError,
  draftFromDetail,
  emptyHeaderDraft,
  headerPatch,
  validateHeader,
} from '~/lib/receptions'
import type { ReceptionDetail, ReceptionRef } from '~/types/reception'

/** Edita el encabezado: envia por PATCH solo los campos que cambiaron. */
const props = defineProps<{ open: boolean, reception: ReceptionDetail }>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'saved', detail: ReceptionDetail): void
}>()

const { update } = useReceptions()

const draft = reactive(emptyHeaderDraft())
const errors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const existing = ref<ReceptionRef | null>(null)
const saving = ref(false)

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  Object.assign(draft, draftFromDetail(props.reception))
  errors.value = {}
  formError.value = null
  existing.value = null
}, { immediate: true })

async function submit() {
  if (saving.value) return
  formError.value = null
  existing.value = null
  errors.value = validateHeader(draft)
  if (Object.keys(errors.value).length) {
    formError.value = 'Revisa los campos marcados.'
    return
  }
  const patch = headerPatch(draftFromDetail(props.reception), draft)
  if (!Object.keys(patch).length) {
    emit('update:open', false)
    return
  }
  // Otro CTO: el contrato vinculado de la precarga ya no corresponde
  if ('contract_number' in patch && props.reception.contractId !== null) patch.contract_id = null

  saving.value = true
  try {
    emit('saved', await update(props.reception.id, patch))
    emit('update:open', false)
  } catch (e) {
    if (e instanceof ReceptionApiError) {
      errors.value = e.fieldErrors
      formError.value = e.message
      existing.value = e.existing
    } else {
      formError.value = 'No se pudo guardar el cambio'
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog :open="open" @update:open="v => !saving && emit('update:open', v)">
    <DialogScrollContent class="sm:max-w-[760px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">Editar datos del caso</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          Los cambios quedan en la bitácora. Los documentos ya emitidos no cambian: emite otra versión.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <ReceptionsHeaderFields :draft="draft" :errors="errors" :disabled="saving" id-prefix="rh" />

        <div v-if="formError" class="rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">
          {{ formError }}
          <NuxtLink v-if="existing" :to="`/recepciones/${existing.id}`" class="ml-1 font-bold underline" @click="emit('update:open', false)">
            Abrir {{ existing.code }}
          </NuxtLink>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="saving" @click="emit('update:open', false)">Cancelar</Button>
          <Button type="submit" :disabled="saving">
            <Loader2 v-if="saving" class="h-4 w-4 animate-spin" />
            Guardar cambios
          </Button>
        </DialogFooter>
      </form>
    </DialogScrollContent>
  </Dialog>
</template>
