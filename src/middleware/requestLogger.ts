/**
 * HTTP request logger middleware using pino-http.
 *
 * Logs every inbound request and its response:
 *   - Method, URL, status code, response time
 *   - Structured JSON in production; pretty-printed in development
 *
 * Sensitive fields (authorization headers) are redacted automatically.
 */

import pinoHttp from 'pino-http';
import { logger } from '../utils/logger';

export const requestLogger = pinoHttp({
  logger,
  // Redact authorization headers to avoid leaking tokens in logs
  redact: ['req.headers.authorization', 'req.headers.cookie'],
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
});
