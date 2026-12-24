/**
 * Custom application error with an HTTP status code.
 * Lets services and middleware return clean, predictable API errors.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}
