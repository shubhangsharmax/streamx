import { ApiError } from "../utils/ApiError.js";

/**
 * Validates request data with Zod schemas.
 * Parsed (and coerced) data is exposed on `req.validated` so we never mutate
 * Express 5's read-only query object.
 *
 * Usage: validate({ body: schema, query: schema, params: schema })
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      const validated = {
        body: schemas.body ? schemas.body.parse(req.body ?? {}) : req.body,
        query: schemas.query ? schemas.query.parse(req.query ?? {}) : req.query,
        params: schemas.params ? schemas.params.parse(req.params ?? {}) : req.params,
      };
      req.validated = validated;
      if (schemas.body) req.body = validated.body;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

/** Throws a 400 when a route param is not a 24 character ObjectId. */
export function assertObjectId(value, name = "id") {
  if (!/^[a-fA-F0-9]{24}$/.test(String(value || ""))) {
    throw ApiError.badRequest(`Invalid ${name}`, { code: "INVALID_IDENTIFIER" });
  }
  return value;
}

export default validate;
