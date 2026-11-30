import { ref } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { useAcquisitionsStore } from '~/stores/acquisitions'
import { normalizeAcquisition, toLocalIso } from '~/lib/acquisitions'
import {
  acquisitionsReportFileName, buildAcquisitionsReportSheets, reportPeriod, toLocalDate,
} from '~/lib/acquisitionsReport'
import type { AcquisitionApiRow, AcquisitionSummaryApiResponse } from '~/types/acquisition'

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

export function useAcquisitionsReport() {
  const loading = ref(false)
  const error = ref(false)

  /**
   * Excel con las captaciones del mes anterior (completo) y del mes en curso
   * hasta hoy: resumen, una hoja por mes y el detalle de cada captacion.
   */
  async function downloadReport() {
    if (loading.value) return
    loading.value = true
    error.value = false

    try {
      const base = useRuntimeConfig().public.apiBaseUrl
      const acquisitionsStore = useAcquisitionsStore()
      const now = new Date()
      const period = reportPeriod(now)

      const [summary, detail] = await Promise.all([
        apiFetch<AcquisitionSummaryApiResponse>(`${base}/staff/acquisitions/summary`, {
          params: { from: toLocalDate(period.from), to: toLocalDate(period.to) },
        }),
        // Dos meses: el listado no pagina, pero el volumen es manejable
        apiFetch<AcquisitionApiRow[]>(`${base}/staff/acquisitions`, {
          params: { after: toLocalIso(period.from), before: toLocalIso(period.toExclusive) },
        }),
        // El roster (asesores en cero) lo carga el dashboard; si no esta, se intenta aqui
        acquisitionsStore.roster.length ? null : acquisitionsStore.ensureLoaded(),
      ])

      const user = useAuthStore().user
      const sheets = buildAcquisitionsReportSheets({
        summary: summary.rows,
        detail: detail.map(normalizeAcquisition),
        roster: acquisitionsStore.roster,
        now,
        generatedBy: user ? `${user.first_name} ${user.last_name}`.trim() : 'Harbor',
      })

      // Import dinamico: la libreria solo entra al bundle cuando se pide el informe
      const { default: writeXlsxFile } = await import('write-excel-file/browser')
      const blob = await writeXlsxFile(sheets as any).toBlob()
      downloadBlob(acquisitionsReportFileName(now), blob)
    } catch (e) {
      console.error('Error al generar el informe de captaciones:', e)
      error.value = true
    } finally {
      loading.value = false
    }
  }

  return { loading, error, downloadReport }
}
