import { getHandlers } from '../backend/src/app.js';
export default (req, res) => getHandlers().unlock(req, res);
