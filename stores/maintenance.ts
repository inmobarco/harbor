import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useAuthStore } from '~/stores/auth'
import {
  buildMaintenanceQuery,
  normalizeMaintenanceAttachment,
  normalizeMaintenanceEvent,
  normalizeMaintenanceRequest,
  normalizeMaintenanceRequestDetail,
  normalizeMaintenanceStaff,
} from '~/lib/maintenanceMappers'
import { withAutoAssign } from '~/lib/maintenanceView'
import { CLOSED_STATUSES, OPEN_STATUSES } from '~/types/maintenance'
import type {
  MaintenanceAttachment,
  MaintenanceEvent,
  MaintenanceFilters,
  MaintenanceRequest,
  MaintenanceRequestDetail,
  MaintenanceRequestUpdate,
  MaintenanceStaff,
  MaintenanceStatus,
} from '~/types/maintenance'

/** Tope del endpoint. El tablero trae todas las abiertas en una sola pagina. */
const OPEN_LIMIT = 500
const CLOSED_PAGE_SIZE = 50

function errorMessage(err: any, fallback: string): string {
  const detail = err?.data?.detail
  // Errores de validacion de FastAPI: [{ loc, msg, type }, ...]
  if (Array.isArray(detail)) return detail.map(d => d?.msg).filter(Boolean).join('. ') || fallback
  return (typeof detail === 'string' && detail) || err?.data?.message || err?.message || fallback
}

function emptyFilters(): MaintenanceFilters {
  return { q: '', priority: [], assignees: [], city: null, quick: null }
}

function fold(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export const useMaintenanceStore = defineStore('maintenance', () => {
  // ─── State ────────────────────────────────────────────────────────────────
  /** Solicitudes en curso (recibida → resuelta). Se filtran en el cliente. */
  const openRequests = ref<MaintenanceRequest[]>([])
  const openLoading = ref(false)
  const openError = ref<string | null>(null)
  /** Llego una pagina llena: puede haber mas abiertas de las que se muestran. */
  const openTruncated = ref(false)

  /** Cerradas y canceladas: crecen sin limite, se paginan contra el servidor. */
  const closedRequests = ref<MaintenanceRequest[]>([])
  const closedLoading = ref(false)
  const closedError = ref<string | null>(null)
  const closedHasMore = ref(false)

  /**
   * Solicitudes de un mismo envio, por submissionId. Incluye cerradas y
   * canceladas que no esten cargadas en las listas, para poder abrirlas.
   */
  const submissions = ref<Record<string, MaintenanceRequest[]>>({})

  const staff = ref<MaintenanceStaff[]>([])
  const filters = ref<MaintenanceFilters>(emptyFilters())
  /**
   * La vista por defecto ("Mias" + "Sin asignar") se aplica una sola vez por
   * sesion: si la persona cambia los filtros y vuelve a la pagina, se respetan.
   */
  const defaultViewApplied = ref(false)

  // Evita que una respuesta lenta pise a una mas reciente al cambiar filtros
  let closedSeq = 0

  // ─── Computed ─────────────────────────────────────────────────────────────
  /**
   * Cuantas solicitudes abiertas comparte cada envio. Vive en el store (y no en
   * cada tarjeta) para calcularlo una sola vez por cambio.
   */
  const openSubmissionCounts = computed(() => {
    const counts = new Map<string, number>()
    for (const r of openRequests.value) {
      if (r.submissionId) counts.set(r.submissionId, (counts.get(r.submissionId) ?? 0) + 1)
    }
    return counts
  })

  /**
   * id del usuario en sesion. Las sesiones iniciadas antes de que el login
   * devolviera el id no lo tienen: en ese caso se busca por nombre en
   * /staff/users (es el mismo nombre que arma el backend en assigned_user_name).
   */
  const myUserId = computed<number | null>(() => {
    const user = useAuthStore().user
    if (!user) return null
    if (typeof user.id === 'number') return user.id
    const myName = fold(`${user.first_name} ${user.last_name}`)
    const matches = staff.value.filter(s => fold(s.name) === myName)
    return matches.length === 1 ? matches[0].id : null
  })

  // ─── Helpers ──────────────────────────────────────────────────────────────
  function requestContext() {
    const config = useRuntimeConfig()
    const authStore = useAuthStore()
    if (!authStore.isAuthenticated) return null
    return { base: config.public.apiBaseUrl }
  }

  // ─── Actions ──────────────────────────────────────────────────────────────
  async function fetchOpen() {
    const ctx = requestContext()
    if (!ctx) {
      openError.value = 'No hay sesion activa'
      return
    }

    openLoading.value = true
    openError.value = null
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/maintenance/requests`, {
        query: buildMaintenanceQuery(OPEN_STATUSES, null, OPEN_LIMIT, 0),
      })
      openRequests.value = data.map(normalizeMaintenanceRequest)
      openTruncated.value = data.length === OPEN_LIMIT
    } catch (err: any) {
      console.error('Error cargando solicitudes de mantenimiento:', err)
      openError.value = errorMessage(err, 'Error al cargar las solicitudes de mantenimiento')
    } finally {
      openLoading.value = false
    }
  }

  /** reset: vuelve a la primera pagina (al cambiar filtros). Si no, agrega la siguiente. */
  async function fetchClosed({ reset }: { reset: boolean }) {
    const ctx = requestContext()
    if (!ctx) {
      closedError.value = 'No hay sesion activa'
      return
    }

    const seq = ++closedSeq
    const offset = reset ? 0 : closedRequests.value.length
    closedLoading.value = true
    closedError.value = null
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/maintenance/requests`, {
        query: buildMaintenanceQuery(CLOSED_STATUSES, filters.value, CLOSED_PAGE_SIZE, offset),
      })
      if (seq !== closedSeq) return
      const page = data.map(normalizeMaintenanceRequest)
      closedRequests.value = reset ? page : [...closedRequests.value, ...page]
      closedHasMore.value = data.length === CLOSED_PAGE_SIZE
    } catch (err: any) {
      if (seq !== closedSeq) return
      console.error('Error cargando solicitudes cerradas:', err)
      closedError.value = errorMessage(err, 'Error al cargar las solicitudes cerradas')
    } finally {
      if (seq === closedSeq) closedLoading.value = false
    }
  }

  /** Por ahora solo los managers reciben solicitudes. Se piden una vez por sesion. */
  async function fetchStaff() {
    if (staff.value.length) return
    const ctx = requestContext()
    if (!ctx) return
    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/users`, {
        params: { roles: 'manager' },
      })
      staff.value = data
        .filter(u => u.is_active !== false)
        .map(normalizeMaintenanceStaff)
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    } catch (err) {
      // No bloquea el tablero: solo se pierde el chip "Mias" y los colores
      console.error('Error cargando responsables de mantenimiento:', err)
    }
  }

  function setFilters(patch: Partial<MaintenanceFilters>) {
    filters.value = { ...filters.value, ...patch }
  }

  function resetFilters() {
    filters.value = emptyFilters()
  }

  /** De entrada solo lo propio y lo que nadie ha tomado. Requiere conocer el id. */
  function applyDefaultView() {
    if (defaultViewApplied.value || myUserId.value === null) return
    filters.value = { ...filters.value, assignees: [myUserId.value, 'none'] }
    defaultViewApplied.value = true
  }

  /**
   * No se cachea: las URL firmadas caducan a los 15 minutos, asi que cada
   * apertura (o renovacion) vuelve a pedirlas.
   */
  async function fetchAttachments(requestId: number): Promise<MaintenanceAttachment[]> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any[]>(
        `${ctx.base}/staff/maintenance/requests/${requestId}/attachments`,
      )
      return data.map(normalizeMaintenanceAttachment)
    } catch (err: any) {
      console.error('Error cargando adjuntos:', err)
      throw new Error(errorMessage(err, 'Error al cargar los adjuntos'))
    }
  }

  /** Detalle con datos personales: no se guarda en el store, solo lo usa el panel. */
  async function fetchDetail(requestId: number): Promise<MaintenanceRequestDetail> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any>(`${ctx.base}/staff/maintenance/requests/${requestId}`)
      return normalizeMaintenanceRequestDetail(data)
    } catch (err: any) {
      console.error('Error cargando el detalle de la solicitud:', err)
      throw new Error(errorMessage(err, 'Error al cargar el detalle de la solicitud'))
    }
  }

  /** Bitacora en orden cronologico (la mas antigua primero), como la entrega el backend. */
  async function fetchEvents(requestId: number): Promise<MaintenanceEvent[]> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/maintenance/requests/${requestId}/events`)
      return data.map(normalizeMaintenanceEvent)
    } catch (err: any) {
      console.error('Error cargando la bitacora:', err)
      throw new Error(errorMessage(err, 'Error al cargar la bitacora'))
    }
  }

  /**
   * Las listas guardan solo los campos del listado: los datos personales del
   * detalle (documento, correo, consentimiento) se quedan en el panel.
   */
  function toListRow(d: MaintenanceRequestDetail): MaintenanceRequest {
    const {
      reporterDocument, reporterEmail, categoryId, subcategoryId, description,
      availableDays, timeSlot, availabilityNotes, archivePrefix, consentAccepted,
      consentPolicyVersion, consentAcceptedAt, consentIp, consentUserAgent, rawPayload,
      createdByUserId, createdByUserName,
      ...row
    } = d
    return row
  }

  /**
   * Coloca la version que devolvio el PATCH en la lista que le corresponde.
   * Al pasar a cerrada o cancelada sale del tablero y entra a las cerradas.
   */
  function replaceRequest(updated: MaintenanceRequest) {
    const isClosed = CLOSED_STATUSES.includes(updated.status as MaintenanceStatus)
    const withoutOpen = openRequests.value.filter(r => r.id !== updated.id)
    const withoutClosed = closedRequests.value.filter(r => r.id !== updated.id)
    openRequests.value = isClosed ? withoutOpen : [updated, ...withoutOpen]
    closedRequests.value = isClosed ? [updated, ...withoutClosed] : withoutClosed

    // Mantener al dia el aviso de "mismo envio" de las demas solicitudes
    const group = updated.submissionId ? submissions.value[updated.submissionId] : undefined
    if (group && updated.submissionId) {
      submissions.value = {
        ...submissions.value,
        [updated.submissionId]: group.map(r => (r.id === updated.id ? updated : r)),
      }
    }
  }

  /** Todas las solicitudes del envio (cualquier estado), ordenadas por issue_index. */
  async function fetchSubmission(submissionId: string): Promise<MaintenanceRequest[]> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any[]>(`${ctx.base}/staff/maintenance/requests`, {
        query: { submission_id: submissionId, limit: 50 },
      })
      const rows = data.map(normalizeMaintenanceRequest)
      submissions.value = { ...submissions.value, [submissionId]: rows }
      return rows
    } catch (err: any) {
      console.error('Error cargando las solicitudes del mismo envio:', err)
      throw new Error(errorMessage(err, 'Error al cargar las solicitudes del mismo envio'))
    }
  }

  /** Busca una solicitud en todo lo cargado: tablero, cerradas y envios. */
  function findRequest(requestId: number): MaintenanceRequest | null {
    return openRequests.value.find(r => r.id === requestId)
      ?? closedRequests.value.find(r => r.id === requestId)
      ?? Object.values(submissions.value).flat().find(r => r.id === requestId)
      ?? null
  }

  /**
   * PATCH de estado, prioridad, quien paga, responsable o marca de revision.
   * El backend deja el evento en la bitacora en la misma transaccion y devuelve
   * la solicitud completa (misma forma que el detalle), que sirve para la
   * tarjeta y para el panel. Lanza el error con el mensaje del backend.
   */
  async function updateRequest(
    requestId: number,
    payload: MaintenanceRequestUpdate,
  ): Promise<MaintenanceRequestDetail> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    const current = [...openRequests.value, ...closedRequests.value].find(r => r.id === requestId)
    const body = withAutoAssign(payload, current ?? null, myUserId.value)

    try {
      const data = await apiFetch<any>(`${ctx.base}/staff/maintenance/requests/${requestId}`, {
        method: 'PATCH',
        body,
      })
      const updated = normalizeMaintenanceRequestDetail(data)
      replaceRequest(toListRow(updated))
      return updated
    } catch (err: any) {
      console.error('Error actualizando la solicitud:', err)
      throw new Error(errorMessage(err, 'No se pudo actualizar la solicitud'))
    }
  }

  /** Las notas son inmutables. Se permiten tambien en cerradas y canceladas. */
  async function addNote(requestId: number, note: string): Promise<MaintenanceEvent> {
    const ctx = requestContext()
    if (!ctx) throw new Error('No hay sesion activa')

    try {
      const data = await apiFetch<any>(`${ctx.base}/staff/maintenance/requests/${requestId}/notes`, {
        method: 'POST',
        body: { note },
      })
      return normalizeMaintenanceEvent(data)
    } catch (err: any) {
      console.error('Error agregando la nota:', err)
      throw new Error(errorMessage(err, 'No se pudo agregar la nota'))
    }
  }

  return {
    // State
    openRequests,
    openLoading,
    openError,
    openTruncated,
    closedRequests,
    closedLoading,
    closedError,
    closedHasMore,
    staff,
    filters,
    defaultViewApplied,
    submissions,
    // Computed
    openSubmissionCounts,
    myUserId,
    // Actions
    fetchOpen,
    fetchClosed,
    fetchStaff,
    setFilters,
    resetFilters,
    applyDefaultView,
    fetchAttachments,
    fetchDetail,
    fetchEvents,
    updateRequest,
    addNote,
    fetchSubmission,
    findRequest,
  }
})
