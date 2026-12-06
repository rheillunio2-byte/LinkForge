// Maps URLs to handlers the same way vercel.json + the api/ folder do in production.
export function createRouter(h) {
  return (req, res) => {
    const { pathname } = new URL(req.url, 'http://local');
    if (pathname === '/api/health') return h.health(req, res);
    if (pathname === '/api/links') return req.method === 'POST' ? h.createLink(req, res) : h.listLinks(req, res);
    if (pathname.startsWith('/api/links/')) {
      req.query = { id: decodeURIComponent(pathname.slice('/api/links/'.length)) };
      return req.method === 'PATCH' ? h.updateLink(req, res) : h.deleteLink(req, res);
    }
    if (pathname === '/api/report') return h.report(req, res);
    if (pathname.startsWith('/api/auth/')) {
      req.query = { action: pathname.slice('/api/auth/'.length) };
      return h.auth(req, res);
    }
    if (pathname === '/api/unlock') return h.unlock(req, res);
    if (/^\/[^/.]+$/.test(pathname) && !pathname.startsWith('/api')) {
      req.query = { alias: decodeURIComponent(pathname.slice(1)) };
      return h.redirect(req, res);
    }
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Route not found.' }));
  };
}
