const forwardedRequestHeaders = ['cookie', 'content-type', 'origin', 'x-retail-request'];
const backendTimeout = 55000;
const unavailable = res => res.setHeader('Retry-After','5').status(503).json({error:'Retail API unavailable'});
const forwardedResponseHeaders = ['content-type', 'content-disposition', 'cache-control', 'retry-after', 'ratelimit'];

export default async function gateway(req, res) {
  const raw = process.env.RETAIL_API_ORIGIN;
  if (!raw) return res.status(503).json({error:'Retail API not configured'});
  const request = new URL(req.url, 'https://request.invalid');
  const relative = request.searchParams.get('__retail_path') ?? '';
  if (!/^[a-zA-Z0-9._/-]+$/.test(relative) || relative.split('/').includes('..')) {
    return res.status(400).json({error:'Invalid API path'});
  }
  request.searchParams.delete('__retail_path');
  const destination = new URL('/api/'+relative, raw);
  destination.search = request.searchParams.toString();
  const headers = new Headers();
  for (const name of forwardedRequestHeaders) {
    const value = req.headers[name];
    if (typeof value === 'string') headers.set(name,value);
  }
  const method = req.method;
  const body = method === 'GET' || method === 'HEAD' || method === 'OPTIONS' ? undefined
    : typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  try {
    const upstream = await fetch(destination,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(backendTimeout)});
    if (upstream.status >= 500 && !upstream.headers.get('content-type')?.includes('application/json')) {
      await upstream.body?.cancel();
      return unavailable(res);
    }
    for (const name of forwardedResponseHeaders) {
      const value = upstream.headers.get(name);
      if (value) res.setHeader(name,value);
    }
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) res.setHeader('Set-Cookie',cookies);
    res.status(upstream.status);
    if (!upstream.body) return res.end();
    return res.send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    return unavailable(res);
  }
}
