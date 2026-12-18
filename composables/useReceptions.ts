import {
  fromFetchError,
  normalizeDetail,
  normalizeEvent,
  normalizeIssued,
  normalizeListItem,
  normalizePrefill,
  toReceptionApiError,
} from '~/lib/receptions'
import type {
  ChargePayload,
  IssuedStatement,
  ReceptionDetail,
  ReceptionEvent,
  ReceptionListFilters,
  ReceptionListItem,
  ReceptionPrefill,
  StatementKind,
} from '~/types/reception'

/**
 * Recepcion de inmueble contra la API propia (/staff/receptions). Solo admin
 * y manager. Todos los cambios devuelven el detalle completo: la pagina se
 * repinta con esa respuesta sin volver a consultar.
 *
 * Habeas Data: los datos del arrendatario viven solo en la pagina que los usa
 * (sin store ni almacenamiento del navegador) y no se escriben en consola los
 * cuerpos ni los errores de $fetch, que los traen adentro.
 */
export function useReceptions() {
  function base(): string {
    return `${useRuntimeConfig().public.apiBaseUrl as string}/staff/receptions`
  }

  async function call<T>(fallback: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (err) {
      throw fromFetchError(err, fallback)
    }
  }

  /** Precarga del formulario a partir del CTO. */
  function prefill(contractNumber: string, signal?: AbortSignal): Promise<ReceptionPrefill> {
    return call('No se pudo consultar el contrato', async () =>
      normalizePrefill(await apiFetch(`${base()}/prefill`, { query: { contract_number: contractNumber }, signal })))
  }

  /** Una pagina del listado, de la mas reciente a la mas antigua. */
  function list(filters: ReceptionListFilters, limit: number, offset: number): Promise<ReceptionListItem[]> {
    const query: Record<string, string | number> = { limit, offset }
    if (filters.q.trim()) query.q = filters.q.trim()
    if (filters.statuses.length) query.status = filters.statuses.join(',')
    return call('No se pudieron cargar las recepciones', async () =>
      (await apiFetch<any[]>(base(), { query })).map(normalizeListItem))
  }

  function create(body: Record<string, unknown>): Promise<ReceptionDetail> {
    return call('No se pudo crear la recepción', async () =>
      normalizeDetail(await apiFetch(base(), { method: 'POST', body })))
  }

  function get(id: number): Promise<ReceptionDetail> {
    return call('No se pudo cargar la recepción', async () =>
      normalizeDetail(await apiFetch(`${base()}/${id}`)))
  }

  /** Encabezado, nota, cierre o cancelacion. Solo los campos enviados cambian. */
  function update(id: number, body: Record<string, unknown>): Promise<ReceptionDetail> {
    return call('No se pudo guardar el cambio', async () =>
      normalizeDetail(await apiFetch(`${base()}/${id}`, { method: 'PATCH', body })))
  }

  function addCharge(id: number, body: ChargePayload): Promise<ReceptionDetail> {
    return call('No se pudo agregar el cobro', async () =>
      normalizeDetail(await apiFetch(`${base()}/${id}/charges`, { method: 'POST', body })))
  }

  function updateCharge(id: number, chargeId: number, body: Partial<ChargePayload> & { position?: number }): Promise<ReceptionDetail> {
    return call('No se pudo guardar el cobro', async () =>
      normalizeDetail(await apiFetch(`${base()}/${id}/charges/${chargeId}`, { method: 'PATCH', body })))
  }

  function deleteCharge(id: number, chargeId: number): Promise<ReceptionDetail> {
    return call('No se pudo borrar el cobro', async () =>
      normalizeDetail(await apiFetch(`${base()}/${id}/charges/${chargeId}`, { method: 'DELETE' })))
  }

  /** Emite el documento. El estado nuevo se ve al volver a pedir el detalle. */
  function issue(id: number, kind: StatementKind, note: string | null): Promise<IssuedStatement> {
    const body: Record<string, string> = { kind }
    if (note) body.note = note
    return call('No se pudo emitir el documento', async () =>
      normalizeIssued(await apiFetch(`${base()}/${id}/statements`, { method: 'POST', body })))
  }

  function events(id: number): Promise<ReceptionEvent[]> {
    return call('No se pudo cargar la bitácora', async () =>
      (await apiFetch<any[]>(`${base()}/${id}/events`)).map(normalizeEvent))
  }

  /**
   * Archivo de un documento emitido. Pide el mismo Bearer, asi que no sirve un
   * <a href>: se descarga con fetch y se entrega como Blob. Si el token vencio
   * se renueva y se reintenta una vez (como apiFetch). Un error llega como
   * JSON con `detail`, no como archivo.
   */
  async function downloadStatement(id: number, statementId: number, format: 'pdf' | 'docx'): Promise<Blob> {
    const authStore = useAuthStore()
    const url = `${base()}/${id}/statements/${statementId}/document${format === 'docx' ? '?format=docx' : ''}`

    async function attempt(token: string | null): Promise<Response> {
      try {
        return await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      } catch {
        throw toReceptionApiError(undefined, null, '')
      }
    }

    async function readDetail(res: Response): Promise<unknown> {
      try {
        return (await res.json())?.detail
      } catch {
        return null
      }
    }

    const sentToken = authStore.token
    let res = await attempt(sentToken)

    if (res.status === 401) {
      const detail = await readDetail(res)
      if (detail === 'token_invalid' || detail === 'user_inactive') authStore.clearSession()
      if (detail !== 'token_expired') throw toReceptionApiError(401, detail, '')
      const fresh = await authStore.refreshAccessToken(sentToken)
      if (!fresh) throw toReceptionApiError(401, detail, '')
      res = await attempt(fresh)
    }

    if (!res.ok) throw toReceptionApiError(res.status, await readDetail(res), 'No se pudo descargar el documento')
    return await res.blob()
  }

  return { prefill, list, create, get, update, addCharge, updateCharge, deleteCharge, issue, events, downloadStatement }
}

/** Dispara la descarga del Blob con el nombre armado en Harbor. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
