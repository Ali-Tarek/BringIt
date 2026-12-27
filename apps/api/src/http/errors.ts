export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, details?: unknown) {
    super(code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorBody(code: string, details?: unknown) {
  return details === undefined ? { error: { code } } : { error: { code, details } };
}
