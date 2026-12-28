<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import { Loader2, Pencil, Search } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import { ContractApiError, textOrDash, unitLabel } from '~/lib/contracts'
import type { PropertyRecord } from '~/types/contract'

// Inmuebles de los contratos. Corregir uno cambia todos los contratos que lo usan.

definePageMeta({ layout: 'default' })

const LIMIT = 50
const { searchProperties } = useContractRecords()

const q = ref('')
const items = ref<PropertyRecord[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
let controller: AbortController | null = null

async function search() {
  controller?.abort()
  const ctrl = new AbortController()
  controller = ctrl
  loading.value = true
  error.value = null
  try {
    const found = await searchProperties(q.value, LIMIT, ctrl.signal)
    if (!ctrl.signal.aborted) items.value = found
  } catch (e) {
    if (!ctrl.signal.aborted) error.value = e instanceof ContractApiError ? e.message : 'No se pudieron buscar los inmuebles'
  } finally {
    if (!ctrl.signal.aborted) loading.value = false
  }
}
onMounted(search)
watchDebounced(q, search, { debounce: 300 })
onBeforeUnmount(() => controller?.abort())

const editing = ref<PropertyRecord | null>(null)
const editOpen = ref(false)
function edit(p: PropertyRecord) {
  editing.value = p
  editOpen.value = true
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div>
      <p class="text-xs font-semibold uppercase tracking-wide text-harbor-black/40">Documentos</p>
      <h1 class="text-2xl font-bold text-harbor-black">Inmuebles</h1>
      <p class="mt-0.5 text-sm text-harbor-black/50">Los de los contratos. Corregir uno cambia todos los contratos que lo usan.</p>
    </div>

    <div class="relative max-w-lg">
      <Search class="absolute left-3 top-3 h-4 w-4 text-harbor-black/40" />
      <Input v-model="q" class="pl-9 pr-9" placeholder="Conjunto, apartamento o CTO: fidelena 2308" maxlength="100" autocomplete="off" aria-label="Buscar inmueble" @keydown.enter="search" />
      <Loader2 v-if="loading" class="absolute right-3 top-3 h-4 w-4 animate-spin text-harbor-black/40" />
    </div>
    <ContractsNotice v-if="error" tone="error" :title="error">
      <button type="button" class="font-bold underline" @click="search">Reintentar</button>
    </ContractsNotice>

    <div class="overflow-x-auto rounded-xl border border-harbor-gray bg-harbor-pure-white">
      <table class="w-full text-sm">
        <thead class="border-b border-harbor-gray bg-harbor-surface-gray/50 text-left text-[11px] font-bold uppercase tracking-wide text-harbor-black/50">
          <tr>
            <th class="px-4 py-3">Inmueble</th>
            <th class="px-4 py-3">Dirección</th>
            <th class="px-4 py-3">Tipo</th>
            <th class="px-4 py-3">Contratos</th>
            <th class="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          <tr v-if="!items.length"><td colspan="5" class="px-4 py-10 text-center text-harbor-black/50">{{ loading ? 'Buscando…' : 'Ningún inmueble coincide.' }}</td></tr>
          <tr v-for="p in items" :key="p.id" class="border-b border-harbor-gray/60 last:border-0">
            <td class="px-4 py-3 font-semibold text-harbor-black">{{ unitLabel(p) }}</td>
            <td class="px-4 py-3">{{ [p.address, p.city].filter(Boolean).join(', ') || '—' }}</td>
            <td class="px-4 py-3">{{ textOrDash(p.propertyTypeName) }}</td>
            <td class="px-4 py-3">
              <NuxtLink v-for="c in p.contracts" :key="c.id" :to="`/documentos/contratos/${c.id}`" class="mr-3 inline-block hover:underline">
                <span class="font-mono font-semibold text-harbor-blue-dark">{{ c.cto }}</span>
                <span class="ml-1 text-xs text-harbor-black/50">{{ c.side === 'owner' ? 'propietario' : 'arrendatario' }}</span>
              </NuxtLink>
              <span v-if="!p.contracts.length" class="text-harbor-black/50">Sin contratos</span>
            </td>
            <td class="px-4 py-3 text-right"><Button variant="ghost" size="sm" @click="edit(p)"><Pencil class="h-4 w-4" /> Corregir</Button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="items.length === LIMIT" class="text-xs text-harbor-black/50">Se muestran los primeros {{ LIMIT }}. Escribe más para afinar.</p>

    <ContractsPropertyDialog v-model:open="editOpen" :property="editing" @saved="search" />
  </div>
</template>
