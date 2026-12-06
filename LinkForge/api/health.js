import { getHandlers } from '../backend/src/app.js';
export default (req, res) => getHandlers().health(req, res);
