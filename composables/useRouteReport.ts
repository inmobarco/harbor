import { ref } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { useAgendaStore } from '~/stores/agenda'
import { useRoutesStore } from '~/stores/routes'
import { buildRouteReportSheets, routeReportFileName, weekCheckInIds } from '~/lib/routeReport'
import type { CheckInDetail } from '~/types/route'

/** Consultas de detalle en paralelo: una semana puede tener cientos de check-ins. */
const CHECK_IN_CONCURRENCY = 6

/**
 * Detalle (comentario, distancia, precision) de cada check-in. Uno que falle
 * no detiene el informe: su fila queda marcada como "no disponible".
 */
async function fetchCheckInDetails(ids: number[]): Promise<Map<number, CheckInDetail>> {
  const store = useRoutesStore()
  const details = new Map<number, CheckInDetail>()
  let next = 0
  let failed = 0

  async function worker() {
    while (next < ids.length) {
      const id = ids[next++]
      try {
        details.set(id, await store.fetchCheckIn(id))
      } catch {
        failed++
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CHECK_IN_CONCURRENCY, ids.length) }, worker))
  if (failed) console.warn(`No se pudo leer el detalle de ${failed} check-in(s)`)
  return details
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function useRouteReport() {
  const loading = ref(false)
  const error = ref(false)

  /**
   * Excel de la semana que muestra el tablero: resumen, grilla por dia y el
   * detalle de cada conjunto con su check-in. Usa la agenda ya cargada; solo
   * pide el detalle de los check-ins.
   */
  async function downloadReport(monday: string, today: string) {
    if (loading.value) return
    loading.value = true
    error.value = false

    try {
      const routesStore = useRoutesStore()
      const weeks = routesStore.weeks
      const checkIns = await fetchCheckInDetails(weekCheckInIds(weeks))

      const user = useAuthStore().user
      const sheets = buildRouteReportSheets({
        advisors: useAgendaStore().advisors,
        weeks,
        failedAdvisorIds: routesStore.failedAdvisorIds,
        monday,
        today,
        checkIns,
        now: new Date(),
        generatedBy: user ? `${user.first_name} ${user.last_name}`.trim() : 'Harbor',
      })

      // Import dinamico: la libreria solo entra al bundle cuando se pide el informe
      const { default: writeXlsxFile } = await import('write-excel-file/browser')
      const blob = await writeXlsxFile(sheets as any).toBlob()
      downloadBlob(routeReportFileName(monday), blob)
    } catch (e) {
      console.error('Error al generar el informe de rutas:', e)
      error.value = true
    } finally {
      loading.value = false
    }
  }

  return { loading, error, downloadReport }
}
