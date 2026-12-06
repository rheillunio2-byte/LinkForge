// Local development server: runs the exact same handlers as the Vercel functions.
import http from 'node:http';
import { createHandlers } from './app.js';
import { createRouter } from './router.js';
import { createStore } from './store/index.js';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* .env is optional */ }

const PORT = Number(process.env.PORT || 4000);
const store = createStore(process.env, { useFileByDefault: true });
const server = http.createServer(createRouter(createHandlers({ store })));

server.listen(PORT, () => console.log(`LinkForge API listening on http://localhost:${PORT} (storage: ${store.kind})`));
