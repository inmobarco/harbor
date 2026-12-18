import { ROUTE_MANAGE_ROLES } from '~/types/route'
import { MAINTENANCE_VIEW_ROLES } from '~/types/maintenance'
import { NUBY_ROLES } from '~/types/nuby'
import { INSPECTION_ROLES } from '~/types/inspection'
import { CONTRACT_ROLES } from '~/types/contract'
import { RECEPTION_ROLES } from '~/types/reception'

/** Rutas que exigen un rol especifico ademas de la sesion. */
const ROLE_RESTRICTED: Record<string, readonly string[]> = {
  '/rutero': ROUTE_MANAGE_ROLES,
  '/rutero/gestionar': ROUTE_MANAGE_ROLES,
  '/mantenimiento': MAINTENANCE_VIEW_ROLES,
  '/inventarios': INSPECTION_ROLES,
}

/** Secciones completas restringidas: el prefijo cubre todas sus subrutas. */
const ROLE_RESTRICTED_PREFIXES: Record<string, readonly string[]> = {
  '/nuby': NUBY_ROLES,
  '/documentos': CONTRACT_ROLES,
  '/recepciones': RECEPTION_ROLES,
}

function allowedRolesFor(path: string): readonly string[] | undefined {
  if (ROLE_RESTRICTED[path]) return ROLE_RESTRICTED[path]
  const prefix = Object.keys(ROLE_RESTRICTED_PREFIXES)
    .find(p => path === p || path.startsWith(`${p}/`))
  return prefix ? ROLE_RESTRICTED_PREFIXES[prefix] : undefined
}

export default defineNuxtRouteMiddleware((to) => {
  const auth = useAuthStore()

  if (!auth.isAuthenticated && to.path !== '/login') {
    return navigateTo('/login')
  }

  const allowedRoles = allowedRolesFor(to.path)
  if (allowedRoles && !allowedRoles.includes(auth.user?.role ?? '')) {
    return navigateTo('/')
  }
})
