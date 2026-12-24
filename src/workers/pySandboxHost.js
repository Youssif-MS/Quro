/**
 * Generates the HTML document (srcdoc) for CodeRun's opaque-origin Python 3
 * (Pyodide WebAssembly) execution sandbox iframe.
 *
 * Security model:
 * - Mounted with sandbox="allow-scripts" (NO allow-same-origin, allow-forms,
 *   allow-popups, allow-top-navigation, allow-modals, allow-downloads).
 * - Browser assigns an opaque ("null") origin, isolating the parent DOM,
 *   cookies, localStorage, sessionStorage, IndexedDB, and app memory via the
 *   Same-Origin Policy.
 * - Meta CSP allows ONLY the exact Pyodide v0.26.4 CDN prefix required to
 *   download and compile the WebAssembly runtime and standard library.
 * - Execution runs inside a dedicated Blob Web Worker within this opaque
 *   origin, so heavy computation or infinite loops never block the main UI.
 */
export const PY_SANDBOX_CHANNEL = 'coderun-py-sandbox';
export const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

export function buildPySandboxSrcdoc() {
  const csp = [
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: ${PYODIDE_BASE_URL}`,
    'worker-src blob:',
    `connect-src ${PYODIDE_BASE_URL}`,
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
  const CHANNEL = ${JSON.stringify(PY_SANDBOX_CHANNEL)};
  const ALLOWED_STREAMS = new Set(['stdout', 'info', 'warn', 'stderr', 'result']);
  const ALLOWED_STATES = new Set(['idle', 'loading', 'ready', 'error']);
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

    if (msg.type === 'runtime-status') {
      if (typeof msg.state !== 'string' || !ALLOWED_STATES.has(msg.state)) return;
      const message = typeof msg.message === 'string' ? msg.message.slice(0, 500) : '';
      toParent({ type: 'runtime-status', state: msg.state, message });
      return;
    }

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
            message: (err && typeof err.message === 'string' && err.message) || 'Python worker error.',
          });
        });
        toParent({ type: 'ready' });
      } catch (err) {
        destroyWorker();
        toParent({
          type: 'sandbox-error',
          runId: activeRunId,
          message: (err && err.message) || 'Unable to start isolated Python worker inside sandbox.',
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

    if (msg.type === 'preload') {
      if (!worker) return;
      worker.postMessage({ type: 'preload' });
      return;
    }

    if (msg.type === 'run') {
      if (!worker) {
        toParent({
          type: 'sandbox-error',
          runId: msg.runId,
          message: 'Python execution worker is unavailable.',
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
