import { useMaintenanceStore } from '~/stores/maintenance'
import {
  MaintenanceApiError,
  toMaintenanceApiError,
} from '~/lib/maintenanceCreate'
import {
  normalizeCreateResult,
  normalizeMaintenanceCategory,
  normalizeUploadSignature,
} from '~/lib/maintenanceMappers'
import type {
  MaintenanceCategory,
  MaintenanceCreatePayload,
  MaintenanceCreateResult,
} from '~/types/maintenance'

/**
 * Crear solicitudes de mantenimiento desde Harbor. Los archivos suben directo
 * del navegador a R2 con una URL firmada: nunca pasan por la API. El
 * submission_id une los adjuntos con la solicitud y hace seguro reintentar.
 */
export function useMaintenanceCreate() {
  const store = useMaintenanceStore()

  function base(): string {
    return useRuntimeConfig().public.apiBaseUrl as string
  }

  /** Solo las activas, en orden. Cambia poco: basta pedirlo al abrir el formulario. */
  async function fetchCategories(): Promise<MaintenanceCategory[]> {
    try {
      const data = await apiFetch<any[]>(`${base()}/staff/maintenance/categories`)
      return data.map(normalizeMaintenanceCategory)
    } catch (err) {
      console.error('Error cargando las categorias de mantenimiento:', err)
      throw toMaintenanceApiError(err, 'No se pudieron cargar las categorias')
    }
  }

  /**
   * Firma la subida y hace el PUT a R2 con exactamente las cabeceras firmadas
   * (si el Content-Type no coincide, R2 responde 403). XMLHttpRequest y no
   * fetch: fetch no informa el avance de la subida, y un video pesa hasta 100 MB.
   * Devuelve la llave en R2.
   */
  async function uploadAttachment(opts: {
    submissionId: string
    file: File
    contentType: string
    onProgress?: (fraction: number) => void
    signal?: AbortSignal
  }): Promise<string> {
    let sign
    try {
      const data = await apiFetch<any>(`${base()}/staff/maintenance/upload-url`, {
        method: 'POST',
        body: { submission_id: opts.submissionId, content_type: opts.contentType, size: opts.file.size },
        signal: opts.signal,
      })
      sign = normalizeUploadSignature(data)
    } catch (err) {
      if (opts.signal?.aborted) throw err
      console.error('Error firmando la subida:', err)
      throw toMaintenanceApiError(err, 'No se pudo preparar la subida')
    }

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open(sign.method, sign.url)
      for (const [name, value] of Object.entries(sign.headers)) xhr.setRequestHeader(name, value)
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) opts.onProgress?.(e.loaded / e.total)
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve()
        else reject(new MaintenanceApiError(`El almacenamiento rechazo el archivo (${xhr.status})`, xhr.status))
      }
      // Un error de red aqui suele ser CORS: el bucket no admite el origen de Harbor
      xhr.onerror = () => reject(new MaintenanceApiError(
        'No se pudo subir el archivo. Revisa la conexion; si persiste, el almacenamiento puede no admitir este dominio (CORS).',
        undefined,
      ))
      xhr.onabort = () => reject(new DOMException('Subida cancelada', 'AbortError'))
      opts.signal?.addEventListener('abort', () => xhr.abort(), { once: true })
      xhr.send(opts.file)
    })

    return sign.key
  }

  /**
   * Crea la solicitud: un ticket por dano. 201 y 200 (ya registrada) dan los
   * mismos tickets. Ante 502 o red caida se reintenta con el mismo cuerpo.
   * Al crear, el tablero se recarga para mostrar las tarjetas nuevas.
   */
  async function createRequest(payload: MaintenanceCreatePayload): Promise<MaintenanceCreateResult> {
    let result: MaintenanceCreateResult
    try {
      const data = await apiFetch<any>(`${base()}/staff/maintenance/requests`, {
        method: 'POST',
        body: payload,
      })
      result = normalizeCreateResult(data)
    } catch (err) {
      console.error('Error creando la solicitud de mantenimiento:', err)
      throw toMaintenanceApiError(err, 'No se pudo crear la solicitud')
    }
    store.fetchOpen()
    return result
  }

  return { fetchCategories, uploadAttachment, createRequest }
}
