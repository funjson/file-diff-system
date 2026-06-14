import type { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFound(resource: string): AppError {
  return new AppError(`${resource.toUpperCase()}_NOT_FOUND`, `${resource} not found`, 404);
}

export function errorMiddleware(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      }
    });
    return;
  }

  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
    res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Payload is larger than the configured local limit.",
        details: {}
      }
    });
    return;
  }

  if (typeof error === "object" && error !== null && "code" in error && String(error.code).startsWith("LIMIT_")) {
    res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Uploaded file exceeds the configured local limit.",
        details: { multer_code: String(error.code) }
      }
    });
    return;
  }

  const message = error instanceof Error ? error.message : "Unexpected local server error";
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message,
      details: {}
    }
  });
}
