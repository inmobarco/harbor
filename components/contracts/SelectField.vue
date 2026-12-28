<script setup lang="ts">
import { computed } from 'vue'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import type { SelectOption } from '~/types/contract'

/** Lista desplegable con etiqueta y error. emptyLabel agrega la opcion de dejarlo sin valor. */
const props = defineProps<{
  modelValue: string
  label: string
  options: SelectOption[]
  placeholder?: string
  emptyLabel?: string
  /** Nombre de un valor guardado que ya no esta en la lista (p. ej. un asesor inactivo). */
  currentLabel?: string | null
  required?: boolean
  error?: string | null
  hint?: string | null
  disabled?: boolean
}>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

/** El componente no acepta un valor vacio como opcion. */
const NONE = '__none__'

const items = computed<SelectOption[]>(() => {
  const missing = props.modelValue && !props.options.some(o => o.value === props.modelValue)
  return [
    ...(props.emptyLabel ? [{ value: NONE, label: props.emptyLabel }] : []),
    ...(missing ? [{ value: props.modelValue, label: props.currentLabel ?? 'Valor guardado' }] : []),
    ...props.options,
  ]
})
const value = computed(() => props.modelValue || (props.emptyLabel ? NONE : ''))
/** El componente no refresca el texto si las opciones llegan despues del valor. */
const selectedLabel = computed(() => items.value.find(o => o.value === value.value)?.label)
</script>

<template>
  <ContractsField :label="label" :required="required" :error="error" :hint="hint">
    <Select :model-value="value" :disabled="disabled" @update:model-value="v => emit('update:modelValue', v === NONE ? '' : String(v ?? ''))">
      <SelectTrigger :class="error ? 'border-harbor-error' : ''" :aria-label="label">
        <SelectValue :placeholder="placeholder ?? 'Elegir'">{{ selectedLabel ?? placeholder ?? 'Elegir' }}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem v-for="o in items" :key="o.value" :value="o.value">{{ o.label }}</SelectItem>
      </SelectContent>
    </Select>
  </ContractsField>
</template>
