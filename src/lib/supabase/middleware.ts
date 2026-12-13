import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      get(name: string) {
        return request.cookies.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        request.cookies.set({
          name,
          value,
          ...options,
        });
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        response.cookies.set({
          name,
          value,
          ...options,
        });
      },
      remove(name: string, options: CookieOptions) {
        request.cookies.set({
          name,
          value: '',
          ...options,
        });
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        response.cookies.set({
          name,
          value: '',
          ...options,
        });
      },
    },
  });

  // Skip auth refresh on Next.js RSC prefetches, static files, and API routes
  // to prevent concurrent refresh-token rotation races from invalidating the session
  const isPrefetch =
    request.headers.get('next-router-prefetch') === '1' ||
    request.headers.get('purpose') === 'prefetch';

  if (
    isPrefetch ||
    request.nextUrl.pathname.startsWith('/api/') ||
    request.nextUrl.pathname === '/sw.js' ||
    request.nextUrl.pathname === '/manifest.json' ||
    request.nextUrl.pathname.startsWith('/icons/') ||
    request.nextUrl.pathname.startsWith('/_next')
  ) {
    return response;
  }

  // Disable public signup route
  if (request.nextUrl.pathname.startsWith('/cadastro')) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  const isAuthRoute =
    request.nextUrl.pathname.startsWith('/login') ||
    request.nextUrl.pathname.startsWith('/auth');

  // Refresh auth session safely
  let user = null;
  let authError: any = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    user = data?.user ?? null;
    authError = error;
  } catch (err) {
    authError = err;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.includes('auth-token'));

  // Only redirect to /login if there is genuinely no valid user (and not just a transient network error with an existing session cookie)
  const isTransientError =
    Boolean(authError) &&
    authError?.status !== 401 &&
    authError?.status !== 403 &&
    authError?.code !== 'refresh_token_not_found' &&
    hasAuthCookie;

  if (!user && !isAuthRoute && !isTransientError) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  return response;
}
