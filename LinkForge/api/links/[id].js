import { getHandlers } from '../../backend/src/app.js';
export default (req, res) => (req.method === 'PATCH' ? getHandlers().updateLink(req, res) : getHandlers().deleteLink(req, res));
