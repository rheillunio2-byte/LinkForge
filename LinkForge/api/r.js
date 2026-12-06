// Target of the /:alias rewrite in vercel.json — resolves a short link and redirects.
import { getHandlers } from '../backend/src/app.js';
export default (req, res) => getHandlers().redirect(req, res);
