import { ZodError } from "zod";
import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} does not exist`, { code: "ROUTE_NOT_FOUND" }));
}

function normalizeZodError(error) {
  return error.issues.map((issue) => ({
    field: issue.path?.join(".") || "body",
    message: issue.message,
  }));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  let statusCode = error.statusCode || 500;
  let message = error.message || "Something went wrong";
  let code = error.code;
  let details = error.details;

  if (error instanceof ZodError) {
    statusCode = 422;
    message = "Validation failed";
    code = "VALIDATION_ERROR";
    details = normalizeZodError(error);
  } else if (error instanceof multer.MulterError) {
    statusCode = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    message =
      error.code === "LIMIT_FILE_SIZE"
        ? `File is too large. Maximum upload size is ${Math.round(env.uploadMaxBytes / (1024 * 1024))} MB.`
        : error.message;
    code = error.code;
  } else if (error.name === "ValidationError" && error.errors) {
    statusCode = 400;
    message = "Validation failed";
    code = "MONGOOSE_VALIDATION";
    details = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (error.name === "CastError") {
    statusCode = 400;
    message = `Invalid value for ${error.path}`;
    code = "INVALID_IDENTIFIER";
  } else if (error.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_KEY";
    const field = Object.keys(error.keyPattern || error.keyValue || {})[0];
    message = field ? `That ${field} is already in use` : "A record with those details already exists";
  }

  if (statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} -> ${statusCode}`, error);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} -> ${statusCode}: ${message}`);
  }

  const payload = {
    success: false,
    message,
    ...(code ? { code } : {}),
    ...(details ? { errors: details } : {}),
  };

  // Stack traces are never exposed to clients.
  if (!env.isProduction && statusCode >= 500) {
    payload.debug = error.stack;
  }

  res.status(statusCode).json(payload);
}

export default errorHandler;
