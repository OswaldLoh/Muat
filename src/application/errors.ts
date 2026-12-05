/**
 * An external service the use case needs is not configured or not reachable (no API key,
 * provider outage). Mapped to HTTP 503 so the UI can offer a manual fallback.
 */
export class ServiceUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ServiceUnavailableError'
  }
}

/** A usage cap was reached (e.g. the daily Hi3D generation limit). Mapped to HTTP 429. */
export class QuotaExceededError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuotaExceededError'
  }
}

/** The request has no valid signed-in session. Mapped to HTTP 401. */
export class UnauthorizedError extends Error {
  constructor(message = 'Sign in to continue') {
    super(message)
    this.name = 'UnauthorizedError'
  }
}
