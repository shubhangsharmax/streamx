export class ApiError extends Error {
  constructor(statusCode, message, { code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }

  static badRequest(message, options) {
    return new ApiError(400, message, options);
  }

  static unauthorized(message = "Authentication required", options) {
    return new ApiError(401, message, options);
  }

  static forbidden(message = "You do not have permission to do that", options) {
    return new ApiError(403, message, options);
  }

  static notFound(message = "Resource not found", options) {
    return new ApiError(404, message, options);
  }

  static conflict(message, options) {
    return new ApiError(409, message, options);
  }

  static tooMany(message = "Too many requests", options) {
    return new ApiError(429, message, options);
  }

  static unprocessable(message = "Validation failed", options) {
    return new ApiError(422, message, options);
  }
}

export default ApiError;
