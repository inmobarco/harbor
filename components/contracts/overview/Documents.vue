<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Download, FileCog, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatDateTime } from '~/lib/contracts'
import type { ContractSide, LeaseDocumentsResult, OverviewLease, OverviewOwner } from '~/types/contract'

/**
 * Documentos de un lado: descargar los ultimos o generar otros. El
 * arrendatario lleva contrato y carta; el propietario, solo el contrato.
 */
const props = defineProps<{ contract: OverviewLease | OverviewOwner, side: ContractSide }>()
const emit = defineEmits<{ (e: 'changed'): void }>()

const { generateDocuments, getDocuments } = useContracts()
const { busy, error, failure, run } = useContractAction()
const generated = ref<LeaseDocumentsResult | null>(null)
const lastOpen = ref(false)
// Si se edito algo despues de generar, los enlaces ya no reflejan lo guardado
watch(() => props.contract.updatedAt, () => { generated.value = null })
watch(() => props.contract.id, () => { generated.value = null })

const owner = computed(() => props.side === 'owner')
const renewed = computed(() => props.contract.renewals.some(r => !r.cancelledAt))

async function generate() {
  generated.value = null
  const done = await run(() => generateDocuments(props.contract.id))
  if (!done) return
  generated.value = done
  emit('changed')
}

async function refresh() {
  const current = generated.value
  const fresh = current && await run(() => getDocuments(current.contractId))
  if (fresh) generated.value = { ...fresh, warnings: current.warnings }
}
</script>

<template>
  <ContractsOverviewSection title="Documentos">
    <template #actions>
      <Button v-if="contract.latestGeneration" variant="outline" size="sm" :disabled="busy" @click="lastOpen = true">
        <Download class="h-4 w-4" /> Descargar los últimos
      </Button>
      <Button variant="outline" size="sm" :disabled="busy" @click="generate">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" /><FileCog v-else class="h-4 w-4" /> Generar documentos
      </Button>
    </template>
    <p class="text-sm text-harbor-black/70">
      <template v-if="busy">{{ owner ? 'Preparando el contrato de administración' : 'Preparando contrato y carta' }} en Word y PDF. Puede tardar unos segundos…</template>
      <template v-else-if="contract.latestGeneration">Última generación: {{ formatDateTime(contract.latestGeneration.createdAt) }}</template>
      <template v-else>Este contrato aún no tiene documentos generados.</template>
    </p>
    <p v-if="owner" class="mt-1 text-xs text-harbor-black/50">Si falta el celular, el correo, la expedición o la dirección de alguien, no se imprime; no impide generar.</p>
    <p v-if="renewed" class="mt-1 text-xs text-harbor-black/50">
      {{ owner ? 'Se imprimen el canon y la fecha de fin que se firmaron, no los de la renovación.' : 'Se imprimen el inicio y el plazo originales, no los de la renovación.' }}
    </p>
    <ContractsNotice v-if="error" class="mt-3" tone="error" :title="error" :items="failure?.missing" />
    <template v-if="generated">
      <ContractsNotice v-if="generated.warnings.length" class="mt-3" tone="warning" :items="generated.warnings" />
      <ContractsDocumentLinks class="mt-3" :documents="generated.documents" :side="side" @expired="refresh" />
    </template>
    <ContractsDocumentsDialog v-model:open="lastOpen" :contract-id="contract.id" :cto="contract.cto" :side="side" />
  </ContractsOverviewSection>
</template>
