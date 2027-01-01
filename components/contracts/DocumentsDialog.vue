<script setup lang="ts">
import { ref, watch } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog'
import { ContractApiError } from '~/lib/contracts'
import type { ContractSide, LeaseDocumentsResult } from '~/types/contract'

/**
 * Descargas de un contrato del listado. Las URL se piden al abrir (vencen a
 * los 15 minutos) y se descartan al cerrar. Si R2 ya borro los archivos la
 * API los regenera: tarda de 2 a 5 segundos.
 */
const props = defineProps<{
  open: boolean
  contractId: number | null
  cto: string
  /** El propietario tiene solo el contrato, sin carta. */
  side?: ContractSide
}>()

const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>()

const { getDocuments } = useContracts()

const loading = ref(false)
const error = ref<string | null>(null)
const result = ref<LeaseDocumentsResult | null>(null)
let requestSeq = 0

async function load() {
  if (!props.contractId) return
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  result.value = null
  try {
    const data = await getDocuments(props.contractId)
    if (seq === requestSeq) result.value = data
  } catch (e) {
    if (seq === requestSeq) error.value = e instanceof ContractApiError ? e.message : 'No se pudieron obtener los documentos'
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(() => [props.open, props.contractId] as const, ([isOpen]) => {
  if (isOpen) {
    load()
  } else {
    // No se conservan las URL firmadas
    requestSeq++
    result.value = null
    error.value = null
    loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <Dialog :open="open" @update:open="v => emit('update:open', v)">
    <DialogContent class="sm:max-w-[600px]">
      <DialogHeader>
        <DialogTitle class="text-lg font-bold text-harbor-black">Documentos del contrato {{ cto }}</DialogTitle>
        <DialogDescription class="text-sm text-harbor-black/60">
          {{ side === 'owner' ? 'Contrato de administración de la última generación.' : 'Contrato y carta de presentación de la última elaboración.' }}
        </DialogDescription>
      </DialogHeader>

      <div v-if="loading" class="flex items-center gap-3 rounded-xl bg-harbor-surface-gray/60 px-4 py-6 text-sm text-harbor-black/60" role="status">
        <Loader2 class="h-5 w-5 animate-spin" />
        Preparando los enlaces. Si los archivos ya se habían borrado, se generan de nuevo (unos segundos)…
      </div>

      <div v-else-if="error" class="flex flex-col items-start gap-2 rounded-lg bg-harbor-error/10 px-3 py-2 text-sm text-harbor-error" role="alert">
        {{ error }}
        <Button size="sm" variant="outline" @click="load">Reintentar</Button>
      </div>

      <template v-else-if="result">
        <p v-if="result.regenerated" class="text-xs text-harbor-black/50">Los archivos se habían borrado y se generaron de nuevo con los mismos datos.</p>
        <ContractsDocumentLinks :documents="result.documents" :side="side" @expired="load" />
      </template>
    </DialogContent>
  </Dialog>
</template>
