# CodeRun — Online JavaScript & Python 3 Compiler

A lightweight, responsive, browser-based online code compiler for **JavaScript** and **Python 3**. Built with **HTML5, CSS3, Vanilla JavaScript (ES6+), CodeMirror 6, and Pyodide (WebAssembly)** — with no frontend framework and no backend server required.

Pre-configured for **GitHub Pages** static hosting.

---

## Supported Languages

- **JavaScript (ES2023 browser runtime)** — Executed inside an opaque-origin sandboxed iframe (`sandbox="allow-scripts"`, strict CSP blocking network egress) backed by a dedicated Web Worker with `console` capture, `async/await` support, and timeout-based termination.
- **Python 3 (Pyodide v0.26.4 WebAssembly)** — Executed inside its own opaque-origin sandboxed iframe (`sandbox="allow-scripts"`, CSP restricted to the exact Pyodide CDN prefix) backed by a dedicated Web Worker, loaded lazily over HTTPS from jsDelivr CDN.

---

## Technology Stack

- **HTML5 & CSS3** with **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Vanilla JavaScript (ES6+)** — zero React, Vue, Angular, Express, or backend dependencies
- **CodeMirror 6** (`@codemirror/*`, `@lezer/highlight`) — modular syntax highlighting, line numbers, folding, bracket matching, auto-closing brackets, search, autocomplete, and 5 themes (split into its own vendor chunk)
- **Opaque-origin `<iframe>` + Blob Web Workers** — browser-enforced isolation for both JavaScript and Python 3
- **Pyodide v0.26.4** — real CPython WebAssembly runtime
- **Vite 8** — development server and static production bundler
- **npm** (`package-lock.json`) — consistent dependency management locally and in GitHub Actions

---

## Execution & Security Architecture

```text
Browser Main Thread (src/main.js + CodeMirror 6)
        │
        ├── JavaScript Sandbox (src/workers/jsSandboxHost.js + js.worker.js)
        │     ├── Hidden <iframe sandbox="allow-scripts" referrerpolicy="no-referrer">
        │     ├── Opaque ("null") origin — no allow-same-origin, forms, popups, modals, or downloads
        │     ├── Meta CSP: default-src 'none'; connect-src 'none'; worker-src blob:; script-src 'unsafe-inline' 'unsafe-eval' blob:
        │     ├── Runs user code inside an internal Blob Web Worker
        │     ├── Strict postMessage protocol: event.source, event.origin === "null",
        │     │   128-bit CSPRNG sessionToken, monotonic runId, stream allowlist, length cap
        │     └── Entire iframe destroyed after each run, Stop, timeout, or error (no leaked globals/timers)
        │
        └── Python 3 Sandbox (src/workers/pySandboxHost.js + py.worker.js)
              ├── Hidden <iframe sandbox="allow-scripts" referrerpolicy="no-referrer">
              ├── Opaque ("null") origin — cannot access parent DOM, cookies, localStorage, or app state
              ├── Meta CSP pinned solely to https://cdn.jsdelivr.net/pyodide/v0.26.4/full/ (+ wasm-unsafe-eval, blob:)
              ├── Dedicated internal Blob Web Worker running Pyodide v0.26.4 (cached across runs)
              ├── Fresh __main__ namespace per run; stdout/stderr flushed and temp globals removed in finally
              ├── Strict validated postMessage protocol matching JS sandbox
              └── 45s CDN load timeout + iframe/worker destruction on Stop, timeout, or fatal error
```

### Security Boundaries & Honest Limitations

1. **No main-thread `eval()` / `Function()`:** User code never executes in the main application window.
2. **Browser-enforced opaque-origin isolation for both languages:** Omitting `allow-same-origin` assigns both sandbox iframes an opaque (`null`) origin so neither JavaScript nor Pyodide's `js` bridge can access the parent DOM, cookies, `localStorage`, `sessionStorage`, `IndexedDB`, or application memory.
3. **Minimal CSP per runtime:** JavaScript runs with `connect-src 'none'` (blocking all network egress). Python's CSP allows connections strictly to `https://cdn.jsdelivr.net/pyodide/v0.26.4/full/` to download WebAssembly runtime files.
4. **Safe rendering:** All program output, errors, summaries, and toast notifications render via `textContent`; dynamic UI labels pass through `escapeHtml`.
5. **Remaining browser-side limitations (static GitHub Pages):**
   - Opaque-origin iframes and Web Workers still share the user's browser process, CPU, and RAM; hostile loops or memory allocations can spike CPU or crash the tab until terminated.
   - Browser-side sandboxing cannot protect against browser-engine zero-days.
   - Python's worker requires HTTPS access to jsDelivr CDN, so Python code could potentially request files under that exact CDN path inside the sandbox.
   - Static GitHub Pages hosting cannot assign a separate registered domain for full cross-origin site isolation. For hostile multi-tenant workloads, execute code in server-side containers/microVMs (Firecracker, gVisor, Docker) or a dedicated separate-origin runner.
   - No API keys or secrets exist in this client-side app.

---

## Known Limitations

- **JavaScript is the browser ES2023 runtime**, not Node.js — Node-specific APIs (`fs`, `path`, `process`, native modules) are unavailable.
- **Python `input()` is non-interactive** — calling `input()` raises a clear `RuntimeError` advising users to define test values as variables.
- **Pyodide requires HTTPS access on first load** — if jsDelivr CDN is blocked or offline, initialization fails gracefully after reporting an error (with a 45s load timeout).
- **No third-party Python package installer UI** — runs CPython's built-in standard library.

---

## Browser Compatibility

- **Chrome / Edge** (Chromium) — latest 2 major versions (recommended)
- **Firefox** — latest 2 major versions
- **Safari** (macOS / iOS) — latest 2 major versions
- Requires Web Workers, WebAssembly, ES2020, `iframe sandbox="allow-scripts"`, and `crypto.getRandomValues`.

---

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       └── deploy.yml            # GitHub Pages workflow (npm ci -> lint -> build -> deploy)
├── index.html                    # HTML5 entry point
├── package.json                  # Minimal dependencies and scripts
├── package-lock.json             # Locked npm dependency tree
├── vite.config.ts                # Relative base path + CodeMirror vendor chunk splitting
├── tsconfig.json                 # TypeScript/JS checker configuration
└── src/
    ├── main.js                   # UI bootstrap, state, validated settings, split resizer
    ├── styles.css                # Tailwind CSS v4 + dual-theme tokens + responsive styles
    ├── config.js                 # Starter code, themes, defaults, shortcuts
    ├── themes.js                 # 5 CodeMirror 6 themes
    ├── editor.js                 # CodeMirror 6 manager with per-language state preservation
    ├── runner.js                 # Unified runner (JS + Python opaque sandbox iframes + validation)
    ├── icons.js                  # Inline SVG icon helpers
    └── workers/
        ├── jsSandboxHost.js      # Opaque-origin sandboxed iframe host for JavaScript
        ├── js.worker.js          # JavaScript execution worker
        ├── pySandboxHost.js      # Opaque-origin sandboxed iframe host for Python 3
        └── py.worker.js          # Pyodide WebAssembly Python 3 execution worker
```

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Enter` / `⌘ + Enter` | Run code |
| `Ctrl + Shift + L` / `⌘ + Shift + L` | Clear console output |
| `Ctrl + /` / `⌘ + /` | Toggle line comment |
| `Ctrl + F` / `⌘ + F` | Find and replace in editor |
| `Tab` / `Shift + Tab` | Indent / outdent selection |
| `Ctrl + S` / `⌘ + S` | Download active file (`main.js` or `main.py`) |
| `Esc` | Stop execution or close settings dialog |

---

## Local Installation & Commands

### Prerequisites
- Node.js 20+ (CI uses Node 22) and npm

### Install & Develop

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`.

### Lint, Build & Preview

```bash
npm run lint
npm run build
npm run preview
```

### Testing a GitHub Pages Subpath Build

```bash
VITE_BASE_PATH=/online-code-compiler/ npm run build
npx vite preview --base=/online-code-compiler/
```

---

## GitHub Pages Deployment

1. Push the repository to GitHub with `main` as your default branch (ensure `package-lock.json` is committed).
2. Go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Push to `main` (or trigger **Deploy to GitHub Pages** manually from the **Actions** tab).
5. The workflow runs `npm ci`, `npm run lint`, `npm run build` with `VITE_BASE_PATH=./`, and deploys `./dist`.

`vite.config.ts` defaults `base` to `'./'`, so all bundled scripts, styles, and Blob workers work under both root domains and repository subpaths (`https://<username>.github.io/<repo>/`).

---

## Cloudflare Pages Deployment

The production site can also be hosted on Cloudflare Pages using the GitHub repository integration.

- Production branch: `main`
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`

Every new commit pushed to `main` triggers a production deployment.
Build watch paths include `*`, so changes anywhere in the repository are eligible to trigger a build.

---

## License

MIT
