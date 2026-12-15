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
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|_next/data|favicon.ico).*)'],
}
