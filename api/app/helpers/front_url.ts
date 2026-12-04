import env from '#start/env'

/** Origem do front usada nos links enviados ao cliente. */
export function urlPublica(path: string): string {
  const explicita = env.get('FRONT_URL')
  const cors = env.get('CORS_ORIGIN')?.split(',')[0]?.trim()
  const base = (explicita || cors || 'http://localhost:5173').replace(/\/$/, '')
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}
