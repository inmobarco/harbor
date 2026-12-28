// Lectura de valores sueltos de las respuestas de la API.

export function str(v: unknown): string | null {
  return v === null || v === undefined || v === '' ? null : String(v)
}

export function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function list<T>(raw: unknown, map: (r: any) => T): T[] {
  return Array.isArray(raw) ? raw.filter(Boolean).map(map) : []
}
