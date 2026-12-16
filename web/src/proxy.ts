import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { trailingSlashAction } from '@/lib/trailing-slash'

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (trailingSlashAction(pathname) === 'redirect') {
    // NextURL reformate l’adresse selon le slash d’arrivée et retire celui qu’on ajoute.
    const target = new URL(request.url)
    target.pathname = `${pathname}/`
    return NextResponse.redirect(target, 308)
  }
  const host = request.headers.get('host') || ''
  const local = host.startsWith('127.0.0.1') || host.startsWith('localhost') || host.startsWith('[::1]')
  if (!(local && request.nextUrl.searchParams.get('cadeaux') === '1')) return NextResponse.next()
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-unica-gift-preview', '1')
  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|_next/data|favicon.ico).*)'],
}
