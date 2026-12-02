const origin = 'https://qrbavxempotptnmflqoq.supabase.co';
const privatePrefix = `${origin}/storage/v1/object/authenticated/book-originals/`;

Deno.serve(async request => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (Deno.env.get('SUPABASE_URL') !== origin || !serviceKey) return new Response(null, { status: 503 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405 });
  const params = new URL(request.url).searchParams;
  const id = params.get('id') || '';
  const slot = params.get('slot') || '';
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || !/^([1-9]|1[0-9]|20)$/.test(slot)) {
    return new Response(null, { status: 404 });
  }
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  try {
    const books = await fetch(`${origin}/rest/v1/recommended_books?select=images&published=eq.true&id=eq.${id}`, {
      headers, redirect: 'error', signal: AbortSignal.timeout(3000),
    });
    if (!books.ok) return new Response(null, { status: 502 });
    const [book] = await books.json();
    const src = book?.images?.[Number(slot) - 1];
    if (typeof src !== 'string' || !src.startsWith(privatePrefix) || !/^[a-f0-9-]{36}\.jpg$/i.test(src.slice(privatePrefix.length))) {
      return new Response(null, { status: 404 });
    }
    const image = await fetch(src, { method: request.method, headers, redirect: 'error', signal: AbortSignal.timeout(3500) });
    if (!image.ok) return new Response(null, { status: image.status === 404 ? 404 : 502 });
    if (image.headers.get('Content-Type')?.split(';')[0] !== 'image/jpeg') return new Response(null, { status: 502 });
    return new Response(request.method === 'HEAD' ? null : image.body, { headers: {
      'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return new Response(null, { status: 502 });
  }
});
