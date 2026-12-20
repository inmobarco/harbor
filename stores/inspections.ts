import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useAuthStore } from '~/stores/auth'
import {
  buildInspectionQuery,
  inspectionErrorMessage,
  normalizeInspectionDetail,
  normalizeInspectionPdfLink,
  normalizeInspectionSummary,
} from '~/lib/inspections'
import type {
  InspectionDeleteResult, InspectionDetail, InspectionFilters, InspectionPdfLink, InspectionSummary,
} from '~/types/inspection'

export const INSPECTIONS_PAGE_SIZE = 50

function emptyFilters(): InspectionFilters {
  return { status: [], advisorId: null, q: '', pdfStatus: [], from: '', to: '' }
}

export const useInspectionsStore = defineStore('inspections', () => {
  // ─── State ────────────────────────────────────────────────────────────────
  /** Pagina actual del listado. Filtros y paginacion los aplica el servidor. */
  const items = ref<InspectionSummary[]>([])
  /** Todo lo que cumple los filtros, no solo la pagina. */
  const total = ref(0)
  const offset = ref(0)
  const loading = ref(false)
  const error = ref<string | null>(null)
  const loadedAt = ref(0)
  const filters = ref<InspectionFilters>(emptyFilters())

  /** Asesores para el filtro (de /staff/users). */
  const advisors = ref<{ id: number; name: string }[]>([])

  // Evita que una respuesta lenta pise a una mas reciente al cambiar filtros
  let listSeq = 0

  function baseUrl(): string | null {
    if (!useAuthStore().isAuthenticated) return null
    return useRuntimeConfig().public.apiBaseUrl as string
  }

  // ─── Actions ──────────────────────────────────────────────────────────────
  async function fetchList(page: { offset?: number } = {}) {
    const base = baseUrl()
    if (!base) {
      error.value = 'No hay sesión activa'
      return
    }

    const seq = ++listSeq
    const nextOffset = page.offset ?? offset.value
    loading.value = true
    error.value = null
    try {
      const data = await apiFetch<{ total: number; items: any[] }>(`${base}/staff/inspections`, {
        query: buildInspectionQuery(filters.value, INSPECTIONS_PAGE_SIZE, nextOffset),
      })
      if (seq !== listSeq) return
      items.value = (data.items ?? []).map(normalizeInspectionSummary)
      total.value = data.total ?? items.value.length
      offset.value = nextOffset
      loadedAt.value = Date.now()
    } catch (err: any) {
      if (seq !== listSeq) return
      console.error('Error cargando inventarios:', err)
      error.value = inspectionErrorMessage(err, 'Error al cargar los inventarios')
    } finally {
      if (seq === listSeq) loading.value = false
    }
  }

  /** Cambiar filtros vuelve a la primera pagina. */
  function setFilters(patch: Partial<InspectionFilters>) {
    filters.value = { ...filters.value, ...patch }
    offset.value = 0
  }

  function resetFilters() {
    filters.value = emptyFilters()
    offset.value = 0
  }

  /** No es critico: si falla, el filtro usa los asesores de la pagina cargada. */
  async function fetchAdvisors() {
    if (advisors.value.length) return
    const base = baseUrl()
    if (!base) return
    try {
      const users = await apiFetch<any[]>(`${base}/staff/users`, {
        params: { roles: 'sales_agent,listing_agent,admin,manager' },
      })
      advisors.value = users
        .filter(u => u.is_active !== false)
        .map(u => ({ id: u.id as number, name: `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || `Usuario ${u.id}` }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    } catch (err) {
      console.warn('No se pudo cargar la lista de asesores:', err)
    }
  }

  /**
   * No se cachea: las URL de las fotos vencen a los 15 minutos, asi que cada
   * apertura (o renovacion) vuelve a pedir el detalle.
   */
  async function fetchDetail(reportId: string): Promise<InspectionDetail> {
    const base = baseUrl()
    if (!base) throw new Error('No hay sesión activa')
    try {
      const data = await apiFetch<any>(`${base}/staff/inspections/${encodeURIComponent(reportId)}`)
      return normalizeInspectionDetail(data)
    } catch (err: any) {
      console.error('Error cargando el inventario:', err)
      throw new Error(inspectionErrorMessage(err, 'Error al cargar el inventario'))
    }
  }

  /**
   * Estado del PDF y, si esta listo, sus URL (vencen a los 15 min: se piden
   * al usarlas). 409 si no se ha entregado o es anterior a la firma.
   */
  async function fetchPdf(reportId: string): Promise<InspectionPdfLink> {
    const base = baseUrl()
    if (!base) throw new Error('No hay sesión activa')
    try {
      const data = await apiFetch<any>(`${base}/staff/inspections/${encodeURIComponent(reportId)}/pdf`)
      const link = normalizeInspectionPdfLink(data)
      syncPdfStatus(reportId, link.status)
      return link
    } catch (err: any) {
      console.error('Error consultando el PDF del inventario:', err)
      throw new Error(inspectionErrorMessage(err, 'No se pudo consultar el PDF'))
    }
  }

  /** Vuelve a poner en cola un PDF fallido. Responde con el nuevo estado (pending). */
  async function retryPdf(reportId: string): Promise<string> {
    const base = baseUrl()
    if (!base) throw new Error('No hay sesión activa')
    try {
      const data = await apiFetch<any>(
        `${base}/staff/inspections/${encodeURIComponent(reportId)}/pdf/retry`,
        { method: 'POST' },
      )
      const status = typeof data?.pdf_status === 'string' ? data.pdf_status : 'pending'
      syncPdfStatus(reportId, status)
      return status
    } catch (err: any) {
      console.error('Error reintentando el PDF del inventario:', err)
      throw new Error(inspectionErrorMessage(err, 'No se pudo reintentar el PDF'))
    }
  }

  /**
   * Elimina el inventario: borra fotos, firma y PDF de R2 y lo saca del
   * listado. No se deshace. Quien llama recarga la pagina (cambia el total).
   */
  async function deleteInspection(reportId: string, reason: string): Promise<InspectionDeleteResult> {
    const base = baseUrl()
    if (!base) throw new Error('No hay sesión activa')
    try {
      const data = await apiFetch<any>(
        `${base}/staff/inspections/${encodeURIComponent(reportId)}/delete`,
        { method: 'POST', body: { reason } },
      )
      return {
        reportId: String(data?.report_id ?? reportId),
        deletedAt: typeof data?.deleted_at === 'string' ? data.deleted_at : null,
        r2Objects: typeof data?.r2_objects === 'number' ? data.r2_objects : 0,
      }
    } catch (err: any) {
      console.error('Error eliminando el inventario:', err)
      throw new Error(inspectionErrorMessage(err, 'No se pudo eliminar el inventario'))
    }
  }

  /** Mantiene al dia la etiqueta del listado cuando el panel ve un estado nuevo. */
  function syncPdfStatus(reportId: string, pdfStatus: string | null) {
    const row = items.value.find(r => r.id === reportId)
    if (row && row.pdfStatus !== pdfStatus) {
      items.value = items.value.map(r => (r.id === reportId ? { ...r, pdfStatus } : r))
    }
  }

  return {
    items,
    total,
    offset,
    loading,
    error,
    loadedAt,
    filters,
    advisors,
    fetchList,
    setFilters,
    resetFilters,
    fetchAdvisors,
    fetchDetail,
    fetchPdf,
    retryPdf,
    syncPdfStatus,
    deleteInspection,
  }
})
