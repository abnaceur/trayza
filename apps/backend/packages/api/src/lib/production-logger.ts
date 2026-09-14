import { createHash, randomUUID } from "node:crypto";
/** Native dependencies may interpolate SQL, tokens or guest text into messages.
 * Production logs retain severity and a stable diagnostic fingerprint, never
 * arbitrary dependency messages/stacks. Hall events log explicit safe fields. */
export function productionLogger(
  write: (line: string) => void = (line) => process.stdout.write(line),
) {
  const emit = (level: string, value: unknown) => {
    const message =
      value instanceof Error ? `${value.name}:${value.message}` : String(value);
    write(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        event: `runtime.${level}`,
        diagnostic_id: createHash("sha256")
          .update(message)
          .digest("hex")
          .slice(0, 16),
      }) + "\n",
    );
  };
  return {
    panic: (value: unknown) => emit("panic", value),
    shouldLog: (level: string) =>
      !["debug", "silly", "verbose", "http"].includes(level),
    setLogLevel: (_level: string) => {},
    unsetLogLevel: () => {},
    activity: (message: string) => {
      emit("activity", message);
      return randomUUID();
    },
    progress: (_id: string, message: string) => emit("progress", message),
    error: (message: string | Error, _error?: Error) => emit("error", message),
    failure: (_id: string, message: string) => emit("failure", message),
    success: (_id: string, message: string) => {
      emit("success", message);
      return {};
    },
    silly: (_message: string) => {},
    debug: (_message: string) => {},
    verbose: (_message: string) => {},
    http: (_message: string) => {},
    info: (message: string) => emit("info", message),
    warn: (message: string) => emit("warn", message),
    log: (...args: unknown[]) => emit("log", args[0]),
  };
}
