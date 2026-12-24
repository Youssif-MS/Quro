export const LANGUAGES = {
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    filename: 'main.js',
    mime: 'text/javascript',
    runtimeNote: 'Runs in an isolated browser Web Worker (ES2023 sandbox).',
    starterCode: `// Welcome to Quro — JavaScript (Isolated Web Worker)
// Press Ctrl+Enter (Cmd+Enter on Mac) to run your code.

function fibonacci(n) {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

const count = 10;
const numbers = fibonacci(count);

console.log(\`First \${count} Fibonacci numbers:\`, numbers);

const summary = numbers.map((value, index) => ({
  index,
  value,
  parity: value % 2 === 0 ? 'even' : 'odd',
}));

console.table(summary.slice(0, 6));

// Async/await works natively inside the worker
const delayedGreeting = await new Promise((resolve) =>
  setTimeout(() => resolve('JavaScript execution finished cleanly.'), 80)
);
console.info(delayedGreeting);
`,
  },
  python: {
    id: 'python',
    label: 'Python 3',
    shortLabel: 'Py',
    filename: 'main.py',
    mime: 'text/x-python',
    runtimeNote: 'Runs locally via Pyodide (Python 3 WebAssembly) in a dedicated Web Worker.',
    starterCode: `# Welcome to Quro — Python 3 (Pyodide WebAssembly)
# Press Ctrl+Enter (Cmd+Enter on Mac) to run your code.

from dataclasses import dataclass


@dataclass
class TaskSummary:
    name: str
    items: int
    total: float

    @property
    def average(self) -> float:
        return self.total / self.items if self.items else 0.0


def fibonacci(n: int) -> list[int]:
    seq = [0, 1]
    while len(seq) < n:
        seq.append(seq[-1] + seq[-2])
    return seq[:n]


numbers = fibonacci(10)
print("First 10 Fibonacci numbers:", numbers)

summary = TaskSummary("Sequence Check", len(numbers), float(sum(numbers)))
print(f"Sum: {int(summary.total)} | Average: {summary.average:.2f}")

squares = {n: n ** 2 for n in numbers[:6] if n > 0}
print("Squares:", squares)
`,
  },
  html: {
    id: 'html',
    label: 'HTML / CSS',
    shortLabel: 'HTML',
    filename: 'index.html',
    mime: 'text/html',
    runtimeNote: 'Renders live inside an opaque-origin sandboxed iframe with a strict CSP.',
    starterCode: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Quro — HTML & CSS Preview</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="card">
    <span class="eyebrow">HTML &amp; CSS Sandbox</span>
    <h1>Build clean interfaces live.</h1>
    <p>
      Edit <code>index.html</code> or switch to <code>styles.css</code> to see
      your layout update instantaneously in an isolated preview.
    </p>
    <div class="stats">
      <div class="stat">
        <strong>0 ms</strong>
        <span>Server setup</span>
      </div>
      <div class="stat">
        <strong>Live</strong>
        <span>Auto-preview</span>
      </div>
      <div class="stat">
        <strong>375px</strong>
        <span>Mobile check</span>
      </div>
    </div>
    <button class="cta" type="button" id="demo-btn">
      Click to test interaction
    </button>
    <p class="hint" id="demo-status"></p>
  </main>

  <script>
    const btn = document.getElementById('demo-btn');
    const status = document.getElementById('demo-status');
    let clicks = 0;
    btn.addEventListener('click', () => {
      clicks += 1;
      status.textContent = clicks === 1
        ? 'Clicked 1 time.'
        : 'Clicked ' + clicks + ' times.';
    });
  </script>
</body>
</html>
`,
    starterCss: `/* styles.css — automatically linked to index.html in preview */

:root {
  color-scheme: light;
  --bg: #f4f6f9;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #475569;
  --accent: #2563eb;
  --accent-hover: #1d4ed8;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
}

.card {
  width: 100%;
  max-width: 440px;
  padding: 28px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
}

.eyebrow {
  display: inline-block;
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--accent);
}

h1 {
  margin: 0 0 10px;
  font-size: 24px;
  line-height: 1.25;
  letter-spacing: -0.02em;
}

p {
  margin: 0 0 20px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--muted);
}

code {
  padding: 2px 5px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12.5px;
  background: #f1f5f9;
  border-radius: 4px;
  color: var(--text);
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
  margin-bottom: 20px;
}

.stat {
  padding: 12px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  text-align: center;
}

.stat strong {
  display: block;
  font-size: 15px;
  color: var(--text);
}

.stat span {
  font-size: 11.5px;
  color: var(--muted);
}

.cta {
  width: 100%;
  height: 40px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #ffffff;
  background: var(--accent);
  cursor: pointer;
  transition: background 140ms ease, transform 100ms ease;
}

.cta:hover {
  background: var(--accent-hover);
}

.cta:active {
  transform: scale(0.985);
}

.hint {
  min-height: 18px;
  margin: 10px 0 0;
  font-size: 12.5px;
  text-align: center;
  color: var(--muted);
}
`,
  },
};

export const WEB_FILES = {
  html: {
    id: 'html',
    filename: 'index.html',
    mime: 'text/html',
    starterCode: LANGUAGES.html.starterCode,
  },
  css: {
    id: 'css',
    filename: 'styles.css',
    mime: 'text/css',
    starterCode: LANGUAGES.html.starterCss,
  },
};

export const EDITOR_THEMES = [
  { id: 'midnight', label: 'Midnight', mode: 'dark' },
  { id: 'one-dark', label: 'One Dark', mode: 'dark' },
  { id: 'dracula', label: 'Dracula', mode: 'dark' },
  { id: 'github-light', label: 'GitHub Light', mode: 'light' },
  { id: 'solarized-light', label: 'Solarized Light', mode: 'light' },
];

export const DEFAULT_SETTINGS = {
  appTheme: 'dark', // 'dark' | 'light'
  editorTheme: 'midnight',
  fontSize: 14,
  tabSize: 2,
  wordWrap: false,
  layout: 'horizontal', // 'horizontal' | 'vertical'
  timeoutMs: 10000,
  autoSave: true,
  splitRatio: 0.58,
};

export const STORAGE_KEYS = {
  settings: 'coderun_settings_v1',
  codePrefix: 'coderun_code_v1_',
  language: 'coderun_lang_v1',
};

export const KEYBOARD_SHORTCUTS = [
  { keys: ['Ctrl / ⌘', 'Enter'], action: 'Run code' },
  { keys: ['Ctrl / ⌘', 'Shift', 'L'], action: 'Clear console output' },
  { keys: ['Ctrl / ⌘', '/'], action: 'Toggle line comment' },
  { keys: ['Ctrl / ⌘', 'F'], action: 'Find and replace in editor' },
  { keys: ['Tab'], action: 'Indent selection' },
  { keys: ['Shift', 'Tab'], action: 'Outdent selection' },
  { keys: ['Ctrl / ⌘', 'S'], action: 'Download active file' },
  { keys: ['Esc'], action: 'Stop execution or close dialog' },
];
