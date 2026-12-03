// Valida el access token de Harbor dentro de server/ y devuelve su rol.
//
// La API propia firma el token con JWT_SECRET y mete el claim `role`. Las rutas
// que no reenvian el Bearer a la API propia (p. ej. Nuby) no pueden confiar en
// el rol que dice el navegador: verifican la firma aqui.
//
// El rol del token es el del momento del login/refresh; si cambia en la BD se
// refleja al renovar el access token.

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

const HMAC_ALGORITHMS: Record<string, string> = {
  HS256: 'sha256',
  HS384: 'sha384',
  HS512: 'sha512',
}

interface HarborTokenPayload {
  sub?: string
  role?: string
  exp?: number
}

export interface HarborSession {
  username: string
  role: string
}

function base64UrlDecode(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
}

/** 401 sin `token_invalid`: apiFetch cerraria la sesion ante un error de configuracion. */
function unauthorized(message: string): never {
  throw createError({ statusCode: 401, statusMessage: message })
}

export function verifyHarborToken(token: string, secret: string, algorithm: string): HarborTokenPayload {
  const digest = HMAC_ALGORITHMS[algorithm]
  if (!digest) {
    throw createError({ statusCode: 500, statusMessage: `NUXT_JWT_ALGORITHM no soportado: ${algorithm}` })
  }

  const parts = token.split('.')
  if (parts.length !== 3) unauthorized('Sesion no valida')
  const [headerB64, payloadB64, signatureB64] = parts as [string, string, string]

  let header: { alg?: string }
  let payload: HarborTokenPayload
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'))
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'))
  } catch {
    unauthorized('Sesion no valida')
  }

  // El algoritmo lo fija el servidor, no el token (evita alg=none y similares)
  if (header.alg !== algorithm) unauthorized('Sesion no valida')

  const expected = createHmac(digest, secret).update(`${headerB64}.${payloadB64}`).digest()
  const received = base64UrlDecode(signatureB64)
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    unauthorized('Sesion no valida')
  }

  // Mismo detail que la API propia: apiFetch renueva la sesion y reintenta
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    unauthorized('token_expired')
  }

  return payload
}

/** Exige un Bearer valido de Harbor con uno de los roles dados. */
export function requireHarborRole(event: H3Event, roles: readonly string[]): HarborSession {
  const config = useRuntimeConfig()
  const secret = String(config.jwtSecret || '')
  if (!secret) {
    throw createError({ statusCode: 500, statusMessage: 'Falta NUXT_JWT_SECRET en el servidor' })
  }

  const authorization = getRequestHeader(event, 'authorization') || ''
  const match = authorization.match(/^Bearer\s+(.+)$/i)
  if (!match) unauthorized('Falta el token de sesion')

  const payload = verifyHarborToken(match[1]!.trim(), secret, String(config.jwtAlgorithm || 'HS256'))
  const role = payload.role || ''

  if (!roles.includes(role)) {
    throw createError({ statusCode: 403, statusMessage: 'Tu rol no tiene acceso a esta seccion' })
  }

  return { username: payload.sub || '', role }
}
