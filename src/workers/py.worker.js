/**
 * Dedicated classic Web Worker for Python 3 execution via Pyodide (WebAssembly).
 * Runs off the main UI thread so WASM initialization and long computations never freeze the UI.
 */
/* global importScripts, loadPyodide */
(() => {
  'use strict';

  const PYODIDE_VERSION = '0.26.4';
  const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
  const MAX_OUTPUT_LINES = 2000;

  let pyodide = null;
  let pyodidePromise = null;

  // Prefer the browser's persistent HTTP cache for Pyodide assets.
  // This lets repeat visits reuse cached CDN files instead of downloading
  // the WebAssembly runtime and standard library again.
  const nativeFetch = self.fetch.bind(self);
  self.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url;
    if (typeof url === 'string' && url.startsWith(PYODIDE_CDN)) {
      return nativeFetch(input, { ...init, cache: 'force-cache' });
    }
    return nativeFetch(input, init);
  };

  async function ensurePyodide() {
    if (pyodide) return pyodide;
    if (pyodidePromise) return pyodidePromise;

    pyodidePromise = (async () => {
      self.postMessage({
        type: 'runtime-status',
        state: 'loading',
        message: `Loading Python ${PYODIDE_VERSION} runtime (WebAssembly)...`,
      });

      importScripts(`${PYODIDE_CDN}pyodide.js`);
      if (typeof loadPyodide !== 'function') {
        throw new Error('Pyodide loader failed to initialize from CDN.');
      }

      const instance = await loadPyodide({
        indexURL: PYODIDE_CDN,
      });

      pyodide = instance;
      self.postMessage({
        type: 'runtime-status',
        state: 'ready',
        message: 'Python 3 ready',
      });
      return instance;
    })().catch((err) => {
      pyodidePromise = null;
      self.postMessage({
        type: 'runtime-status',
        state: 'error',
        message: err?.message || 'Failed to load Python runtime.',
      });
      throw err;
    });

    return pyodidePromise;
  }

  function formatPythonTraceback(err) {
    const raw = (err?.message || String(err || 'Python runtime error'))
      .replace(/^PythonError:\s*/, '');
    const lines = raw.split('\n');
    const tbIndex = lines.findIndex((l) => l.includes('Traceback (most recent call last):'));
    if (tbIndex === -1) {
      return raw.replaceAll('"<exec>"', '"<main.py>"').trim();
    }

    // Strip internal Pyodide bootstrap frames before the user's <main.py> frame
    const relevant = [lines[tbIndex]];
    let foundUserFrame = false;

    for (let i = tbIndex + 1; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.includes('File "<main.py>"') || line.includes('File "<exec>"')) {
        foundUserFrame = true;
      }
      if (foundUserFrame || !line.trimStart().startsWith('File "/lib/python')) {
        relevant.push(line.replaceAll('"<exec>"', '"<main.py>"'));
      }
    }
    return relevant.join('\n').trim() || raw.trim();
  }

  self.addEventListener('message', async (event) => {
    const data = event.data;
    if (!data) return;

    if (data.type === 'preload') {
      try {
        await ensurePyodide();
      } catch {
        // Error already reported via runtime-status
      }
      return;
    }

    if (data.type !== 'run') return;

    const { runId, code } = data;
    let instance;

    try {
      instance = await ensurePyodide();
    } catch (err) {
      self.postMessage({
        type: 'output',
        runId,
        stream: 'stderr',
        text: `Failed to initialize Pyodide WebAssembly runtime.\nCheck your internet connection and try again.\n\nDetails: ${err?.message || err}`,
      });
      self.postMessage({
        type: 'done',
        runId,
        status: 'error',
        durationMs: 0,
      });
      return;
    }

    let outputCount = 0;
    let truncated = false;

    const emit = (stream, text) => {
      if (truncated || text === '') return;
      outputCount += 1;
      if (outputCount > MAX_OUTPUT_LINES) {
        truncated = true;
        self.postMessage({
          type: 'output',
          runId,
          stream: 'warn',
          text: `Output limit reached (${MAX_OUTPUT_LINES} lines). Further output was truncated.`,
        });
        return;
      }
      self.postMessage({ type: 'output', runId, stream, text });
    };

    instance.setStdout({
      batched: (text) => emit('stdout', text),
    });
    instance.setStderr({
      batched: (text) => emit('stderr', text),
    });

    const startTime = performance.now();
    let hasError = false;

    try {
      instance.globals.set('__coderun_source__', code);
      await instance.runPythonAsync(`
import sys
import builtins

def _coderun_no_input(prompt=""):
    if prompt:
        sys.stdout.write(str(prompt))
        sys.stdout.flush()
    raise RuntimeError(
        "input() is not supported in the non-interactive browser console. "
        "Define test values directly as variables instead."
    )

_coderun_ns = {"__name__": "__main__", "__builtins__": builtins.__dict__.copy()}
_coderun_ns["__builtins__"]["input"] = _coderun_no_input
try:
    _coderun_code = compile(__coderun_source__, "<main.py>", "exec")
    exec(_coderun_code, _coderun_ns)
finally:
    sys.stdout.flush()
    sys.stderr.flush()
    for _k in ("__coderun_source__", "_coderun_code", "_coderun_ns", "_coderun_no_input"):
        globals().pop(_k, None)
`);
    } catch (err) {
      hasError = true;
      emit('stderr', formatPythonTraceback(err));
    } finally {
      try {
        instance.globals.delete('__coderun_source__');
      } catch {
        // Ignore if already removed by Python finally block
      }
    }

    const durationMs = performance.now() - startTime;
    self.postMessage({
      type: 'done',
      runId,
      status: hasError ? 'error' : 'success',
      durationMs,
    });
  });
})();
