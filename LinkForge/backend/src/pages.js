// Server-rendered pages shown to people who open a short link (not the SPA).
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STYLE = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#0f110e;color:#e9ece5;font:15px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.card{width:100%;max-width:420px;padding:32px;border:1px solid #2f352b;border-radius:16px;background:#171a15;box-shadow:0 24px 60px rgba(0,0,0,.45)}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;letter-spacing:-.02em;margin-bottom:22px}.brand i{width:26px;height:26px;border-radius:8px;background:#c4f45b;display:grid;place-items:center;color:#111310;font-style:normal;font-weight:800}
h1{margin:0 0 8px;font-size:22px;letter-spacing:-.02em}p{margin:0;color:#a2aa9b}label{display:block;margin:20px 0 8px;font-size:12px;letter-spacing:.08em;color:#8d9587}
input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #3a4133;background:#0f110e;color:#fff;font:inherit}input:focus{outline:2px solid #c4f45b;outline-offset:1px}
button{margin-top:14px;width:100%;padding:12px;border:0;border-radius:10px;background:#c4f45b;color:#111310;font:inherit;font-weight:700;cursor:pointer}button:hover{filter:brightness(1.05)}
.err{margin-top:14px;padding:10px 12px;border-radius:10px;background:#3a1d17;color:#ffb4a0;font-size:13px}a{color:#c4f45b}`;

function shell(title, inner) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · LinkForge</title><style>${STYLE}</style></head><body><main class="card"><div class="brand"><i>↔</i>linkforge.</div>${inner}</main></body></html>`;
}

export function messagePage(title, message) {
  return shell(title, `<h1>${esc(title)}</h1><p>${esc(message)}</p><p style="margin-top:18px"><a href="/">Go to LinkForge</a></p>`);
}

export function passwordPage(alias, error = '') {
  return shell('Protected link', `<form method="post" action="/api/unlock"><h1>This link is protected</h1><p>Enter the password from the link owner to continue.</p>${error ? `<div class="err" role="alert">${esc(error)}</div>` : ''}<input type="hidden" name="alias" value="${esc(alias)}"><label for="password">PASSWORD</label><input id="password" name="password" type="password" required autofocus autocomplete="off"><button type="submit">Continue →</button></form>`);
}
