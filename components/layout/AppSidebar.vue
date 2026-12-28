<script setup lang="ts">
import {
  Building2,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  Route as RouteIcon,
  Wrench,
} from 'lucide-vue-next'
import type { Component } from 'vue'
import { ROUTE_MANAGE_ROLES } from '~/types/route'
import { MAINTENANCE_VIEW_ROLES } from '~/types/maintenance'
import { NUBY_ROLES } from '~/types/nuby'
import { INSPECTION_ROLES } from '~/types/inspection'
import { CONTRACT_ROLES } from '~/types/contract'
import { RECEPTION_ROLES } from '~/types/reception'

const authStore = useAuthStore()
const { logout } = useAuth()
const { open, toggle } = useSidebar()
const route = useRoute()

interface NavLink {
  label: string
  to: string
}

interface NavSection extends NavLink {
  icon: Component
  roles?: readonly string[]
  /** Subsecciones: se pliegan bajo la entrada principal. */
  children?: NavLink[]
}

const allSections: NavSection[] = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/' },
  {
    label: 'Propiedades',
    icon: Building2,
    to: '/propiedades',
    children: [{ label: 'Inactivas', to: '/propiedades?status=inactive' }],
  },
  { label: 'Agenda', icon: Calendar, to: '/agenda' },
  {
    label: 'Rutero',
    icon: RouteIcon,
    to: '/rutero',
    roles: ROUTE_MANAGE_ROLES,
    children: [{ label: 'Gestionar rutas', to: '/rutero/gestionar' }],
  },
  { label: 'Mantenimiento', icon: Wrench, to: '/mantenimiento', roles: MAINTENANCE_VIEW_ROLES },
  { label: 'Inventarios', icon: ClipboardList, to: '/inventarios', roles: INSPECTION_ROLES },
  // /nuby redirige a la primera subseccion (pages/nuby/index.vue)
  {
    label: 'Nuby',
    icon: Landmark,
    to: '/nuby',
    roles: NUBY_ROLES,
    children: [{ label: 'Contratos', to: '/nuby/contratos' }],
  },
  // /documentos redirige al listado (pages/documentos/index.vue)
  {
    label: 'Documentos',
    icon: FileText,
    to: '/documentos',
    roles: CONTRACT_ROLES,
    children: [
      { label: 'Contratos elaborados', to: '/documentos/contratos' },
      { label: 'Elaborar contrato', to: '/documentos/elaborar-contrato' },
      { label: 'Terceros', to: '/documentos/terceros' },
      { label: 'Inmuebles', to: '/documentos/inmuebles' },
      { label: 'IPC', to: '/documentos/ipc' },
    ],
  },
  // Entregas: recepcion de inmueble (pre-liquidacion y liquidacion definitiva)
  {
    label: 'Recepciones',
    icon: ClipboardCheck,
    to: '/recepciones',
    roles: RECEPTION_ROLES,
    children: [{ label: 'Nueva recepción', to: '/recepciones/nueva' }],
  },
]

const sections = computed(() =>
  allSections.filter(section => !section.roles || section.roles.includes(authStore.user?.role ?? ''))
)

/** Seccion a la que pertenece la ruta actual, incluidas sus subrutas (fichas, detalles). */
const currentSection = computed(() =>
  allSections.find(({ to }) => route.path === to || (to !== '/' && route.path.startsWith(`${to}/`)))?.to ?? null
)

// Solo una seccion desplegada a la vez, para que el menu quepa en pantallas bajas.
// Al navegar se despliega la seccion de la pagina actual.
const expanded = ref<string | null>(null)
watch(currentSection, (section) => { expanded.value = section }, { immediate: true })

function toggleSection(section: NavSection) {
  expanded.value = expanded.value === section.to ? null : section.to
}

function submenuId(section: NavSection) {
  return `nav-sub-${section.to.slice(1)}`
}

/** Con la seccion plegada, la entrada principal marca que la pagina actual esta dentro. */
function isSectionActive(section: NavSection) {
  return isActive(section) || (currentSection.value === section.to && expanded.value !== section.to)
}

function isActive(item: NavLink) {
  if (item.to === '/propiedades') return route.path === '/propiedades' && !route.query.status
  if (item.to.includes('?status=inactive')) return route.path === '/propiedades' && route.query.status === 'inactive'
  // El detalle de una recepcion marca la entrada principal
  if (item.to === '/recepciones') return route.path === '/recepciones' || /^\/recepciones\/\d+$/.test(route.path)
  if (item.to === '/documentos/contratos') return route.path === '/documentos/contratos' || /^\/documentos\/contratos\/\d+$/.test(route.path)
  return route.path === item.to
}
</script>

<template>
  <!-- inert al cerrarse: fuera de pantalla no debe recibir foco ni clics -->
  <aside
    id="app-sidebar"
    class="w-64 bg-harbor-black text-white h-screen flex flex-col fixed top-0 left-0 z-40 transition-transform duration-200 motion-reduce:transition-none"
    :class="open ? 'translate-x-0' : '-translate-x-full'"
    :inert="!open"
    aria-label="Menu principal"
  >
    <!-- Logo -->
    <div class="px-4 py-4 border-b border-white/10 flex items-center gap-3">
      <button
        type="button"
        class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-harbor-gray hover:bg-white/10 hover:text-white transition-colors"
        aria-label="Ocultar menu"
        aria-controls="app-sidebar"
        :aria-expanded="open"
        title="Ocultar menu"
        @click="toggle"
      >
        <PanelLeftClose class="h-5 w-5" />
      </button>
      <img src="/isotipo.png" alt="Inmobarco" class="h-9 w-auto shrink-0" />
      <div>
        <h1 class="text-xl font-bold text-harbor-blue">Harbor</h1>
        <p class="text-xs text-harbor-gray mt-0.5">by Inmobarco</p>
      </div>
    </div>

    <!-- Navigation: min-h-0 + overflow para que se desplace si no cabe -->
    <nav class="sidebar-nav flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
      <div v-for="section in sections" :key="section.to">
        <div
          class="flex items-center rounded-lg text-sm font-medium transition-colors"
          :class="isSectionActive(section) ? 'bg-harbor-blue/20 text-harbor-blue' : 'text-harbor-gray hover:text-white hover:bg-white/10'"
        >
          <NuxtLink
            :to="section.to"
            class="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2.5"
            @click="expanded = section.to"
          >
            <component :is="section.icon" class="h-4 w-4 shrink-0" aria-hidden="true" />
            <span class="truncate">{{ section.label }}</span>
          </NuxtLink>
          <button
            v-if="section.children"
            type="button"
            class="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-md hover:bg-white/10 transition-colors"
            :aria-label="`${expanded === section.to ? 'Plegar' : 'Desplegar'} ${section.label}`"
            :aria-expanded="expanded === section.to"
            :aria-controls="submenuId(section)"
            @click="toggleSection(section)"
          >
            <ChevronDown
              class="h-4 w-4 transition-transform duration-200 motion-reduce:transition-none"
              :class="expanded === section.to ? 'rotate-180' : ''"
            />
          </button>
        </div>

        <div
          v-if="section.children"
          v-show="expanded === section.to"
          :id="submenuId(section)"
          class="ml-5 mt-1 space-y-0.5 border-l border-white/10 pl-2"
        >
          <NuxtLink
            v-for="child in section.children"
            :key="child.to"
            :to="child.to"
            class="block rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
            :class="isActive(child) ? 'bg-harbor-blue/20 text-harbor-blue' : 'text-harbor-gray hover:text-white hover:bg-white/10'"
          >
            {{ child.label }}
          </NuxtLink>
        </div>
      </div>
    </nav>

    <!-- Cerrar sesión -->
    <div class="p-3 border-t border-white/10">
      <button
        @click="logout"
        class="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-harbor-gray hover:text-white hover:bg-white/10 transition-colors"
      >
        <LogOut class="h-4 w-4 shrink-0" aria-hidden="true" />
        Cerrar sesión
      </button>
    </div>
  </aside>
</template>

<style scoped>
/* Barra de desplazamiento discreta sobre el fondo oscuro */
.sidebar-nav {
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 0.2) transparent;
}
</style>
