// Root error callbacks for createRoot (React 19). React 19 no longer rethrows render errors or logs
// them twice; these log each error once with its component stack. There is no client log service.
export function onUncaughtError(error, errorInfo) {
  console.error("Uncaught error:", error, errorInfo?.componentStack || "");
}

export function onCaughtError(error, errorInfo) {
  console.error("Error caught by an error boundary:", error, errorInfo?.componentStack || "");
}

export const rootErrorHandlers = { onUncaughtError, onCaughtError };
