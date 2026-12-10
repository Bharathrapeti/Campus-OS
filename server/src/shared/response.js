/**
 * Send a consistent success envelope for all /api/v1 responses.
 */
export function sendSuccess(res, data, { statusCode = 200, meta = undefined } = {}) {
  const payload = { success: true, data };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

/**
 * Send a consistent error envelope without leaking internal details.
 */
export function sendError(
  res,
  { statusCode = 500, code = 'INTERNAL_ERROR', message, fieldErrors }
) {
  const error = { code, message };
  if (fieldErrors) {
    error.fieldErrors = fieldErrors;
  }
  return res.status(statusCode).json({ success: false, error });
}
