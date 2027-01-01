<script setup lang="ts">
import { computed } from 'vue'
import { useNow } from '@vueuse/core'
import { Download, FileText } from 'lucide-vue-next'
import { documentKindLabel } from '~/lib/contracts'
import type { ContractSide, LeaseDocument } from '~/types/contract'

/**
 * Las descargas de una generacion (4 del arrendatario, 2 del propietario). Las URL son firmadas y vencen a los
 * 15 minutos: al vencer se tachan y el padre ofrece pedirlas de nuevo.
 * No se guardan ni se comparten: cualquiera con el enlace descarga el archivo.
 */
const props = defineProps<{ documents: LeaseDocument[], side?: ContractSide }>()
const emit = defineEmits<{ (e: 'expired'): void }>()

const now = useNow({ interval: 15_000 })

function isExpired(iso: string | null): boolean {
  if (!iso) return false
  const t = new Date(iso).getTime()
  return !Number.isNaN(t) && now.value.getTime() >= t
}

const anyExpired = computed(() => props.documents.some(d => isExpired(d.urlExpiresAt)))

const expiresLabel = computed(() => {
  const iso = props.documents.find(d => d.urlExpiresAt)?.urlExpiresAt
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })
})

</script>

<template>
  <div>
    <ul class="space-y-2">
      <li
        v-for="doc in documents"
        :key="`${doc.kind}-${doc.format}`"
        class="flex items-center gap-3 rounded-xl border border-harbor-gray bg-harbor-pure-white px-4 py-3"
      >
        <FileText class="h-5 w-5 shrink-0" :class="doc.format === 'pdf' ? 'text-red-600' : 'text-harbor-blue-dark'" />
        <div class="min-w-0 flex-1">
          <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
            {{ documentKindLabel(doc.kind, side) }} · {{ doc.format.toUpperCase() }}
          </p>
          <a
            v-if="!isExpired(doc.urlExpiresAt)"
            :href="doc.url"
            target="_blank"
            rel="noopener noreferrer"
            referrerpolicy="no-referrer"
            class="block truncate font-mono text-sm font-semibold text-harbor-blue-dark hover:underline"
          >{{ doc.filename }}</a>
          <span v-else class="block truncate font-mono text-sm text-harbor-black/40 line-through">{{ doc.filename }}</span>
        </div>
        <a
          v-if="!isExpired(doc.urlExpiresAt)"
          :href="doc.url"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-harbor-black/60 hover:bg-harbor-surface-gray"
          :aria-label="`Descargar ${doc.filename}`"
        >
          <Download class="h-4 w-4" />
        </a>
      </li>
    </ul>

    <p class="mt-3 text-xs text-harbor-black/50">
      <template v-if="anyExpired">
        Los enlaces vencieron.
        <button type="button" class="font-bold text-harbor-blue-dark underline" @click="emit('expired')">Pedirlos de nuevo</button>
      </template>
      <template v-else-if="expiresLabel">
        Los enlaces vencen a las {{ expiresLabel }}. No los compartas: cualquiera con el enlace descarga el archivo.
      </template>
    </p>
  </div>
</template>
