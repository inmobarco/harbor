<script setup lang="ts">
import { Lock } from 'lucide-vue-next'
import { unitLabel } from '~/lib/contracts'
import type { ContractOverview, PropertyRecord } from '~/types/contract'

/** Numero e inmueble bloqueados: salen del contrato que se completa. */
defineProps<{
  contract: NonNullable<ContractOverview['lease'] | ContractOverview['owner']>
  property: PropertyRecord
  /** "del arrendatario" o "del propietario". */
  source: string
}>()
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-surface-gray/40 p-5">
    <h2 class="mb-3 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">
      <Lock class="h-3.5 w-3.5" /> Número e inmueble {{ source }}
    </h2>
    <dl class="grid grid-cols-4 gap-x-6 gap-y-3 text-sm">
      <div>
        <dt class="text-xs text-harbor-black/50">Número de contrato</dt>
        <dd class="font-mono font-bold text-harbor-black">{{ contract.contractNumber }}</dd>
      </div>
      <div>
        <dt class="text-xs text-harbor-black/50">Inmueble</dt>
        <dd class="text-harbor-black">{{ unitLabel(property) }}</dd>
      </div>
      <div class="col-span-2">
        <dt class="text-xs text-harbor-black/50">Dirección</dt>
        <dd class="text-harbor-black">{{ [property.address, property.city].filter(Boolean).join(', ') || '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-harbor-black/50">Parqueadero</dt>
        <dd class="font-mono text-harbor-black">{{ property.parking ?? '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-harbor-black/50">Cuarto útil</dt>
        <dd class="font-mono text-harbor-black">{{ property.storageRoom ?? '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-harbor-black/50">Tipo</dt>
        <dd class="text-harbor-black">{{ property.propertyTypeName ?? '—' }}</dd>
      </div>
      <div>
        <dt class="text-xs text-harbor-black/50">Contrato EPM</dt>
        <dd class="font-mono text-harbor-black">{{ property.epmContractNumber ?? '—' }}</dd>
      </div>
    </dl>
    <p class="mt-3 text-xs text-harbor-black/50">No se cambian aquí. Si el inmueble está mal, corrígelo primero en su ficha.</p>
  </section>
</template>
