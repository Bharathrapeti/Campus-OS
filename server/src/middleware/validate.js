/**
 * Validate req.body, req.query, and/or req.params using Zod schemas.
 * Parsed values replace the raw request fields so downstream services receive normalized data.
 */
export function validateRequest({ body, query, params } = {}) {
  return (req, _res, next) => {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
