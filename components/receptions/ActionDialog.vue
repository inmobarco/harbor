<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'

/**
 * Confirmacion de una accion (emitir, cerrar, cancelar, borrar) con un campo
 * de texto opcional u obligatorio. El padre hace la llamada en `confirm` y
 * cierra el dialogo; si falla, pasa el mensaje por `error`.
 */
const props = defineProps<{
  open: boolean
  title: string
  description?: string
  confirmLabel: string
  destructive?: boolean
  busy?: boolean
  error?: string | null
  field?: {
    label: string
    required?: boolean
    multiline?: boolean
    maxlength: number
    placeholder?: string
    initial?: string
  }
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm', value: string | null): void
}>()

const text = ref('')
const touched = ref(false)

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  text.value = props.field?.initial ?? ''
  touched.value = false
}, { immediate: true })

const missing = computed(() => !!props.field?.required && !text.value.trim())

function submit() {
  if (props.busy) return
  touched.value = true
  if (missing.value) return
  emit('confirm', props.field ? (text.value.trim() || null) : null)
}
</script>

<template>
  <Dialog :open="open" @update:open="v => !busy && emit('update:open', v)">
    <DialogContent class="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">{{ title }}</DialogTitle>
        <DialogDescription v-if="description" class="text-sm text-harbor-black/60">{{ description }}</DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <slot />

        <div v-if="field" class="space-y-1.5">
          <Label for="action-field" class="text-xs font-semibold text-harbor-black/70">
            {{ field.label }}<span v-if="field.required"> *</span><span v-else class="font-medium text-harbor-black/40"> · opcional</span>
          </Label>
          <Textarea
            v-if="field.multiline"
            id="action-field"
            v-model="text"
            :maxlength="field.maxlength"
            :placeholder="field.placeholder"
            :disabled="busy"
            class="min-h-[80px]"
            :class="touched && missing ? 'border-harbor-error' : ''"
          />
          <Input
            v-else
            id="action-field"
            v-model="text"
            :maxlength="field.maxlength"
            :placeholder="field.placeholder"
            :disabled="busy"
            autocomplete="off"
            :class="touched && missing ? 'border-harbor-error' : ''"
          />
          <p v-if="touched && missing" class="text-xs text-harbor-error">Obligatorio</p>
        </div>

        <p v-if="error" class="rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">{{ error }}</p>

        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="busy" @click="emit('update:open', false)">Volver</Button>
          <Button type="submit" :variant="destructive ? 'destructive' : 'default'" :disabled="busy">
            <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
            {{ confirmLabel }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
