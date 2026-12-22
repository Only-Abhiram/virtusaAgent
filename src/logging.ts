type LogLevel = "info" | "warn" | "error";

type LogFields = Record<string, string | number | boolean | undefined>;

/** Return a bounded error class name without logging the error message. */
export function safeErrorType(error: unknown): string {
  if (!(error instanceof Error)) return "UnknownError";
  return /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(error.name)
    ? error.name
    : "Error";
}

/** Write a single structured log record containing only explicitly selected fields. */
export function logEvent(
  level: LogLevel,
  event: string,
  fields: LogFields = {},
): void {
  const record = Object.fromEntries(
    Object.entries({ event, ...fields }).filter(([, value]) => value !== undefined),
  );
  console[level](JSON.stringify(record));
}

/** Log a bounded operation outcome and rethrow failures for the caller to handle. */
export async function withLoggedOperation<T>(
  event: string,
  operation: string,
  execute: () => T | Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  try {
    const result = await execute();
    logEvent("info", event, {
      operation,
      outcome: "success",
      durationMs: Date.now() - startedAt,
    });
    return result;
  } catch (error) {
    console.log(error);
    logEvent("error", event, {
      operation,
      outcome: "failure",
      durationMs: Date.now() - startedAt,
      errorType: safeErrorType(error),
    });
    throw error;
  }
}
