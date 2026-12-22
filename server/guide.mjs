import html from './guide-content.mjs';

const authUrl = 'https://wqfpfhxquviecghyklox.supabase.co/auth/v1/user';
const apikey = 'sb_publishable_UX8ZK9BYCArAwyB4PWc9AQ_uKBCC6gy';
const headers = {
  'Cache-Control': 'private, no-store',
  'Vary': 'Authorization',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff'
};

export async function serveGuide(request, env, send = (url, options) => globalThis.fetch(url, options)) {
  const deny = (status, code) => code
    ? Response.json({code}, {status, headers})
    : new Response(null, {status, headers});
  if (request.method !== 'GET') return deny(405);
  const authorization = request.headers.get('authorization');
  if (!/^Bearer [^\s,]+$/i.test(authorization || '')) return deny(401);
  if (!env.GUIDE_OWNER_ID) return deny(503, "guide_config_missing");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const result = await send(authUrl, {
      headers: {authorization, apikey}, redirect: 'manual',
      signal: controller.signal
    });
    if (!result.ok) {
      if (result.status === 401 || result.status === 403) return deny(401);
      console.warn('Guide authentication upstream status', result.status);
      return deny(503, "auth_unavailable");
    }
    const user = await result.json();
    if (!user.id || user.id !== env.GUIDE_OWNER_ID || user.is_anonymous) return deny(403);
    return Response.json({html}, {headers});
  } catch (error) {
    console.warn('Guide authentication request failed',
      error?.name === 'AbortError' ? 'timeout' : error instanceof TypeError ? 'type_error' : 'unexpected_error');
    return deny(503, "auth_unavailable");
  } finally {
    clearTimeout(timer);
  }
}
