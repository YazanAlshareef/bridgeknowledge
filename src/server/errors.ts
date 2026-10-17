/**
 * Domain errors.
 *
 * Services throw these; the HTTP layer maps them to status codes. Keeping the
 * mapping out of the services is what lets the same service back a native
 * mobile client later without dragging HTTP semantics into the domain.
 */

export type AppErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "conflict"
  | "rate_limited"
  | "payload_too_large"
  | "unavailable"
  | "internal";

export class AppError extends Error {
  readonly code: AppErrorCode;
  /** Safe to show a user. Never put internal detail or PII here. */
  readonly publicMessage: string;
  readonly details?: unknown;

  constructor(
    code: AppErrorCode,
    publicMessage: string,
    options?: { details?: unknown; cause?: unknown },
  ) {
    super(publicMessage, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.publicMessage = publicMessage;
    this.details = options?.details;
  }
}

export const unauthenticated = (message = "Authentication is required.") =>
  new AppError("unauthenticated", message);

export const forbidden = (message = "You do not have access to this.") =>
  new AppError("forbidden", message);

export const notFound = (message = "Not found.") =>
  new AppError("not_found", message);

export const validationFailed = (message: string, details?: unknown) =>
  new AppError("validation_failed", message, { details });

export const conflict = (message: string, details?: unknown) =>
  new AppError("conflict", message, { details });

/**
 * A fault on the server's side (a catalogue row that cannot be used, say), as
 * opposed to a request the caller got wrong. `message` is shown to the caller,
 * so it names no row, table or value.
 */
export const internalError = (
  message = "Something went wrong on our side. Try again later.",
  options?: { cause?: unknown },
) => new AppError("internal", message, options);

export const rateLimited = (message = "Too many requests. Please slow down.") =>
  new AppError("rate_limited", message);

/** A request body larger than the API accepts. Mapped to 413. */
export const payloadTooLarge = (message = "The request body is too large.") =>
  new AppError("payload_too_large", message);

/**
 * The service cannot do this right now through no fault of the caller (a
 * missing or changed server secret). Mapped to 503. `message` is shown to
 * visitors, so it names no setting and no cause: the cause goes to the log.
 */
export const unavailable = (
  message = "This is unavailable right now. Contact the site owner.",
  options?: { cause?: unknown },
) => new AppError("unavailable", message, options);
