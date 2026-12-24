/**
 * Isolated Web Worker for JavaScript execution.
 * Runs off the main UI thread with no DOM access and never uses eval() in the main context.
 *
 * Security note: Shadowing worker globals inside AsyncFunction provides defense-in-depth
 * against accidental access, NOT a hard cryptographic/OS sandbox. True untrusted-code
 * isolation requires a separate origin iframe sandbox or server-side container.
 */
(() => {
  'use strict';

  const MAX_OUTPUT_LINES = 2000;
  const post = self.postMessage.bind(self);

  // Prevent user code from loading arbitrary external worker scripts on the global scope.
  try {
    Object.defineProperty(self, 'importScripts', {
      value: undefined,
      writable: false,
      configurable: false,
    });
  } catch {
    try {
      self.importScripts = undefined;
    } catch {
      // Ignore if non-configurable
    }
  }

  let activeEmitOutput = null;

  self.addEventListener('unhandledrejection', (event) => {
    event.preventDefault?.();
    if (activeEmitOutput) {
      activeEmitOutput('stderr', `UnhandledPromiseRejection: ${cleanErrorStack(event.reason)}`);
    }
  });

  function safeGetProp(obj, key) {
    try {
      return obj[key];
    } catch (err) {
      return `[Thrown: ${err?.message || err}]`;
    }
  }

  function formatValue(value, depth = 0, seen = new WeakSet()) {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';

    const type = typeof value;
    if (type === 'string') return depth === 0 ? value : JSON.stringify(value);
    if (type === 'number') {
      if (Object.is(value, -0)) return '-0';
      return String(value);
    }
    if (type === 'boolean') return String(value);
    if (type === 'bigint') return `${value.toString()}n`;
    if (type === 'symbol') return value.toString();
    if (type === 'function') {
      const fnName = value.name || 'anonymous';
      return `[Function: ${fnName}]`;
    }

    if (value instanceof Error) {
      return value.stack || `${value.name}: ${value.message}`;
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
    }
    if (value instanceof RegExp) {
      return value.toString();
    }

    if (depth > 4) {
      return Array.isArray(value) ? '[Array]' : '[Object]';
    }

    if (seen.has(value)) return '[Circular]';
    seen.add(value);

    if (value instanceof Map) {
      const entries = [];
      for (const [k, v] of value.entries()) {
        entries.push(`${formatValue(k, depth + 1, seen)} => ${formatValue(v, depth + 1, seen)}`);
        if (entries.length >= 40) {
          entries.push('...');
          break;
        }
      }
      return `Map(${value.size}) { ${entries.join(', ')} }`;
    }

    if (value instanceof Set) {
      const items = [];
      for (const v of value.values()) {
        items.push(formatValue(v, depth + 1, seen));
        if (items.length >= 40) {
          items.push('...');
          break;
        }
      }
      return `Set(${value.size}) { ${items.join(', ')} }`;
    }

    if (value instanceof DataView) {
      const bytes = [];
      const limit = Math.min(value.byteLength, 30);
      for (let i = 0; i < limit; i += 1) {
        bytes.push(value.getUint8(i).toString(16).padStart(2, '0'));
      }
      const suffix = value.byteLength > 30 ? ' ...' : '';
      return `DataView(${value.byteLength}) <${bytes.join(' ')}${suffix}>`;
    }

    if (ArrayBuffer.isView(value)) {
      const name = value.constructor?.name || 'TypedArray';
      const arr = Array.from(value.slice ? value.slice(0, 30) : []);
      const suffix = value.length > 30 ? ', ...' : '';
      return `${name}(${value.length}) [ ${arr.join(', ')}${suffix} ]`;
    }

    if (Array.isArray(value)) {
      const items = value
        .slice(0, 100)
        .map((item) => formatValue(item, depth + 1, seen));
      if (value.length > 100) {
        items.push(`... ${value.length - 100} more items`);
      }
      return `[ ${items.join(', ')} ]`;
    }

    const keys = Object.keys(value);
    if (keys.length === 0) return '{}';
    const pairs = keys
      .slice(0, 50)
      .map((k) => `${k}: ${formatValue(safeGetProp(value, k), depth + 1, seen)}`);
    if (keys.length > 50) {
      pairs.push(`... ${keys.length - 50} more keys`);
    }
    return `{ ${pairs.join(', ')} }`;
  }

  function formatTable(data) {
    if (!data || typeof data !== 'object') {
      return formatValue(data);
    }

    const isArray = Array.isArray(data);
    const entries = isArray
      ? data.slice(0, 50).map((v, i) => [String(i), v])
      : Object.entries(data).slice(0, 50);

    if (entries.length === 0) return '(empty table)';

    const allObjects = entries.every(([, v]) => v && typeof v === 'object' && !Array.isArray(v));
    const colSet = new Set();

    if (allObjects) {
      entries.forEach(([, v]) => Object.keys(v).forEach((k) => colSet.add(k)));
    }
    const cols = allObjects ? ['(index)', ...Array.from(colSet).slice(0, 12)] : ['(index)', 'Values'];

    const rows = entries.map(([idx, val]) => {
      if (allObjects) {
        return cols.map((c) => (c === '(index)' ? idx : formatValue(safeGetProp(val, c), 1)));
      }
      return [idx, formatValue(val, 1)];
    });

    const widths = cols.map((col, ci) =>
      Math.min(
        40,
        Math.max(col.length, ...rows.map((r) => String(r[ci] ?? '').length))
      )
    );

    const pad = (str, w) => {
      const s = String(str ?? '');
      return s.length > w ? s.slice(0, w - 1) + '…' : s.padEnd(w, ' ');
    };

    const border = '+' + widths.map((w) => '-'.repeat(w + 2)).join('+') + '+';
    const header = '| ' + cols.map((c, i) => pad(c, widths[i])).join(' | ') + ' |';
    const body = rows.map(
      (r) => '| ' + r.map((cell, i) => pad(cell, widths[i])).join(' | ') + ' |'
    );

    return [border, header, border, ...body, border].join('\n');
  }

  function cleanErrorStack(error) {
    if (!error) return 'Unknown error';
    if (typeof error === 'string') return error;
    const name = error.name || 'Error';
    const message = error.message || String(error);
    const rawStack = typeof error.stack === 'string' ? error.stack : '';

    if (!rawStack) return `${name}: ${message}`;

    const lines = rawStack.split('\n');
    const cleaned = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Always keep the error header line (e.g. "Error: boom")
      if (i === 0) {
        cleaned.push(line);
        continue;
      }

      // Skip internal harness frames (AsyncFunction / runUserCode wrapper) unless
      // the frame ends with the inner user-code ", <anonymous>:LINE:COL" location
      const innerAnonMatch = line.match(/, <anonymous>:(\d+):(\d+)\)?$/);
      if (innerAnonMatch) {
        // V8 AsyncFunction wraps code with a 3-line header before user line 1
        const adjusted = Math.max(1, Number(innerAnonMatch[1]) - 3);
        cleaned.push(`    at main.js:${adjusted}:${innerAnonMatch[2]}`);
        continue;
      }

      if (
        line.includes('runUserCode') ||
        line.includes('AsyncFunction') ||
        line.includes('/workers/') ||
        line.includes('worker.js') ||
        line.includes('blob:') ||
        line.includes('evalmachine') ||
        line.includes('processTicksAndRejections')
      ) {
        continue;
      }

      const anonMatch = line.match(/<anonymous>:(\d+):(\d+)\)?$/);
      if (anonMatch) {
        const adjusted = Math.max(1, Number(anonMatch[1]) - 3);
        cleaned.push(`    at main.js:${adjusted}:${anonMatch[2]}`);
        continue;
      }

      cleaned.push(line);
    }
    return cleaned.join('\n').trim() || `${name}: ${message}`;
  }

  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  // Shadow unnecessary worker capabilities in user scope as defense-in-depth
  const SHADOWED_GLOBALS = [
    'postMessage',
    'onmessage',
    'onmessageerror',
    'close',
    'importScripts',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'EventSource',
    'BroadcastChannel',
    'caches',
    'indexedDB',
    'self',
    'globalThis',
  ];

  self.addEventListener('message', async (event) => {
    const data = event.data;
    if (!data || data.type !== 'run') return;

    const { runId, code } = data;
    let outputCount = 0;
    let truncated = false;
    const timers = new Map();

    const emitOutput = (stream, text) => {
      if (truncated) return;
      outputCount += 1;
      if (outputCount > MAX_OUTPUT_LINES) {
        truncated = true;
        post({
          type: 'output',
          runId,
          stream: 'warn',
          text: `Output limit reached (${MAX_OUTPUT_LINES} lines). Further output was truncated.`,
        });
        return;
      }
      post({ type: 'output', runId, stream, text });
    };

    const formatArgs = (args) => args.map((arg) => formatValue(arg, 0)).join(' ');

    const sandboxConsole = Object.freeze({
      log: (...args) => emitOutput('stdout', formatArgs(args)),
      info: (...args) => emitOutput('info', formatArgs(args)),
      debug: (...args) => emitOutput('stdout', formatArgs(args)),
      warn: (...args) => emitOutput('warn', formatArgs(args)),
      error: (...args) => emitOutput('stderr', formatArgs(args)),
      dir: (obj) => emitOutput('stdout', formatValue(obj, 0)),
      table: (tableData) => emitOutput('stdout', formatTable(tableData)),
      clear: () => post({ type: 'clear', runId }),
      assert: (condition, ...args) => {
        if (!condition) {
          const msg = args.length ? formatArgs(args) : 'Assertion failed';
          emitOutput('stderr', `AssertionError: ${msg}`);
        }
      },
      time: (label = 'default') => {
        timers.set(String(label), performance.now());
      },
      timeEnd: (label = 'default') => {
        const key = String(label);
        if (!timers.has(key)) {
          emitOutput('warn', `Timer '${key}' does not exist`);
          return;
        }
        const elapsed = performance.now() - timers.get(key);
        timers.delete(key);
        emitOutput('info', `${key}: ${elapsed.toFixed(2)} ms`);
      },
    });

    activeEmitOutput = emitOutput;
    const startTime = performance.now();
    let hasError = false;

    try {
      const runUserCode = new AsyncFunction(
        'console',
        ...SHADOWED_GLOBALS,
        `"use strict";\n${code}\n`
      );
      const returnValue = await runUserCode(
        sandboxConsole,
        ...SHADOWED_GLOBALS.map(() => undefined)
      );

      if (returnValue !== undefined) {
        emitOutput('result', formatValue(returnValue, 0));
      }
    } catch (err) {
      hasError = true;
      emitOutput('stderr', cleanErrorStack(err));
    } finally {
      activeEmitOutput = null;
      timers.clear();
    }

    const durationMs = performance.now() - startTime;
    post({
      type: 'done',
      runId,
      status: hasError ? 'error' : 'success',
      durationMs,
    });
  });
})();
