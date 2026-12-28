<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-vue-next'

/** Aviso en la pagina o en un dialogo: mensaje y, si hay, una lista. */
const props = defineProps<{
  tone?: 'error' | 'warning' | 'success' | 'info'
  title?: string | null
  items?: string[]
}>()

const STYLES = {
  error: { box: 'border-harbor-error/30 bg-harbor-error/5 text-harbor-error', icon: XCircle },
  warning: { box: 'border-amber-300 bg-amber-50 text-amber-800', icon: AlertTriangle },
  success: { box: 'border-emerald-300 bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
  info: { box: 'border-harbor-blue/40 bg-harbor-blue/10 text-harbor-black/80', icon: Info },
}
const style = computed(() => STYLES[props.tone ?? 'info'])
</script>

<template>
  <div class="flex gap-2 rounded-lg border px-3 py-2 text-sm" :class="style.box" :role="tone === 'error' ? 'alert' : 'status'">
    <component :is="style.icon" class="mt-0.5 h-4 w-4 shrink-0" />
    <div class="min-w-0 flex-1">
      <p v-if="title" class="font-semibold">{{ title }}</p>
      <ul v-if="items?.length" class="space-y-0.5" :class="items.length > 1 ? 'list-disc pl-4' : ''">
        <li v-for="(item, i) in items" :key="i">{{ item }}</li>
      </ul>
      <slot />
    </div>
  </div>
</template>
