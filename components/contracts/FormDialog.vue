<script setup lang="ts">
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '~/components/ui/dialog'

/** Dialogo con formulario: titulo, campos (slot), error y botones. No se cierra mientras guarda. */
const props = defineProps<{
  open: boolean
  title: string
  description?: string
  confirmLabel: string
  busy?: boolean
  destructive?: boolean
  disabled?: boolean
  error?: string | null
  /** Errores de campos que el formulario no muestra. */
  errorItems?: string[]
  wide?: boolean
}>()
const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'submit'): void
}>()

function submit() {
  if (!props.busy && !props.disabled) emit('submit')
}
</script>

<template>
  <Dialog :open="open" @update:open="v => !busy && emit('update:open', v)">
    <DialogContent :class="wide ? 'sm:max-w-[860px]' : 'sm:max-w-[560px]'">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">{{ title }}</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">{{ description }}</DialogDescription>
      </DialogHeader>

      <form novalidate class="flex flex-col gap-4" @submit.prevent.stop="submit">
        <fieldset :disabled="busy" class="-mx-1 flex max-h-[65vh] min-w-0 flex-col gap-4 overflow-y-auto px-1 pb-1 [&>*]:shrink-0">
          <slot />
        </fieldset>
        <ContractsNotice v-if="error" tone="error" :title="error" :items="errorItems" />
        <slot name="notice" />
        <DialogFooter>
          <Button type="button" variant="ghost" :disabled="busy" @click="emit('update:open', false)">Cancelar</Button>
          <Button type="submit" :variant="destructive ? 'destructive' : 'default'" :disabled="busy || disabled">
            <Loader2 v-if="busy" class="h-4 w-4 animate-spin" />
            {{ confirmLabel }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
