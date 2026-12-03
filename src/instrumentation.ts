export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startTelemetry } = await import('./lib/observability/start');
    startTelemetry('context-web');
  }
}
