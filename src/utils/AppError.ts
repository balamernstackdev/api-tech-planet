export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public code?: string;
  public errors?: any[];

  constructor(message: string, statusCode: number = 500, code?: string | any[], errors?: any[]) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    // Support both old signature (message, status, errors[]) and new (message, status, code, errors[])
    if (Array.isArray(code)) {
      this.errors = code;
      this.code = undefined;
    } else {
      this.code = code;
      this.errors = errors;
    }

    Error.captureStackTrace(this, this.constructor);
  }
}
