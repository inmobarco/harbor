<script setup lang="ts">
import { computed, ref } from 'vue'
import { Link2, Loader2 } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatDateOnly, unitLabel } from '~/lib/contracts'
import type { OverviewLease, OverviewOwner } from '~/types/contract'

/**
 * Los dos contratos ya existen con el mismo numero, sin conectar. Si son de
 * inmuebles distintos, primero se elige el correcto: el otro pasa a ese.
 */
const props = defineProps<{ lease: OverviewLease, owner: OverviewOwner }>()

const { linkOwner, updateGeneral } = useContracts()
const { busy, error, run } = useContractAction()

const sides = computed(() => [
  { key: 'lease' as const, title: 'Arrendatario', contract: props.lease },
  { key: 'owner' as const, title: 'Propietario', contract: props.owner },
])
/** Queda igualado si al conectar solo fallo el segundo paso. */
const fixed = ref(false)
const different = computed(() => !fixed.value && props.lease.propertyId !== props.owner.propertyId)
/** Lado que tiene el inmueble correcto. */
const correct = ref<'lease' | 'owner' | null>(null)

async function connect() {
  const done = await run(async () => {
    if (different.value) {
      const right = correct.value === 'lease' ? props.lease : props.owner
      const wrong = correct.value === 'lease' ? props.owner : props.lease
      await updateGeneral(wrong.id, { property_id: right.propertyId })
      fixed.value = true
    }
    return linkOwner(props.lease.id, props.owner.id)
  })
  if (done) await navigateTo(`/documentos/contratos/${props.lease.id}`)
}
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
    <h2 class="text-base font-bold text-harbor-black">Los dos contratos ya existen, sin conectar</h2>
    <p class="mt-0.5 text-sm text-harbor-black/60">
      {{ different ? 'Son de inmuebles distintos. Elige cuál tiene el inmueble correcto: el otro contrato pasará a ese inmueble.' : 'Tienen el mismo número y el mismo inmueble. Conéctalos en vez de crear otro.' }}
    </p>
    <div class="mt-4 grid grid-cols-2 gap-3">
      <component
        :is="different ? 'label' : 'div'"
        v-for="s in sides"
        :key="s.key"
        class="rounded-lg border p-4 text-sm"
        :class="[different ? 'cursor-pointer' : '', different && correct === s.key ? 'border-harbor-blue-dark bg-harbor-blue/10' : 'border-harbor-gray']"
      >
        <span class="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
          {{ s.title }}
          <input v-if="different" v-model="correct" type="radio" name="correct-property" :value="s.key" :disabled="busy" class="h-4 w-4 accent-harbor-blue-dark" :aria-label="`El inmueble correcto es el del ${s.title.toLowerCase()}`">
        </span>
        <span class="mt-1 block font-mono font-bold text-harbor-black">CTO {{ s.contract.cto }}</span>
        <span class="block text-harbor-black">{{ unitLabel(s.contract) }}</span>
        <span class="block text-xs text-harbor-black/50">{{ s.contract.address ?? '—' }} · desde {{ formatDateOnly(s.contract.startDate) }}</span>
      </component>
    </div>
    <ContractsNotice v-if="error" class="mt-3" tone="error" :title="error" />
    <div class="mt-4 flex justify-end gap-2">
      <slot />
      <Button :disabled="busy || (different && !correct)" @click="connect">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" /><Link2 v-else class="h-4 w-4" /> Conectar
      </Button>
    </div>
  </section>
</template>
