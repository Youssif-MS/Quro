import jsWorkerSource from './workers/js.worker.js?raw';
import pyWorkerSource from './workers/py.worker.js?raw';
import { JS_SANDBOX_CHANNEL, buildJsSandboxSrcdoc } from './workers/jsSandboxHost.js';
import { PY_SANDBOX_CHANNEL, buildPySandboxSrcdoc } from './workers/pySandboxHost.js';

const PYODIDE_LOAD_TIMEOUT_MS = 45000;
const SANDBOX_BOOT_TIMEOUT_MS = 5000;
const MAX_OUTPUT_CHARS = 50000;

const ALLOWED_STREAMS = new Set(['stdout', 'info', 'warn', 'stderr', 'result']);
const ALLOWED_PY_RUNTIME_STATES = new Set(['idle', 'loading', 'ready', 'error']);

function createSessionToken() {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createSandboxIframe(srcdoc, title) {
  const iframe = document.createElement('iframe');
  iframe.className = 'sandbox-iframe';
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.setAttribute('tabindex', '-1');
  iframe.setAttribute('title', title);
  iframe.srcdoc = srcdoc;
  return iframe;
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Validates execution output messages coming from either sandboxed iframe.
 */
export function validateRuntimeOutputMessage(msg, expectedRunId) {
  if (!isPlainObject(msg)) return null;
  if (typeof msg.runId !== 'number' || msg.runId !== expectedRunId) return null;

  if (msg.type === 'clear') {
    return { type: 'clear', runId: msg.runId };
  }

  if (msg.type === 'output') {
    if (typeof msg.stream !== 'string' || !ALLOWED_STREAMS.has(msg.stream)) return null;
    if (typeof msg.text !== 'string') return null;
    return {
      type: 'output',
      runId: msg.runId,
      stream: msg.stream,
      text: msg.text.length > MAX_OUTPUT_CHARS ? msg.text.slice(0, MAX_OUTPUT_CHARS) : msg.text,
    };
  }

  if (msg.type === 'done') {
    if (msg.status !== 'success' && msg.status !== 'error') return null;
    const durationMs =
      typeof msg.durationMs === 'number' && Number.isFinite(msg.durationMs) && msg.durationMs >= 0
        ? msg.durationMs
        : 0;
    return { type: 'done', runId: msg.runId, status: msg.status, durationMs };
  }

  return null;
}

export class CodeRunner {
  constructor({ onOutput, onClear, onRuntimeStatus, onFinish }) {
    this.onOutput = onOutput;
    this.onClear = onClear;
    this.onRuntimeStatus = onRuntimeStatus;
    this.onFinish = onFinish;

    // JavaScript: opaque-origin sandboxed iframe + internal Blob Web Worker
    this.jsIframe = null;
    this.jsSessionToken = null;
    this.jsBootTimeoutHandle = null;
    this.pendingJsRun = null;

    // Python: opaque-origin sandboxed iframe + internal Blob Web Worker (Pyodide)
    this.pyIframe = null;
    this.pySessionToken = null;
    this.pySandboxReady = false;
    this.pyBootTimeoutHandle = null;
    this.pyLoadTimeoutHandle = null;
    this.pyPreloadQueued = false;
    this.pendingPyRun = null;
    this.pyRuntimeState = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'

    this.boundMessageHandler = (event) => this._handleSandboxMessage(event);
    window.addEventListener('message', this.boundMessageHandler);

    this.activeRunId = 0;
    this.activeLanguage = null;
    this.timeoutHandle = null;
    this.pendingTimeoutMs = 10000;
    this.isRunning = false;
  }

  // ==========================================================================
  // Unified Opaque-Origin Message Router
  // ==========================================================================
  _handleSandboxMessage(event) {
    // Only accept messages from opaque ("null") origin sandboxed iframes
    if (event.origin !== 'null') return;
    const raw = event.data;
    if (!isPlainObject(raw) || typeof raw.channel !== 'string') return;

    if (raw.channel === JS_SANDBOX_CHANNEL) {
      if (this.jsIframe && event.source === this.jsIframe.contentWindow) {
        this._handleJsMessage(raw);
      }
      return;
    }

    if (raw.channel === PY_SANDBOX_CHANNEL) {
      if (this.pyIframe && event.source === this.pyIframe.contentWindow) {
        this._handlePyMessage(raw);
      }
    }
  }

  // ==========================================================================
  // JavaScript Sandbox Lifecycle (Fresh Opaque Iframe per Run)
  // ==========================================================================
  _destroyJsSandbox() {
    if (this.jsBootTimeoutHandle) {
      clearTimeout(this.jsBootTimeoutHandle);
      this.jsBootTimeoutHandle = null;
    }
    if (this.jsIframe) {
      try {
        if (this.jsIframe.contentWindow && this.jsSessionToken) {
          this.jsIframe.contentWindow.postMessage(
            {
              channel: JS_SANDBOX_CHANNEL,
              type: 'terminate',
              sessionToken: this.jsSessionToken,
            },
            '*'
          );
        }
      } catch {
        // Ignore detached iframe errors
      }
      this.jsIframe.remove();
      this.jsIframe = null;
    }
    this.jsSessionToken = null;
    this.pendingJsRun = null;
  }

  _runInJsSandbox(runId, code, timeoutMs) {
    this._destroyJsSandbox();

    const sessionToken = createSessionToken();
    const iframe = createSandboxIframe(buildJsSandboxSrcdoc(), 'JavaScript execution sandbox');

    this.jsIframe = iframe;
    this.jsSessionToken = sessionToken;
    this.pendingJsRun = { runId, code };

    this.jsBootTimeoutHandle = setTimeout(() => {
      if (this.jsIframe !== iframe || !this.isRunning || this.activeRunId !== runId) return;
      this._clearTimeout();
      this._destroyJsSandbox();
      this.isRunning = false;
      this.activeLanguage = null;
      this.onOutput(
        'stderr',
        'JavaScript sandbox failed to initialize in time. Your browser may block sandboxed workers.'
      );
      this.onFinish({ status: 'error', durationMs: 0 });
    }, SANDBOX_BOOT_TIMEOUT_MS);

    this._startTimeout(timeoutMs);
    document.body.appendChild(iframe);
  }

  _handleJsMessage(raw) {
    if (raw.type === 'boot') {
      if (!this.jsSessionToken || !this.jsIframe?.contentWindow) return;
      this.jsIframe.contentWindow.postMessage(
        {
          channel: JS_SANDBOX_CHANNEL,
          type: 'init',
          sessionToken: this.jsSessionToken,
          workerSource: jsWorkerSource,
        },
        '*'
      );
      return;
    }

    if (!this.jsSessionToken || raw.sessionToken !== this.jsSessionToken) return;

    if (raw.type === 'ready') {
      if (this.jsBootTimeoutHandle) {
        clearTimeout(this.jsBootTimeoutHandle);
        this.jsBootTimeoutHandle = null;
      }
      if (
        this.pendingJsRun &&
        this.pendingJsRun.runId === this.activeRunId &&
        this.jsIframe?.contentWindow
      ) {
        const { runId, code } = this.pendingJsRun;
        this.pendingJsRun = null;
        this.jsIframe.contentWindow.postMessage(
          {
            channel: JS_SANDBOX_CHANNEL,
            type: 'run',
            sessionToken: this.jsSessionToken,
            runId,
            code,
          },
          '*'
        );
      }
      return;
    }

    if (raw.type === 'sandbox-error') {
      if (!this.isRunning || this.activeLanguage !== 'javascript') return;
      if (raw.runId !== null && raw.runId !== this.activeRunId) return;
      const message =
        typeof raw.message === 'string' && raw.message.trim()
          ? raw.message.slice(0, 4000)
          : 'JavaScript sandbox encountered a fatal error.';
      this._clearTimeout();
      this._destroyJsSandbox();
      this.isRunning = false;
      this.activeLanguage = null;
      this.onOutput('stderr', message);
      this.onFinish({ status: 'error', durationMs: 0 });
      return;
    }

    if (this.activeLanguage !== 'javascript') return;
    const validated = validateRuntimeOutputMessage(raw, this.activeRunId);
    if (!validated) return;

    if (validated.type === 'clear') {
      this.onClear();
      return;
    }

    if (validated.type === 'output') {
      this.onOutput(validated.stream, validated.text);
      return;
    }

    if (validated.type === 'done') {
      this._clearTimeout();
      this._destroyJsSandbox();
      this.isRunning = false;
      this.activeLanguage = null;
      this.onFinish({ status: validated.status, durationMs: validated.durationMs });
    }
  }

  // ==========================================================================
  // Python Sandbox Lifecycle (Cached Opaque Iframe + Pyodide Worker)
  // ==========================================================================
  _destroyPySandbox() {
    if (this.pyBootTimeoutHandle) {
      clearTimeout(this.pyBootTimeoutHandle);
      this.pyBootTimeoutHandle = null;
    }
    this._clearPyLoadTimeout();
    if (this.pyIframe) {
      try {
        if (this.pyIframe.contentWindow && this.pySessionToken) {
          this.pyIframe.contentWindow.postMessage(
            {
              channel: PY_SANDBOX_CHANNEL,
              type: 'terminate',
              sessionToken: this.pySessionToken,
            },
            '*'
          );
        }
      } catch {
        // Ignore detached iframe errors
      }
      this.pyIframe.remove();
      this.pyIframe = null;
    }
    this.pySessionToken = null;
    this.pySandboxReady = false;
    this.pyPreloadQueued = false;
    this.pendingPyRun = null;
  }

  _ensurePySandbox() {
    if (this.pyIframe) return;
    const sessionToken = createSessionToken();
    const iframe = createSandboxIframe(buildPySandboxSrcdoc(), 'Python execution sandbox');
    this.pyIframe = iframe;
    this.pySessionToken = sessionToken;
    this.pySandboxReady = false;

    this.pyBootTimeoutHandle = setTimeout(() => {
      if (this.pyIframe !== iframe || this.pySandboxReady) return;
      const wasActive = this.activeLanguage === 'python' && this.isRunning;
      this._clearTimeout();
      this._destroyPySandbox();
      this.pyRuntimeState = 'error';
      this.onRuntimeStatus('python', 'error', 'Python sandbox failed to initialize');
      if (wasActive) {
        this.isRunning = false;
        this.activeLanguage = null;
        this.onOutput(
          'stderr',
          'Python sandbox failed to initialize in time. Your browser may block sandboxed workers.'
        );
        this.onFinish({ status: 'error', durationMs: 0 });
      }
    }, SANDBOX_BOOT_TIMEOUT_MS);

    document.body.appendChild(iframe);
  }

  _handlePyMessage(raw) {
    if (raw.type === 'boot') {
      if (!this.pySessionToken || !this.pyIframe?.contentWindow) return;
      this.pyIframe.contentWindow.postMessage(
        {
          channel: PY_SANDBOX_CHANNEL,
          type: 'init',
          sessionToken: this.pySessionToken,
          workerSource: pyWorkerSource,
        },
        '*'
      );
      return;
    }

    if (!this.pySessionToken || raw.sessionToken !== this.pySessionToken) return;

    if (raw.type === 'ready') {
      if (this.pyBootTimeoutHandle) {
        clearTimeout(this.pyBootTimeoutHandle);
        this.pyBootTimeoutHandle = null;
      }
      this.pySandboxReady = true;

      if (this.pendingPyRun && this.pendingPyRun.runId === this.activeRunId && this.pyIframe?.contentWindow) {
        const { runId, code } = this.pendingPyRun;
        this.pendingPyRun = null;
        this.pyPreloadQueued = false;
        this.pyIframe.contentWindow.postMessage(
          {
            channel: PY_SANDBOX_CHANNEL,
            type: 'run',
            sessionToken: this.pySessionToken,
            runId,
            code,
          },
          '*'
        );
      } else if (this.pyPreloadQueued && this.pyIframe?.contentWindow) {
        this.pyPreloadQueued = false;
        this.pyIframe.contentWindow.postMessage(
          {
            channel: PY_SANDBOX_CHANNEL,
            type: 'preload',
            sessionToken: this.pySessionToken,
          },
          '*'
        );
      }
      return;
    }

    if (raw.type === 'runtime-status') {
      if (typeof raw.state !== 'string' || !ALLOWED_PY_RUNTIME_STATES.has(raw.state)) return;
      const message = typeof raw.message === 'string' ? raw.message.slice(0, 500) : '';
      this.pyRuntimeState = raw.state;
      if (raw.state === 'loading') {
        this._clearTimeout();
        this._startPyLoadTimeout();
      } else {
        this._clearPyLoadTimeout();
        if (raw.state === 'ready' && this.isRunning && this.activeLanguage === 'python') {
          this._startTimeout(this.pendingTimeoutMs);
        }
      }
      this.onRuntimeStatus('python', raw.state, message);
      return;
    }

    if (raw.type === 'sandbox-error') {
      const wasActive = this.activeLanguage === 'python' && this.isRunning;
      const message =
        typeof raw.message === 'string' && raw.message.trim()
          ? raw.message.slice(0, 4000)
          : 'Python sandbox encountered a fatal error.';
      this._clearTimeout();
      this._destroyPySandbox();
      this.pyRuntimeState = 'error';
      this.onRuntimeStatus('python', 'error', 'Python runtime error');
      if (wasActive) {
        this.isRunning = false;
        this.activeLanguage = null;
        this.onOutput('stderr', message);
        this.onFinish({ status: 'error', durationMs: 0 });
      }
      return;
    }

    if (this.activeLanguage !== 'python') return;
    const validated = validateRuntimeOutputMessage(raw, this.activeRunId);
    if (!validated) return;

    if (validated.type === 'clear') {
      this.onClear();
      return;
    }

    if (validated.type === 'output') {
      this.onOutput(validated.stream, validated.text);
      return;
    }

    if (validated.type === 'done') {
      this._clearTimeout();
      this.isRunning = false;
      this.activeLanguage = null;
      this.onFinish({ status: validated.status, durationMs: validated.durationMs });
    }
  }

  _startPyLoadTimeout() {
    this._clearPyLoadTimeout();
    this.pyLoadTimeoutHandle = setTimeout(() => {
      if (this.pyRuntimeState !== 'loading') return;
      const wasActive = this.activeLanguage === 'python' && this.isRunning;
      this._clearTimeout();
      this._destroyPySandbox();
      this.pyRuntimeState = 'error';
      this.onRuntimeStatus('python', 'error', 'Python runtime load timed out');
      if (wasActive) {
        this.isRunning = false;
        this.activeLanguage = null;
        this.onOutput(
          'stderr',
          'Timed out downloading Pyodide WebAssembly runtime from CDN. Check your connection and try again.'
        );
        this.onFinish({ status: 'timeout', durationMs: PYODIDE_LOAD_TIMEOUT_MS });
      }
    }, PYODIDE_LOAD_TIMEOUT_MS);
  }

  _clearPyLoadTimeout() {
    if (this.pyLoadTimeoutHandle) {
      clearTimeout(this.pyLoadTimeoutHandle);
      this.pyLoadTimeoutHandle = null;
    }
  }

  // ==========================================================================
  // Shared Execution Controls
  // ==========================================================================
  _startTimeout(timeoutMs) {
    this._clearTimeout();
    if (!timeoutMs || timeoutMs <= 0) return;

    this.timeoutHandle = setTimeout(() => {
      if (!this.isRunning) return;
      const lang = this.activeLanguage;
      this.stop({ silent: true });
      this.onOutput(
        'stderr',
        `Execution timed out after ${(timeoutMs / 1000).toFixed(0)}s. Possible infinite loop detected.`
      );
      this.onFinish({ status: 'timeout', durationMs: timeoutMs });
      if (lang === 'python') {
        this.pyRuntimeState = 'idle';
        this.onRuntimeStatus('python', 'idle', 'Python 3 will reload on next run');
      }
    }, timeoutMs);
  }

  _clearTimeout() {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
  }

  preloadPython() {
    if (this.pyRuntimeState !== 'idle') return;
    try {
      this._ensurePySandbox();
    } catch (err) {
      this.pyRuntimeState = 'error';
      this.onRuntimeStatus('python', 'error', err?.message || 'Unable to start Python sandbox.');
      return;
    }
    this.pyRuntimeState = 'loading';
    this._startPyLoadTimeout();
    this.onRuntimeStatus('python', 'loading', 'Loading Python runtime...');
    if (this.pySandboxReady && this.pyIframe?.contentWindow) {
      this.pyIframe.contentWindow.postMessage(
        {
          channel: PY_SANDBOX_CHANNEL,
          type: 'preload',
          sessionToken: this.pySessionToken,
        },
        '*'
      );
    } else {
      this.pyPreloadQueued = true;
    }
  }

  run(language, code, timeoutMs = 10000) {
    if (this.isRunning) {
      this.stop({ silent: true });
    }

    this.activeRunId += 1;
    this.activeLanguage = language;
    this.isRunning = true;
    this.pendingTimeoutMs = timeoutMs;

    if (language === 'javascript') {
      try {
        this._runInJsSandbox(this.activeRunId, code, timeoutMs);
      } catch (err) {
        this._clearTimeout();
        this._destroyJsSandbox();
        this.isRunning = false;
        this.activeLanguage = null;
        this.onOutput('stderr', `Unable to create isolated JavaScript sandbox.\n${err?.message || err}`);
        this.onFinish({ status: 'error', durationMs: 0 });
      }
      return;
    }

    if (language === 'python') {
      try {
        this._ensurePySandbox();
      } catch (err) {
        this._clearTimeout();
        this._destroyPySandbox();
        this.isRunning = false;
        this.activeLanguage = null;
        this.pyRuntimeState = 'error';
        this.onRuntimeStatus('python', 'error', 'Unable to start Python sandbox.');
        this.onOutput('stderr', `Unable to create isolated Python sandbox.\n${err?.message || err}`);
        this.onFinish({ status: 'error', durationMs: 0 });
        return;
      }

      if (this.pyRuntimeState === 'ready') {
        this._startTimeout(timeoutMs);
      } else {
        this._startPyLoadTimeout();
      }

      if (this.pySandboxReady && this.pyIframe?.contentWindow) {
        this.pyIframe.contentWindow.postMessage(
          {
            channel: PY_SANDBOX_CHANNEL,
            type: 'run',
            sessionToken: this.pySessionToken,
            runId: this.activeRunId,
            code,
          },
          '*'
        );
      } else {
        this.pendingPyRun = { runId: this.activeRunId, code };
      }
    }
  }

  stop({ silent = false } = {}) {
    if (!this.isRunning) return;
    const lang = this.activeLanguage;
    this._clearTimeout();
    this._clearPyLoadTimeout();
    this.isRunning = false;
    this.activeLanguage = null;
    this.activeRunId += 1;

    if (lang === 'javascript') {
      this._destroyJsSandbox();
    } else if (lang === 'python') {
      this._destroyPySandbox();
      this.pyRuntimeState = 'idle';
      this.onRuntimeStatus('python', 'idle', 'Runtime reset');
    }

    if (!silent) {
      this.onOutput('warn', 'Execution stopped by user.');
      this.onFinish({ status: 'stopped', durationMs: 0 });
    }
  }

  dispose() {
    this._clearTimeout();
    this._clearPyLoadTimeout();
    window.removeEventListener('message', this.boundMessageHandler);
    this._destroyJsSandbox();
    this._destroyPySandbox();
    this.pyRuntimeState = 'idle';
    this.isRunning = false;
    this.activeLanguage = null;
  }
}
