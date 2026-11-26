export interface ErrorDetail {
  field: string;
  issue: string;
}

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "DEMO_ACCOUNT_RESTRICTED"
  | "CSRF_ORIGIN_MISMATCH"
  | "UNSUPPORTED_CONTENT_TYPE"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DUPLICATE_EMAIL"
  | "DUPLICATE_MEDICINE"
  | "DUPLICATE_BARCODE"
  | "DUPLICATE_REQUEST"
  | "INSUFFICIENT_STOCK"
  | "ALREADY_VOIDED"
  | "DISCOUNT_LIMIT_EXCEEDED"
  | "EXPIRY_IN_PAST"
  | "PAYLOAD_TOO_LARGE"
  | "RATE_LIMITED"
  | "ACCOUNT_LOCKED"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  public readonly status: number;
  public readonly code: ErrorCode;
  public readonly details?: ErrorDetail[];

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details?: ErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
