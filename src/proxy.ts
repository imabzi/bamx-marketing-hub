import { NextResponse, type NextRequest } from 'next/server';

// Fast redirect to sign-in for admin pages without a session cookie. This is
// only a UX shortcut — every admin page and API route still verifies the
// session and role on the server (src/lib/session.ts).
// API routes are deliberately not matched (large uploads must not pass through).
export function proxy(request: NextRequest) {
  const hasSession =
    request.cookies.has('next-auth.session-token') || request.cookies.has('__Secure-next-auth.session-token');
  if (hasSession) return NextResponse.next();

  const url = new URL('/login', request.url);
  url.searchParams.set('callbackUrl', `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/admin/:path*', '/admin'] };
