<script setup lang="ts">
import { Ban } from 'lucide-vue-next'
import { Button } from '~/components/ui/button'
import { formatCop, formatDateOnly, formatDateTime, formatPeriod } from '~/lib/contracts'
import type { OwnerPayout, PaymentHold } from '~/types/contract'

/** Franja "No pagar", junto al ultimo giro pagado. */
defineProps<{ hold: PaymentHold, lastPayout: OwnerPayout | null }>()
const emit = defineEmits<{ (e: 'edit' | 'release'): void }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-4 rounded-xl border-2 border-harbor-error/50 bg-harbor-error/10 px-5 py-4" role="alert">
    <Ban class="h-8 w-8 shrink-0 text-harbor-error" />
    <div class="min-w-0 flex-1">
      <p class="text-base font-bold text-harbor-error">No pagar al propietario</p>
      <p class="whitespace-pre-line text-sm text-harbor-black">{{ hold.reason }}</p>
      <p class="mt-1 text-xs text-harbor-black/60">
        Desde {{ formatDateTime(hold.placedAt) }}<template v-if="hold.placedByName"> · {{ hold.placedByName }}</template>.
        <template v-if="lastPayout">
          Último giro pagado: {{ formatPeriod(lastPayout.period) }}<template v-if="lastPayout.paidAmount !== null">, {{ formatCop(lastPayout.paidAmount) }}</template><template v-if="lastPayout.paidOn"> el {{ formatDateOnly(lastPayout.paidOn) }}</template>.
        </template>
        <template v-else>No hay giros pagados registrados.</template>
      </p>
    </div>
    <div class="flex gap-2">
      <Button variant="outline" size="sm" @click="emit('edit')">Corregir motivo</Button>
      <Button size="sm" @click="emit('release')">Quitar</Button>
    </div>
  </div>
</template>
