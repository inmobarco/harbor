<script setup lang="ts">
import { computed } from 'vue'
import { Building2, Mail, Pencil, Phone, User } from 'lucide-vue-next'
import { formatDocument, formatPct, personName } from '~/lib/contracts'
import type { ContractPersonFull } from '~/types/contract'

/**
 * Tercero en la ficha. Se edita aparte (editable + evento edit). Trae datos personales: no
 * se guarda ni se escribe en consola.
 */
const props = defineProps<{
  person: ContractPersonFull
  role: string
  /** Nombre del representante legal, si esta en la misma ficha. */
  legalRepresentative?: string | null
  /** La retencion solo aplica a los propietarios. */
  showWithholding?: boolean
  editable?: boolean
}>()
const emit = defineEmits<{ (e: 'edit'): void }>()

const legal = computed(() => props.person.kind === 'legal')
</script>

<template>
  <article class="rounded-lg border border-harbor-gray/70 p-4">
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <p class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ role }}</p>
        <p class="mt-0.5 flex items-center gap-1.5 font-semibold text-harbor-black">
          <Building2 v-if="legal" class="h-4 w-4 shrink-0 text-harbor-black/40" />
          <User v-else class="h-4 w-4 shrink-0 text-harbor-black/40" />
          <span class="truncate">{{ personName(person) }}</span>
        </p>
        <p class="font-mono text-xs text-harbor-black/60">
          {{ formatDocument(person.idType, person.idNumber, person.idCheckDigit) }}<span v-if="!legal && person.idIssuePlace" class="font-sans"> · expedida en {{ person.idIssuePlace }}</span>
        </p>
      </div>
      <span v-if="!person.isActive" class="shrink-0 rounded-full bg-harbor-surface-gray px-2 py-0.5 text-xs font-semibold text-harbor-black/60">Inactivo</span>
      <button v-if="editable" type="button" class="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-harbor-blue-dark hover:underline" :aria-label="`Editar a ${personName(person)}`" @click="emit('edit')">
        <Pencil class="h-3 w-3" /> Editar
      </button>
    </div>

    <dl class="mt-3 space-y-1 text-sm">
      <div class="flex items-center gap-2">
        <Phone class="h-3.5 w-3.5 shrink-0 text-harbor-black/40" />
        <dt class="sr-only">Celular</dt>
        <dd class="font-mono" :class="person.phone ? 'text-harbor-black' : 'text-harbor-black/40'">{{ person.phone ?? 'Sin celular' }}</dd>
      </div>
      <div class="flex items-center gap-2">
        <Mail class="h-3.5 w-3.5 shrink-0 text-harbor-black/40" />
        <dt class="sr-only">Correo</dt>
        <dd class="truncate" :class="person.email ? 'text-harbor-black' : 'text-harbor-black/40'">{{ person.email ?? 'Sin correo' }}</dd>
      </div>
      <div v-if="person.address || person.city" class="flex gap-2 text-harbor-black/70">
        <dt class="shrink-0 text-harbor-black/40">Notificación</dt>
        <dd>{{ [person.address, person.city].filter(Boolean).join(', ') }}</dd>
      </div>
      <div v-if="person.emergencyContactName || person.emergencyContactPhone" class="flex gap-2 text-harbor-black/70">
        <dt class="shrink-0 text-harbor-black/40">Emergencia</dt>
        <dd>
          {{ person.emergencyContactName ?? '' }}
          <span v-if="person.emergencyContactPhone" class="font-mono">{{ person.emergencyContactPhone }}</span>
        </dd>
      </div>
      <div v-if="legal && person.legalRepresentativeId" class="flex gap-2 text-harbor-black/70">
        <dt class="shrink-0 text-harbor-black/40">Representante legal</dt>
        <dd>{{ legalRepresentative ?? `Tercero #${person.legalRepresentativeId}` }}</dd>
      </div>
      <div v-if="showWithholding" class="flex gap-2 text-harbor-black/70">
        <dt class="shrink-0 text-harbor-black/40">Retención</dt>
        <dd>{{ formatPct(person.withholdingPct) }}</dd>
      </div>
      <div v-if="person.notes" class="flex gap-2 text-harbor-black/70">
        <dt class="shrink-0 text-harbor-black/40">Notas</dt>
        <dd class="whitespace-pre-line">{{ person.notes }}</dd>
      </div>
    </dl>
  </article>
</template>
