import { getHandlers } from '../../backend/src/app.js';
export default (req, res) => (req.method === 'POST' ? getHandlers().createLink(req, res) : getHandlers().listLinks(req, res));
