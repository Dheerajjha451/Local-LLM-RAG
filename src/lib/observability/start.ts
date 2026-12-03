import { NodeSDK } from '@opentelemetry/sdk-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';

let sdk: NodeSDK | undefined;
/** Opt in explicitly; OTLP runs locally by default and never sends application data to a hosted service. */
export function startTelemetry(service: 'context-web' | 'context-worker' | 'context-smoke-test') {
  if (sdk || process.env.OTEL_ENABLED !== 'true') return;
  const endpoint = (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://127.0.0.1:4318').replace(
    /\/$/,
    '',
  );
  sdk = new NodeSDK({
    autoDetectResources: false,
    resource: resourceFromAttributes({ 'service.name': service }),
    traceExporter: new OTLPTraceExporter({ url: `${endpoint}/v1/traces` }),
    metricReaders: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({ url: `${endpoint}/v1/metrics` }),
        exportIntervalMillis: 10000,
      }),
    ],
  });
  sdk.start();
}
export async function stopTelemetry() {
  await sdk?.shutdown();
  sdk = undefined;
}
