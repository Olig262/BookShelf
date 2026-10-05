import type { ErrorRequestHandler } from 'express';

export class ApiError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;
  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const handleApiError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) { next(error); return; }
  let result: ApiError;
  if (error instanceof ApiError) result = error;
  else if (error?.type === 'entity.too.large') result = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Размер запроса превышает 16 KiB.');
  else if (error?.type === 'entity.parse.failed' || error?.status === 400) result = new ApiError(400, 'INVALID_JSON', 'Некорректный JSON.');
  else result = new ApiError(500, 'INTERNAL_ERROR', 'Сервер временно недоступен. Попробуйте снова.');
  response.status(result.status).json({ error: { code: result.code, message: result.message, ...(result.fields ? { fields: result.fields } : {}) } });
};
