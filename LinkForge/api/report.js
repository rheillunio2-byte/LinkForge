import { getHandlers } from '../backend/src/app.js';
export default (req, res) => getHandlers().report(req, res);
