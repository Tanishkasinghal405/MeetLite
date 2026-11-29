// Express 4 does not catch rejected promises, so every async controller is wrapped.
export default (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
