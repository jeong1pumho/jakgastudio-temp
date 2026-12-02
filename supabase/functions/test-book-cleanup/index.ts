const origin = 'https://qrbavxempotptnmflqoq.supabase.co';
const publicPath = /^books\/[a-f0-9-]{36}\.(jpg|png|webp)$/;
const privatePath = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;

Deno.serve(async request => {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (Deno.env.get('SUPABASE_URL') !== origin || !serviceKey) return new Response(null, { status: 503 });
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  const secret = request.headers.get('X-Book-Cleanup-Secret');
  if (!secret || secret.length !== 72) return new Response(null, { status: 401 });

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  async function rpc(name: string, data: Record<string, unknown>) {
    const response = await fetch(`${origin}/rest/v1/rpc/${name}`, {
      method: 'POST', headers, body: JSON.stringify(data), signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Cleanup RPC failed (${response.status})`);
    return response.json();
  }

  try {
    if (await rpc('check_test_book_cleanup_secret', { provided: secret }) !== true) {
      return new Response(null, { status: 401 });
    }
    const [job] = await rpc('claim_test_book_cleanup', {});
    if (!job) return Response.json({ status: 'empty' });
    const valid = job.bucket === 'book-media' && publicPath.test(job.name) ||
      job.bucket === 'book-originals' && privatePath.test(job.name);
    if (!valid) return Response.json({ status: 'invalid_path' }, { status: 500 });

    await fetch(`${origin}/storage/v1/object/${job.bucket}`, {
      method: 'DELETE', headers, body: JSON.stringify({ prefixes: [job.name] }),
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    const cleared = await rpc('finish_test_book_cleanup', { id: job.id, token: job.token });
    return Response.json({ status: cleared ? 'cleared' : 'retry' }, { status: cleared ? 200 : 503 });
  } catch {
    return Response.json({ status: 'retry' }, { status: 503 });
  }
});
