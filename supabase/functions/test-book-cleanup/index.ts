const origin = 'https://qrbavxempotptnmflqoq.supabase.co';
const paths: Record<string, RegExp> = {
  'book-media': /^books\/[a-f0-9-]{36}\.(jpg|png|webp)$/,
  'book-originals': /^[a-f0-9-]{36}\.(jpg|png|webp)$/,
  'news-media': /^posts\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|avif)$/,
  'space-media': /^photos\/[a-f0-9-]{36}\.(jpg|png|webp|avif)$/,
  'key-visual': /^[a-f0-9-]{36}\.(png|webp)$/,
  'key-visual-originals': /^[a-f0-9-]{36}\.(jpg|png|webp|avif)$/,
  'cms-media-private': /^(news|space|kv)-[a-f0-9-]{36}\.(jpg|png|webp|avif)$/,
};
const privateBuckets = new Set(['book-originals', 'key-visual-originals','cms-media-private']);
const backupBucket = 'test-book-cleanup-backups';

async function sha256(bytes: ArrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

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

  function storage(path: string, options: RequestInit = {}) {
    return fetch(`${origin}/storage/v1/${path}`, {
      ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(8000),
    });
  }

  async function backupFile(job: { id: string; bucket: string; name: string; token: string }, verifyRpc: string) {
    const source = await storage(`object/authenticated/${job.bucket}/${job.name}`);
    if (!source.ok) return false;
    const original = await source.arrayBuffer();
    const hash = await sha256(original);
    let bucket = await storage(`bucket/${backupBucket}`);
    if (bucket.status === 404 || bucket.status === 400) {
      await storage('bucket', {
        method: 'POST', body: JSON.stringify({ id: backupBucket, name: backupBucket, public: false }),
      });
      bucket = await storage(`bucket/${backupBucket}`);
    }
    if (!bucket.ok || (await bucket.json()).public !== false) return false;

    const path = `${backupBucket}/${job.id}/${job.name}`;
    const saved = await storage(`object/${path}`, {
      method: 'POST', body: original,
      headers: { 'Content-Type': source.headers.get('Content-Type') || 'application/octet-stream', 'x-upsert': 'false' },
    });
    if (!saved.ok && saved.status !== 400 && saved.status !== 409) return false;
    const restored = await storage(`object/authenticated/${path}`);
    if (!restored.ok || await sha256(await restored.arrayBuffer()) !== hash) return false;
    return await rpc(verifyRpc, { id: job.id, token: job.token, sha256: hash }) === true;
  }

  try {
    if (await rpc('check_test_book_cleanup_secret', { provided: secret }) !== true) {
      return new Response(null, { status: 401 });
    }
    const [job] = await rpc('claim_test_book_cleanup', {});
    if (!job) {
      const [candidate] = await rpc('claim_test_book_public_backup', {});
      if (!candidate) return Response.json({ status: 'empty' });
      if (privateBuckets.has(candidate.bucket) || !paths[candidate.bucket]?.test(candidate.name)) {
        return Response.json({ status: 'invalid_path' }, { status: 500 });
      }
      const copied = await backupFile(candidate, 'finish_test_book_public_backup');
      return Response.json({ status: copied ? 'backed_up' : 'retry' }, { status: copied ? 200 : 503 });
    }
    if (!paths[job.bucket]?.test(job.name)) return Response.json({ status: 'invalid_path' }, { status: 500 });
    const needsBackup = await rpc('test_book_cleanup_backup_needed', { id: job.id, token: job.token });
    if (needsBackup !== false && (needsBackup !== true || !privateBuckets.has(job.bucket) ||
      !await backupFile(job, 'verify_test_book_cleanup_backup'))) {
      return Response.json({ status: 'retry' }, { status: 503 });
    }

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
