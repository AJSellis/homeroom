import { NextResponse, type NextRequest } from 'next/server';

const OPEN = ['/', '/signin', '/welcome', '/terms', '/privacy', '/dev/mail', '/api/health'];

/** Send signed-out visitors to sign in. The session itself is checked on the server. */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN.includes(pathname) || pathname.startsWith('/i/') || pathname.startsWith('/u/out')) return NextResponse.next();
  if (!req.cookies.get('hr_session')) {
    const url = req.nextUrl.clone();
    url.pathname = '/signin';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|favicon|icon|api/photo|.*\\.(?:svg|png|jpg|ico)).*)'] };
