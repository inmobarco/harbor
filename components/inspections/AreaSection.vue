<script setup lang="ts">
import { computed } from 'vue'
import { areaPhotoGroups } from '~/lib/inspections'
import { itemName, shotSlotLabel } from '~/lib/inspectionChecklist'
import { isDefect } from '~/types/inspection'
import type { InspectionArea } from '~/types/inspection'

const props = defineProps<{
  area: InspectionArea
  /** Solo los elementos en Regular o Malo, sin panoramicas ni fotos generales. */
  onlyDefects: boolean
  brokenIds: Set<string>
}>()

const emit = defineEmits<{ open: [mediaId: string]; imageError: [mediaId: string] }>()

const groups = computed(() => areaPhotoGroups(props.area))

const defects = computed(() => props.area.items.filter(i => isDefect(i.condition)).length)

const visibleItems = computed(() =>
  props.onlyDefects ? props.area.items.filter(i => isDefect(i.condition)) : props.area.items
)

/** "Habitación 2" cuando el asesor no le puso otro nombre y el tipo ya lo dice. */
const typeHint = computed(() => {
  const { areaTypeName, displayName } = props.area
  return areaTypeName && areaTypeName !== displayName && !displayName.startsWith(areaTypeName) ? areaTypeName : null
})
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white">
    <header class="flex flex-wrap items-center justify-between gap-2 border-b border-harbor-gray/70 px-4 py-2.5">
      <div class="flex items-center gap-2">
        <h3 class="font-bold text-harbor-black">{{ area.displayName }}</h3>
        <span v-if="typeHint" class="text-xs text-harbor-black/50">{{ typeHint }}</span>
      </div>
      <div class="flex items-center gap-2 text-xs text-harbor-black/50">
        <span v-if="defects" class="rounded-full bg-harbor-warning/15 px-2 py-0.5 font-bold text-amber-700">
          {{ defects }} {{ defects === 1 ? 'novedad' : 'novedades' }}
        </span>
        <span>{{ area.media.length }} {{ area.media.length === 1 ? 'foto' : 'fotos' }}</span>
      </div>
    </header>

    <div class="flex flex-col gap-4 px-4 py-3">
      <p v-if="area.notes && !onlyDefects" class="whitespace-pre-line rounded-lg bg-harbor-neutral-white px-3 py-2 text-sm text-harbor-black/80">
        {{ area.notes }}
      </p>

      <!-- Tomas guiadas -->
      <div v-if="groups.panos.length && !onlyDefects" class="flex flex-wrap gap-3">
        <InspectionsPhotoThumb
          v-for="m in groups.panos"
          :key="m.id"
          :media="m"
          :caption="shotSlotLabel(m.shotSlot!)"
          :broken="brokenIds.has(m.id)"
          @open="id => emit('open', id)"
          @error="id => emit('imageError', id)"
        />
      </div>

      <!-- Elementos -->
      <ul v-if="visibleItems.length" class="divide-y divide-harbor-gray/60">
        <li v-for="item in visibleItems" :key="item.id" class="flex flex-col gap-2 py-2.5 first:pt-0 last:pb-0">
          <div class="flex items-start gap-3">
            <InspectionsConditionPill :condition="item.condition" class="mt-0.5" />
            <div class="min-w-0 flex-1">
              <p class="text-sm font-semibold text-harbor-black">{{ itemName(area.areaType, item.itemSlug) }}</p>
              <p v-if="item.notes" class="whitespace-pre-line text-sm text-harbor-black/70">{{ item.notes }}</p>
            </div>
          </div>
          <div v-if="groups.byItem.get(item.id)?.length" class="flex flex-wrap gap-2 pl-[4.75rem]">
            <InspectionsPhotoThumb
              v-for="m in groups.byItem.get(item.id)"
              :key="m.id"
              :media="m"
              :broken="brokenIds.has(m.id)"
              @open="id => emit('open', id)"
              @error="id => emit('imageError', id)"
            />
          </div>
        </li>
      </ul>
      <p v-else-if="area.items.length === 0 && !onlyDefects" class="text-sm italic text-harbor-black/40">
        Sección sin elementos.
      </p>

      <!-- Fotos generales -->
      <div v-if="groups.general.length && !onlyDefects">
        <p class="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">Fotos generales</p>
        <div class="flex flex-wrap gap-2">
          <InspectionsPhotoThumb
            v-for="m in groups.general"
            :key="m.id"
            :media="m"
            :caption="m.caption ?? undefined"
            :broken="brokenIds.has(m.id)"
            @open="id => emit('open', id)"
            @error="id => emit('imageError', id)"
          />
        </div>
      </div>
    </div>
  </section>
</template>
