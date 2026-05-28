/**
 * Custom application error class.
 *
 * Extends the native Error so it can be thrown anywhere in the codebase and
 * caught by the centralized error handler middleware, which reads `statusCode`
 * to build the correct HTTP response.
 *
 * Usage:
 *   throw new AppError(404, 'Lead not found');
 *   throw new AppError(400, 'Invalid status transition from NEW to CONVERTED');
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(statusCode: number, message: string) {
    super(message);

    this.statusCode = statusCode;
    // Operational errors are expected (validation, not found, etc.) —
    // they get a clean JSON response. Non-operational (programmer) errors
    // propagate as 500s.
    this.isOperational = true;

    // Preserve the prototype chain when extending built-in classes in TS
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}
