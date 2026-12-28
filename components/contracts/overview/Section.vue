<script setup lang="ts">
/** Tarjeta de la ficha: titulo, etiquetas y acciones a la derecha. */
defineProps<{ title: string }>()
</script>

<template>
  <section class="rounded-xl border border-harbor-gray bg-harbor-pure-white p-5">
    <div class="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-[11px] font-bold uppercase tracking-wide text-harbor-black/40">{{ title }}</h3>
        <slot name="badges" />
      </div>
      <div class="flex flex-wrap gap-2"><slot name="actions" /></div>
    </div>
    <slot />
  </section>
</template>
