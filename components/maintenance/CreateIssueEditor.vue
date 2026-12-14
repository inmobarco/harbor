<script setup lang="ts">
import { computed, ref } from 'vue'
import { AlertTriangle, Film, ImagePlus, Loader2, RotateCw, Trash2, X } from 'lucide-vue-next'
import { Checkbox } from '~/components/ui/checkbox'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '~/components/ui/select'
import {
  UPLOAD_ACCEPT, expectedPriority, formatCostInput, formatSize, parseCost,
} from '~/lib/maintenanceCreate'
import type { DraftErrors, DraftIssue } from '~/lib/maintenanceCreate'
import { MAX_ATTACHMENTS_PER_ISSUE, UPLOAD_VIDEO_TYPES } from '~/types/maintenance'
import type { MaintenanceCategory } from '~/types/maintenance'

/**
 * Un dano del formulario: cada uno sera su propio ticket. Edita el objeto del
 * borrador que le pasa el panel; la subida de archivos la hace el panel.
 */
const props = defineProps<{
  issue: DraftIssue
  index: number
  categories: MaintenanceCategory[]
  errors: DraftErrors
  removable: boolean
  disabled?: boolean
}>()

const emit = defineEmits<{
  remove: []
  addFiles: [files: File[]]
  removeAttachment: [localId: string]
  retryAttachment: [localId: string]
}>()

const NO_SUBCATEGORY = 'none'

const err = (field: string) => props.errors[`issues.${props.index}.${field}`]

const category = computed(() => props.categories.find(c => c.code === props.issue.category) ?? null)
const subcategory = computed(() =>
  category.value?.subcategories.find(s => s.code === props.issue.subcategory) ?? null
)

function onCategory(value: any) {
  props.issue.category = value ? String(value) : null
  // La subcategoria pertenece a la categoria: si cambia, se vuelve a elegir
  if (!category.value?.subcategories.some(s => s.code === props.issue.subcategory)) {
    props.issue.subcategory = null
  }
}

function onSubcategory(value: any) {
  props.issue.subcategory = value === NO_SUBCATEGORY ? null : String(value)
}

const priority = computed(() =>
  expectedPriority(subcategory.value?.defaultPriority ?? null, props.issue.isHappeningNow)
)

/** Al salir del campo se muestra con separador de miles. */
function normalizeCost() {
  const n = parseCost(props.issue.estimatedCost)
  if (n !== undefined && !Number.isNaN(n)) props.issue.estimatedCost = formatCostInput(n)
}

// ─── Archivos ───────────────────────────────────────────────────────────────
const fileInput = ref<HTMLInputElement | null>(null)
const dragOver = ref(false)
const full = computed(() => props.issue.attachments.length >= MAX_ATTACHMENTS_PER_ISSUE)

function onFileInput(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.files?.length) emit('addFiles', [...input.files])
  input.value = '' // permite volver a elegir el mismo archivo
}

function onDrop(e: DragEvent) {
  dragOver.value = false
  if (props.disabled || full.value) return
  const files = [...(e.dataTransfer?.files ?? [])]
  if (files.length) emit('addFiles', files)
}

const descriptionLength = computed(() => props.issue.description.trim().length)
</script>

<template>
  <div class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h4 class="text-sm font-bold text-harbor-black">
        Daño {{ index + 1 }}
        <span class="ml-1 text-xs font-medium text-harbor-black/40">· sera su propio radicado</span>
      </h4>
      <button
        v-if="removable"
        type="button"
        class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-harbor-black/50 hover:bg-harbor-error/10 hover:text-harbor-error disabled:opacity-50"
        :disabled="disabled"
        @click="emit('remove')"
      >
        <Trash2 class="h-3.5 w-3.5" /> Quitar
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="space-y-1.5">
        <Label class="text-xs font-semibold text-harbor-black/70">Categoria *</Label>
        <Select :model-value="issue.category ?? undefined" :disabled="disabled" @update:model-value="onCategory">
          <SelectTrigger :class="err('category') ? 'border-harbor-error' : ''" aria-label="Categoria">
            <SelectValue placeholder="Elegir categoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="c in categories" :key="c.code" :value="c.code">{{ c.label }}</SelectItem>
          </SelectContent>
        </Select>
        <p v-if="err('category')" class="text-xs text-harbor-error">{{ err('category') }}</p>
      </div>

      <div class="space-y-1.5">
        <Label class="text-xs font-semibold text-harbor-black/70">Subcategoria</Label>
        <Select
          :model-value="issue.subcategory ?? (category ? NO_SUBCATEGORY : undefined)"
          :disabled="disabled || !category?.subcategories.length"
          @update:model-value="onSubcategory"
        >
          <SelectTrigger :class="err('subcategory') ? 'border-harbor-error' : ''" aria-label="Subcategoria">
            <SelectValue :placeholder="category && !category.subcategories.length ? 'No aplica' : 'Elegir subcategoria'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem :value="NO_SUBCATEGORY">Sin subcategoria</SelectItem>
            <SelectItem v-for="s in category?.subcategories ?? []" :key="s.code" :value="s.code">{{ s.label }}</SelectItem>
          </SelectContent>
        </Select>
        <p v-if="err('subcategory')" class="text-xs text-harbor-error">{{ err('subcategory') }}</p>
      </div>
    </div>

    <p
      v-if="subcategory?.showEmergencyNotice"
      class="mt-3 flex items-start gap-2 rounded-lg bg-harbor-error/10 px-3 py-2 text-xs font-semibold text-harbor-error"
    >
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" />
      Puede ser una emergencia (gas, agua o electrica). Si esta ocurriendo, marcalo y gestionalo de inmediato.
    </p>

    <div class="mt-3 space-y-1.5">
      <div class="flex items-baseline justify-between">
        <Label :for="`issue-desc-${issue.localId}`" class="text-xs font-semibold text-harbor-black/70">Descripcion del daño *</Label>
        <span class="text-[11px] tabular-nums" :class="descriptionLength > 2000 ? 'text-harbor-error' : 'text-harbor-black/40'">
          {{ descriptionLength }}/2000
        </span>
      </div>
      <Textarea
        :id="`issue-desc-${issue.localId}`"
        v-model="issue.description"
        :disabled="disabled"
        placeholder="Que se daño, donde esta y desde cuando. Ej.: Puerta de gaveta de la cocina descolgada."
        class="min-h-[84px]"
        :class="err('description') ? 'border-harbor-error' : ''"
      />
      <p v-if="err('description')" class="text-xs text-harbor-error">{{ err('description') }}</p>
    </div>

    <div class="mt-3 grid grid-cols-2 items-start gap-3">
      <div class="space-y-1.5 pt-1">
        <label class="flex cursor-pointer items-start gap-2 text-sm font-semibold text-harbor-black">
          <Checkbox v-model="issue.isHappeningNow" :disabled="disabled" class="mt-0.5" />
          <span>
            Esta ocurriendo ahora
            <span class="block text-xs font-medium text-harbor-black/50">Sube un nivel la prioridad</span>
          </span>
        </label>
        <p v-if="priority" class="flex items-center gap-1.5 text-xs text-harbor-black/60">
          Nacera con prioridad <MaintenancePriorityPill :priority="priority" />
        </p>
      </div>

      <div class="space-y-1.5">
        <Label :for="`issue-cost-${issue.localId}`" class="text-xs font-semibold text-harbor-black/70">Costo estimado (opcional)</Label>
        <div class="relative">
          <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-harbor-black/40">$</span>
          <Input
            :id="`issue-cost-${issue.localId}`"
            v-model="issue.estimatedCost"
            inputmode="numeric"
            placeholder="160.000"
            :disabled="disabled"
            class="pl-7 tabular-nums"
            :class="err('estimatedCost') ? 'border-harbor-error' : ''"
            @blur="normalizeCost"
          />
        </div>
        <p v-if="err('estimatedCost')" class="text-xs text-harbor-error">{{ err('estimatedCost') }}</p>
      </div>
    </div>

    <!-- Adjuntos -->
    <div class="mt-4">
      <p class="mb-1.5 text-xs font-semibold text-harbor-black/70">
        Fotos y videos
        <span class="font-medium text-harbor-black/40">({{ issue.attachments.length }}/{{ MAX_ATTACHMENTS_PER_ISSUE }}) · fotos hasta 12 MB, videos hasta 100 MB</span>
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
        <div
          v-for="a in issue.attachments"
          :key="a.localId"
          class="group relative aspect-square overflow-hidden rounded-lg border bg-harbor-surface-gray"
          :class="a.status === 'error' ? 'border-harbor-error' : 'border-harbor-gray'"
          :title="a.error ?? `${a.name} · ${formatSize(a.size)}`"
        >
          <img v-if="a.previewUrl" :src="a.previewUrl" :alt="a.name" class="h-full w-full object-cover" />
          <div v-else class="flex h-full flex-col items-center justify-center gap-1 px-1.5 text-center text-[10px] font-semibold text-harbor-black/60">
            <Film v-if="UPLOAD_VIDEO_TYPES.includes(a.contentType)" class="h-5 w-5" />
            <ImagePlus v-else class="h-5 w-5" />
            <span class="line-clamp-2 break-all">{{ a.name }}</span>
          </div>

          <!-- Estado de la subida -->
          <div
            v-if="a.status === 'uploading'"
            class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-harbor-black/45 text-[11px] font-bold text-white"
          >
            <Loader2 class="h-4 w-4 animate-spin" />
            {{ Math.round(a.progress * 100) }}%
            <div class="absolute inset-x-0 bottom-0 h-1 bg-white/30">
              <div class="h-full bg-harbor-blue transition-[width]" :style="{ width: `${a.progress * 100}%` }" />
            </div>
          </div>
          <button
            v-else-if="a.status === 'error'"
            type="button"
            class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-harbor-error/80 px-1 text-center text-[10px] font-bold text-white"
            :disabled="disabled"
            @click="emit('retryAttachment', a.localId)"
          >
            <RotateCw class="h-4 w-4" />
            Reintentar
          </button>

          <button
            type="button"
            class="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-harbor-black/60 text-white opacity-0 transition-opacity hover:bg-harbor-black focus:opacity-100 group-hover:opacity-100 disabled:hidden"
            :aria-label="`Quitar ${a.name}`"
            :disabled="disabled"
            @click="emit('removeAttachment', a.localId)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          v-if="!full"
          type="button"
          class="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] border-dashed px-2 text-center text-[11px] font-semibold transition-colors disabled:opacity-50"
          :class="dragOver ? 'border-harbor-blue bg-harbor-blue/10 text-harbor-blue-dark' : 'border-harbor-gray text-harbor-black/50 hover:border-harbor-blue hover:text-harbor-blue-dark'"
          :disabled="disabled"
          @click="fileInput?.click()"
          @dragover.prevent="dragOver = true"
          @dragleave="dragOver = false"
          @drop.prevent="onDrop"
        >
          <ImagePlus class="h-5 w-5" />
          Agregar o soltar aqui
        </button>
      </div>
      <input
        ref="fileInput"
        type="file"
        multiple
        :accept="UPLOAD_ACCEPT"
        class="hidden"
        @change="onFileInput"
      />
      <p v-if="err('attachments')" class="mt-1.5 text-xs text-harbor-error">{{ err('attachments') }}</p>
      <p
        v-for="a in issue.attachments.filter(x => x.status === 'error')"
        :key="`e-${a.localId}`"
        class="mt-1 text-xs text-harbor-error"
      >
        {{ a.name }}: {{ a.error }}
      </p>
    </div>
  </div>
</template>
