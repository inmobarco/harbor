<script setup lang="ts">
import { Label } from '~/components/ui/label'

/** Etiqueta, campo (slot) y error o ayuda debajo. */
defineProps<{
  label: string
  for?: string
  required?: boolean
  error?: string | null
  hint?: string | null
}>()
</script>

<template>
  <div class="space-y-1.5">
    <Label :for="$props.for" class="text-xs font-semibold text-harbor-black/70">
      {{ label }}<template v-if="required"> *</template>
      <slot name="label" />
    </Label>
    <slot />
    <p v-if="error" class="text-xs text-harbor-error">{{ error }}</p>
    <p v-else-if="hint" class="text-xs text-harbor-black/50">{{ hint }}</p>
  </div>
</template>
