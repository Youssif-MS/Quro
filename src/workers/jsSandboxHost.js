/**
 * Generates the HTML document (srcdoc) for CodeRun's opaque-origin JavaScript
 * execution sandbox iframe.
 *
 * Security model:
 * - Mounted with sandbox="allow-scripts" (NO allow-same-origin, allow-forms,
 *   allow-popups, allow-top-navigation, allow-modals, allow-downloads).
 * - Browser assigns an opaque ("null") origin, isolating the parent DOM,
 *   cookies, localStorage, sessionStorage, IndexedDB, and app memory via the
 *   Same-Origin Policy.
 * - Meta CSP blocks all network egress (connect-src 'none'), images, frames,
 *   objects, styles, and form actions while allowing Blob Web Workers.
 * - User code executes inside a Blob Web Worker spawned within this opaque
 *   origin, so infinite loops never block the parent UI thread.
 */
export const JS_SANDBOX_CHANNEL = 'coderun-js-sandbox';

export function buildJsSandboxSrcdoc() {
  const csp = [
    "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval' blob:",
    'worker-src blob:',
    "connect-src 'none'",
    "img-src 'none'",
    "style-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
</head>
<body>
<script>
(() => {
  'use strict';
  const CHANNEL = ${JSON.stringify(JS_SANDBOX_CHANNEL)};
  const ALLOWED_STREAMS = new Set(['stdout', 'info', 'warn', 'stderr', 'result']);
  let sessionToken = null;
  let worker = null;
  let workerUrl = null;
  let activeRunId = null;

  function toParent(payload) {
    window.parent.postMessage(
      Object.assign({ channel: CHANNEL, sessionToken }, payload),
      '*'
    );
  }

  function destroyWorker() {
    if (worker) {
      try { worker.terminate(); } catch {}
      worker = null;
    }
    if (workerUrl) {
      try { URL.revokeObjectURL(workerUrl); } catch {}
      workerUrl = null;
    }
  }

  function handleWorkerMessage(event) {
    const msg = event && event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.runId !== activeRunId) return;

    if (msg.type === 'clear') {
      toParent({ type: 'clear', runId: msg.runId });
      return;
    }

    if (msg.type === 'output') {
      if (typeof msg.stream !== 'string' || !ALLOWED_STREAMS.has(msg.stream)) return;
      if (typeof msg.text !== 'string') return;
      toParent({
        type: 'output',
        runId: msg.runId,
        stream: msg.stream,
        text: msg.text.slice(0, 50000),
      });
      return;
    }

    if (msg.type === 'done') {
      const status = msg.status === 'error' ? 'error' : 'success';
      const durationMs =
        typeof msg.durationMs === 'number' && Number.isFinite(msg.durationMs) && msg.durationMs >= 0
          ? msg.durationMs
          : 0;
      toParent({ type: 'done', runId: msg.runId, status, durationMs });
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.channel !== CHANNEL) return;

    if (msg.type === 'init') {
      if (sessionToken !== null) return;
      if (typeof msg.sessionToken !== 'string' || msg.sessionToken.length < 16) return;
      if (typeof msg.workerSource !== 'string') return;
      sessionToken = msg.sessionToken;

      try {
        const blob = new Blob([msg.workerSource], { type: 'text/javascript' });
        workerUrl = URL.createObjectURL(blob);
        worker = new Worker(workerUrl);
        worker.addEventListener('message', handleWorkerMessage);
        worker.addEventListener('error', (err) => {
          toParent({
            type: 'sandbox-error',
            runId: activeRunId,
            message: (err && typeof err.message === 'string' && err.message) || 'JavaScript worker error.',
          });
        });
        toParent({ type: 'ready' });
      } catch (err) {
        destroyWorker();
        toParent({
          type: 'sandbox-error',
          runId: activeRunId,
          message: (err && err.message) || 'Unable to start isolated JavaScript worker inside sandbox.',
        });
      }
      return;
    }

    if (sessionToken === null || msg.sessionToken !== sessionToken) return;

    if (msg.type === 'terminate') {
      destroyWorker();
      activeRunId = null;
      return;
    }

    if (msg.type === 'run') {
      if (!worker) {
        toParent({
          type: 'sandbox-error',
          runId: msg.runId,
          message: 'JavaScript execution worker is unavailable.',
        });
        return;
      }
      if (typeof msg.runId !== 'number' || typeof msg.code !== 'string') return;
      activeRunId = msg.runId;
      worker.postMessage({ type: 'run', runId: msg.runId, code: msg.code });
    }
  });

  window.parent.postMessage({ channel: CHANNEL, type: 'boot' }, '*');
})();
<\/script>
</body>
</html>`;
}
