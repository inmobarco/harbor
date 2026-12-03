// Cliente de Nuby API v2 para server/.
//
// Login: POST /auth/login con el client ID/secret de un cliente OAuth2 de Nuby.
// El token dura 1 hora y no hay refresh: se guarda en memoria de la funcion y
// se pide otro un minuto antes de vencer, o si Nuby responde 401.

interface NubyLoginResponse {
  message: string | null
  token: string
  /** Unix timestamp (segundos) */
  expiration: number
}

const EXPIRY_MARGIN_MS = 60_000

let cachedToken: { value: string; expiresAt: number } | null = null
let loginInflight: Promise<string> | null = null

function nubyBaseUrl(): string {
  const instance = String(useRuntimeConfig().nubyInstance || '')
    .trim()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
  if (!instance) {
    throw createError({ statusCode: 500, statusMessage: 'Falta NUXT_NUBY_INSTANCE en el servidor' })
  }
  return `https://${instance}/service/v2/public`
}

/** Mensaje legible de los tres formatos de error que usa Nuby. */
function nubyErrorMessage(err: any): string {
  const data = err?.data
  return (
    data?.error?.description ||
    data?.message ||
    (typeof data?.error === 'string' ? data.error : null) ||
    err?.message ||
    'Error desconocido'
  )
}

async function login(): Promise<string> {
  const config = useRuntimeConfig()
  const username = String(config.nubyClientId || '')
  const password = String(config.nubyClientSecret || '')
  if (!username || !password) {
    throw createError({ statusCode: 500, statusMessage: 'Faltan NUXT_NUBY_CLIENT_ID / NUXT_NUBY_CLIENT_SECRET en el servidor' })
  }

  try {
    const data = await $fetch<NubyLoginResponse>(`${nubyBaseUrl()}/auth/login`, {
      method: 'POST',
      body: { username, password },
    })
    if (!data?.token) throw new Error(data?.message || 'Nuby no devolvio token')

    const expiresAt = data.expiration ? data.expiration * 1000 : Date.now() + 3_600_000
    cachedToken = { value: data.token, expiresAt }
    return data.token
  } catch (err: any) {
    if (err?.statusCode && !err?.response) throw err // createError propio
    console.error('[nuby] login fallo:', err?.response?.status, nubyErrorMessage(err))
    throw createError({ statusCode: 502, statusMessage: 'No se pudo autenticar contra Nuby. Revisa el cliente OAuth2.' })
  }
}

async function getToken(forceNew = false): Promise<string> {
  if (!forceNew && cachedToken && cachedToken.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
    return cachedToken.value
  }
  if (!loginInflight) {
    cachedToken = null
    loginInflight = login().finally(() => {
      loginInflight = null
    })
  }
  return loginInflight
}

/** GET autenticado contra Nuby. Reintenta una vez con token nuevo ante 401. */
export async function nubyGet<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const url = `${nubyBaseUrl()}${path}`

  const request = async (token: string) =>
    await $fetch<T>(url, {
      query,
      headers: { Authorization: `Bearer ${token}` },
    })

  try {
    return await request(await getToken())
  } catch (err: any) {
    const status = err?.response?.status
    try {
      if (status === 401) return await request(await getToken(true))
      throw err
    } catch (finalErr: any) {
      if (finalErr?.statusCode && !finalErr?.response) throw finalErr
      const finalStatus = finalErr?.response?.status
      const message = nubyErrorMessage(finalErr)
      console.error(`[nuby] GET ${path} fallo:`, finalStatus, message)
      if (finalStatus === 403) {
        throw createError({ statusCode: 502, statusMessage: `El cliente de Nuby no tiene permiso para ${path}: ${message}` })
      }
      throw createError({ statusCode: 502, statusMessage: `Nuby respondio con error: ${message}` })
    }
  }
}
