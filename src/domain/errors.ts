export type ErrorCode =
  | "INVALID_ARGS"
  | "GEOCODE_FAILED"
  | "PROVIDER_UNAVAILABLE"
  | "UPSTREAM_ERROR"
  | "NOT_FOUND";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly exitCode: number;

  constructor(code: ErrorCode, message: string, exitCode = 1) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.exitCode = exitCode;
  }
}
