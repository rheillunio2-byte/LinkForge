import { getHandlers } from '../../backend/src/app.js';
export default (req, res) => getHandlers().auth(req, res);
