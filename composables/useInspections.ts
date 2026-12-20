import { computed } from 'vue'
import { INSPECTIONS_PAGE_SIZE, useInspectionsStore } from '~/stores/inspections'

/** Inventarios de inspeccion (solo lectura) desde la API propia. */
export function useInspections() {
  const store = useInspectionsStore()

  /**
   * Asesores del filtro: los de /staff/users mas los que aparezcan en la
   * pagina cargada, por si alguno tiene un rol que no se pidio.
   */
  const advisorOptions = computed(() => {
    const byId = new Map(store.advisors.map(a => [a.id, a.name]))
    for (const r of store.items) {
      if (r.advisor && !byId.has(r.advisor.id)) byId.set(r.advisor.id, r.advisor.name ?? `Usuario ${r.advisor.id}`)
    }
    return [...byId.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  })

  /**
   * Pide URL frescas del PDF y lo abre (view) o lo descarga (download).
   * La pestana se abre antes de la peticion: abrirla despues de un await la
   * bloquea el navegador como ventana emergente.
   */
  async function openPdf(reportId: string, mode: 'view' | 'download') {
    const tab = mode === 'view' ? window.open('about:blank', '_blank') : null
    try {
      const link = await store.fetchPdf(reportId)
      if (!link.url || !link.downloadUrl) {
        throw new Error(link.status === 'failed'
          ? 'El PDF no se pudo generar.'
          : 'El PDF todavía se está generando. Intenta en unos minutos.')
      }
      if (tab) {
        tab.opener = null
        tab.location.href = link.url
      } else {
        // download_url trae Content-Disposition: attachment, asi Harbor no se
        // cierra. Tambien es la salida si el navegador bloqueo la pestana.
        window.location.href = link.downloadUrl
      }
    } catch (err) {
      tab?.close()
      throw err
    }
  }

  return {
    // State
    items: computed(() => store.items),
    total: computed(() => store.total),
    offset: computed(() => store.offset),
    pageSize: INSPECTIONS_PAGE_SIZE,
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    loadedAt: computed(() => store.loadedAt),
    filters: computed(() => store.filters),
    advisorOptions,
    // Actions
    fetchList: store.fetchList,
    setFilters: store.setFilters,
    resetFilters: store.resetFilters,
    fetchAdvisors: store.fetchAdvisors,
    fetchDetail: store.fetchDetail,
    fetchPdf: store.fetchPdf,
    retryPdf: store.retryPdf,
    syncPdfStatus: store.syncPdfStatus,
    deleteInspection: store.deleteInspection,
    openPdf,
  }
}
