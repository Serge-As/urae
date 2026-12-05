import http from 'node:http';

// Real loopback outage proxy for testing navigator.onLine === true failure modes
// (dropped sockets, hung responses after headers, HTTP 503 gateways, and online recovery).
export async function startOutageProxy(targetUrl = 'http://127.0.0.1:4173') {
  const upstream = new URL(targetUrl);
  let mode = 'online';
  const openSockets = new Set();
  const hungSockets = new Set();

  let baseUrl = '';
  const server = http.createServer((req, res) => {
    const url = req.url || '/';
    if (mode === 'offline') {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Origin offline');
      return;
    }
    const isApi = url.startsWith('/api/');
    if (isApi && mode === 'drop') {
      req.socket.destroy();
      return;
    }
    if (isApi && mode === 'hang') {
      // Send 200 JSON headers and stall the body stream to test full-body timeout bounds.
      hungSockets.add(req.socket);
      req.socket.once('close', () => hungSockets.delete(req.socket));
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return;
    }
    if (isApi && mode === '503') {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'SERVICE_UNAVAILABLE_PROXY' }));
      return;
    }

    const headers = { ...req.headers, host: upstream.host };
    if (baseUrl && typeof headers.origin === 'string' && headers.origin === baseUrl) {
      headers.origin = upstream.origin;
    }
    if (baseUrl && typeof headers.referer === 'string' && headers.referer.startsWith(baseUrl)) {
      headers.referer = upstream.origin + headers.referer.slice(baseUrl.length);
    }
    const proxyReq = http.request({
      hostname: upstream.hostname,
      port: Number(upstream.port) || 80,
      path: url,
      method: req.method,
      headers
    }, proxyRes => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'UPSTREAM_UNREACHABLE' }));
    });
    req.pipe(proxyReq);
  });

  server.on('connection', socket => {
    openSockets.add(socket);
    socket.once('close', () => openSockets.delete(socket));
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    setMode(next) {
      const previous = mode;
      mode = next;
      if (previous === 'hang' && next !== 'hang') {
        for (const s of hungSockets) {
          try { s.destroy(); } catch {}
        }
        hungSockets.clear();
      }
      if (next !== 'online') {
        for (const s of openSockets) {
          try { s.destroy(); } catch {}
        }
      }
    },
    async close() {
      for (const s of openSockets) {
        try { s.destroy(); } catch {}
      }
      await new Promise(resolve => server.close(resolve));
    }
  };
}
