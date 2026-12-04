export function reportError(error: Error, context: Record<string, unknown> = {}) {
  // Placeholder for error reporting — wire this up to your own logging/error
  // tracking service (Sentry, LogRocket, a custom endpoint, etc.) as needed.
  console.error("Unhandled app error:", error.message, context);
}
