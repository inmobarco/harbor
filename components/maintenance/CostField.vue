<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Pencil } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { formatCostInput, parseCost } from '~/lib/maintenanceCreate'
import { formatCop } from '~/lib/maintenanceView'

/** Costo en pesos enteros, editable en linea. Vaciar el campo borra el valor. */
const props = defineProps<{
  label: string
  value: number | null
  editable?: boolean
  saving?: boolean
}>()

const emit = defineEmits<{ save: [value: number | null] }>()

const editing = ref(false)
const text = ref('')
const error = ref<string | null>(null)
const inputWrap = ref<HTMLElement | null>(null)

async function start() {
  text.value = formatCostInput(props.value)
  error.value = null
  editing.value = true
  await nextTick()
  inputWrap.value?.querySelector('input')?.focus()
}

function save() {
  const n = parseCost(text.value)
  if (Number.isNaN(n)) {
    error.value = 'En pesos, sin decimales'
    return
  }
  const next = n ?? null
  if (next === props.value) {
    editing.value = false
    return
  }
  emit('save', next)
}

// El valor guardado llega por props: cerrar la edicion
watch(() => props.value, () => { editing.value = false })
</script>

<template>
  <div>
    <dt class="text-xs font-semibold text-harbor-black/50">{{ label }}</dt>
    <dd v-if="!editing" class="flex items-center gap-1.5">
      <span class="font-semibold tabular-nums" :class="value === null ? 'text-harbor-black/40' : 'text-harbor-black'">
        {{ value === null ? 'Sin definir' : formatCop(value) }}
      </span>
      <button
        v-if="editable"
        type="button"
        class="grid h-6 w-6 place-items-center rounded-md text-harbor-black/40 hover:bg-harbor-surface-gray hover:text-harbor-black"
        :aria-label="`Editar ${label.toLowerCase()}`"
        @click="start"
      >
        <Pencil class="h-3.5 w-3.5" />
      </button>
    </dd>
    <dd v-else>
      <form class="mt-0.5 flex items-center gap-1.5" @submit.prevent="save" @keydown.esc.stop="editing = false">
        <div ref="inputWrap" class="relative flex-1">
          <span class="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-harbor-black/40">$</span>
          <Input v-model="text" inputmode="numeric" placeholder="0" class="h-8 pl-6 text-sm tabular-nums" :disabled="saving" />
        </div>
        <Button type="submit" size="sm" class="h-8" :disabled="saving">{{ saving ? '...' : 'Guardar' }}</Button>
        <Button type="button" size="sm" variant="ghost" class="h-8 px-2" :disabled="saving" @click="editing = false">Cancelar</Button>
      </form>
      <p v-if="error" class="mt-1 text-xs text-harbor-error">{{ error }}</p>
    </dd>
  </div>
</template>
