import './styles.css';
import {
  LANGUAGES,
  WEB_FILES,
  EDITOR_THEMES,
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  KEYBOARD_SHORTCUTS,
} from './config.js';
import { icons } from './icons.js';
import { CodeEditorManager } from './editor.js';
import { CodeRunner } from './runner.js';
import { buildPreviewDocument } from './htmlPreview.js';

// ============================================================================
// Persistence Helpers
// ============================================================================
const VALID_THEMES = new Set(EDITOR_THEMES.map((t) => t.id));
const VALID_TIMEOUTS = new Set([2000, 5000, 10000, 30000]);
const WORKSPACE_FILES_KEY = 'quro_workspace_files_v1';
const WORKSPACE_OPEN_KEY = 'quro_workspace_open_v1';
const WORKSPACE_ACTIVE_KEY = 'quro_workspace_active_v1';
const WORKSPACE_CODE_PREFIX = 'quro_file_code_v1_';
const FILE_TYPES = {
  js: { type: 'javascript', mime: 'text/javascript', badge: () => icons.jsBadge() },
  mjs: { type: 'javascript', mime: 'text/javascript', badge: () => icons.jsBadge() },
  cjs: { type: 'javascript', mime: 'text/javascript', badge: () => icons.jsBadge() },
  py: { type: 'python', mime: 'text/x-python', badge: () => icons.pyBadge() },
  html: { type: 'html', mime: 'text/html', badge: () => icons.htmlBadge() },
  htm: { type: 'html', mime: 'text/html', badge: () => icons.htmlBadge() },
  css: { type: 'css', mime: 'text/css', badge: () => '<span class="lang-mark lang-mark-css" aria-hidden="true">#</span>' },
};
function defaultWorkspaceFiles() {
  return [
    { id: 'javascript', name: 'main.js', type: 'javascript' },
    { id: 'python', name: 'main.py', type: 'python' },
    { id: 'html', name: 'index.html', type: 'html' },
    { id: 'css', name: 'styles.css', type: 'css' },
  ];
}
function loadWorkspaceFiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_FILES_KEY) || 'null');
    if (!Array.isArray(saved)) return defaultWorkspaceFiles();
    const valid = saved.filter((file) =>
      file && typeof file.id === 'string' && typeof file.name === 'string' &&
      ['javascript', 'python', 'html', 'css'].includes(file.type)
    );
    return valid.length ? valid : defaultWorkspaceFiles();
  } catch { return defaultWorkspaceFiles(); }
}
function loadOpenFiles() {
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_OPEN_KEY) || 'null');
    if (Array.isArray(saved)) {
      const valid = saved.filter((id) => state.files.some((file) => file.id === id));
      if (valid.length) return valid;
    }
  } catch {}
  return ['javascript', 'python', 'html', 'css'].filter((id) => state.files.some((file) => file.id === id));
}
function saveWorkspaceFiles() {
  try {
    localStorage.setItem(WORKSPACE_FILES_KEY, JSON.stringify(state.files));
    localStorage.setItem(WORKSPACE_OPEN_KEY, JSON.stringify(state.vscodeOpenFiles));
    localStorage.setItem(WORKSPACE_ACTIVE_KEY, state.activeVscodeFileId);
  } catch {}
}
function fileExtension(name) { return name.split('.').pop().toLowerCase(); }
function fileTypeForName(name) { return FILE_TYPES[fileExtension(name)] || null; }
function fileStarter() { return ''; }
function loadWorkspaceCode(file) {
  try {
    const saved = localStorage.getItem(WORKSPACE_CODE_PREFIX + file.id);
    if (saved !== null) return saved;
    if (['javascript', 'python', 'html', 'css'].includes(file.id)) return loadSavedCode(file.id);
  } catch {}
  return fileStarter();
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    return {
      appTheme: merged.appTheme === 'light' ? 'light' : 'dark',
      editorTheme: VALID_THEMES.has(merged.editorTheme)
        ? merged.editorTheme
        : DEFAULT_SETTINGS.editorTheme,
      fontSize: Number.isFinite(Number(merged.fontSize))
        ? Math.min(20, Math.max(12, Math.round(Number(merged.fontSize))))
        : DEFAULT_SETTINGS.fontSize,
      tabSize: Number(merged.tabSize) === 4 ? 4 : 2,
      wordWrap: Boolean(merged.wordWrap),
      layout: merged.layout === 'vertical' ? 'vertical' : 'horizontal',
      timeoutMs: VALID_TIMEOUTS.has(Number(merged.timeoutMs))
        ? Number(merged.timeoutMs)
        : DEFAULT_SETTINGS.timeoutMs,
      autoSave: merged.autoSave !== false,
      splitRatio: Number.isFinite(Number(merged.splitRatio))
        ? Math.min(0.78, Math.max(0.22, Number(merged.splitRatio)))
        : DEFAULT_SETTINGS.splitRatio,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function getStarterCode(bufferKey) {
  if (WEB_FILES[bufferKey]) return WEB_FILES[bufferKey].starterCode;
  return LANGUAGES[bufferKey].starterCode;
}

function loadSavedCode(bufferKey) {
  try {
    const saved = localStorage.getItem(`${STORAGE_KEYS.codePrefix}${bufferKey}`);
    return saved !== null ? saved : getStarterCode(bufferKey);
  } catch {
    return getStarterCode(bufferKey);
  }
}

function saveCode(language, code) {
  try {
    localStorage.setItem(`${STORAGE_KEYS.codePrefix}${language}`, code);
    if (typeof els !== 'undefined' && els.saveIndicator) {
      els.saveIndicator.textContent = 'Saved';
      els.saveIndicator.classList.remove('is-dirty');
    }
  } catch {
    // Ignore storage errors
  }
}

function loadSavedLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.language);
    return saved && LANGUAGES[saved] ? saved : 'javascript';
  } catch {
    return 'javascript';
  }
}

function saveLanguage(lang) {
  try {
    localStorage.setItem(STORAGE_KEYS.language, lang);
  } catch {
    // Ignore storage errors
  }
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

// ============================================================================
// Application State
// ============================================================================
const state = {
  settings: loadSettings(),
  language: loadSavedLanguage(),
  webTab: 'html', // 'html' | 'css'
  previewAuto: true,
  previewMobile: false,
  mobileView: 'editor', // 'editor' | 'console'
  consoleWrap: false,
  outputEntries: [], // { stream, text }
  execStatus: { state: 'idle', label: 'Ready', durationMs: null },
  pyStatus: { state: 'idle', message: '' },
  resetArmed: false,
  resetTimer: null,
  isSettingsOpen: false,
  vscodeTabs: false,
  files: loadWorkspaceFiles(),
  vscodeOpenFiles: [],
  activeVscodeFileId: 'javascript',
};
state.vscodeOpenFiles = loadOpenFiles();
try {
  const savedActive = localStorage.getItem(WORKSPACE_ACTIVE_KEY);
  if (savedActive && state.files.some((file) => file.id === savedActive)) {
    state.activeVscodeFileId = savedActive;
  } else {
    state.activeVscodeFileId = state.language === 'html' ? state.webTab : state.language;
  }
} catch {}

function activeBufferKey() {
  if (state.vscodeTabs) return state.activeVscodeFileId;
  return state.language === 'html' ? state.webTab : state.language;
}

function activeFileMeta() {
  if (state.vscodeTabs) {
    const file = state.files.find((item) => item.id === state.activeVscodeFileId);
    if (file) {
      const known = FILE_TYPES[fileExtension(file.name)];
      return { filename: file.name, mime: known?.mime || 'text/plain', starterCode: '' };
    }
  }
  return state.language === 'html' ? WEB_FILES[state.webTab] : LANGUAGES[state.language];
}

function activeWorkspaceFile() {
  return state.files.find((file) => file.id === state.activeVscodeFileId) || null;
}

// Apply initial theme before DOM render
document.documentElement.classList.toggle('dark', state.settings.appTheme === 'dark');

// ============================================================================
// DOM Scaffold
// ============================================================================
const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
const runShortcutLabel = isMac ? '⌘↵' : 'Ctrl+↵';

const appRoot = document.getElementById('app');
appRoot.innerHTML = `
  <div class="app-shell">
    <header class="topbar" role="banner">
      <div class="topbar-brand">
        ${icons.logo()}
        <span class="brand-name">Quro</span>
      </div>

      <div class="lang-switch" role="tablist" aria-label="Programming language">
        <button
          type="button"
          class="lang-btn"
          data-lang="javascript"
          role="tab"
          aria-selected="false"
        >
          ${icons.jsBadge()}
          <span>JavaScript</span>
        </button>
        <button
          type="button"
          class="lang-btn"
          data-lang="python"
          role="tab"
          aria-selected="false"
        >
          ${icons.pyBadge()}
          <span>Python 3</span>
        </button>
        <button
          type="button"
          class="lang-btn"
          data-lang="html"
          role="tab"
          aria-selected="false"
        >
          ${icons.htmlBadge()}
          <span>HTML / CSS</span>
        </button>
      </div>

      <div class="topbar-actions">
        <button
          type="button"
          id="btn-run"
          class="btn-run"
          aria-label="Run code"
        >
          <span id="btn-run-icon">${icons.play(13)}</span>
          <span id="btn-run-label">Run</span>
          <span class="run-shortcut-hint" id="btn-run-hint">${runShortcutLabel}</span>
        </button>

        <button type="button" id="btn-vscode-tabs" class="icon-btn" aria-label="Toggle VS Code-style tabs" title="Act like VS Code" aria-pressed="false">${icons.vscode(18)}</button>
        <button type="button" id="btn-install" class="install-btn" aria-label="Install Quro" title="Install Quro" hidden>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M5 17v3h14v-3"/></svg>
          <span>Install</span>
        </button>

        <button
          type="button"
          id="btn-theme"
          class="icon-btn"
          aria-label="Toggle color theme"
          title="Toggle theme"
        ></button>

        <button
          type="button"
          id="btn-settings"
          class="icon-btn"
          aria-label="Open settings"
          title="Settings"
        >${icons.settings(16)}</button>
      </div>
    </header>

    <div class="mobile-tabs" role="tablist" aria-label="Workspace view">
      <button type="button" class="mobile-tab is-active" data-mobile-tab="editor" role="tab" aria-selected="true">
        Editor
      </button>
      <button type="button" class="mobile-tab" data-mobile-tab="console" role="tab" aria-selected="false">
        Output
      </button>
    </div>

    <main id="workspace" class="workspace" data-mobile-view="editor">
      <section id="pane-editor" class="pane pane-editor" aria-label="Code editor">
        <div class="pane-bar">
          <div class="pane-bar-left">
            <span id="active-filename" class="file-label">main.js</span>
            <div id="vscode-tabs" class="vscode-tabs" role="tablist" aria-label="Open files" hidden></div>
            <div class="vscode-file-menu" id="vscode-file-menu" hidden>
              <button type="button" data-file-action="new">New File…</button>
              <button type="button" data-file-action="open">Open Existing File</button>
            </div>
            <div id="web-file-tabs" class="web-file-tabs" role="tablist" aria-label="Web files" hidden>
              <button type="button" class="web-file-tab is-active" data-web-tab="html" role="tab" aria-selected="true">
                index.html
              </button>
              <button type="button" class="web-file-tab" data-web-tab="css" role="tab" aria-selected="false">
                styles.css
              </button>
            </div>
            <span id="save-indicator" class="save-indicator"></span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span id="cursor-pos" class="cursor-pos">Ln 1, Col 1</span>
          </div>
          <div class="pane-bar-right">
            <button type="button" id="btn-copy" class="tool-btn" title="Copy code to clipboard">
              ${icons.copy(13)}
              <span class="tool-btn-label">Copy</span>
            </button>
            <button type="button" id="btn-download" class="tool-btn" title="Download source file (${isMac ? '⌘S' : 'Ctrl+S'})">
              ${icons.download(13)}
              <span class="tool-btn-label">Download</span>
            </button>
            <span id="reset-slot">
              <button type="button" id="btn-reset" class="tool-btn" title="Reset code to starter template">
                ${icons.rotateCcw(13)}
                <span class="tool-btn-label">Reset</span>
              </button>
            </span>
          </div>
        </div>
        <div id="editor-mount" class="editor-mount"></div>
      </section>

      <div
        id="split-resizer"
        class="split-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize editor and console panels"
        tabindex="0"
        title="Drag to resize (double-click to reset)"
      ></div>

      <section id="pane-console" class="pane pane-console" aria-label="Program output console">
        <div id="console-bar" class="pane-bar">
          <div class="pane-bar-left">
            <span class="pane-title">Console</span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span id="exec-status" class="status-text">Ready</span>
          </div>
          <div class="pane-bar-right">
            <button type="button" id="btn-console-wrap" class="tool-btn" title="Toggle line wrapping in console" aria-pressed="false">
              ${icons.wrap(13)}
              <span class="tool-btn-label">Wrap</span>
            </button>
            <button type="button" id="btn-copy-output" class="tool-btn" title="Copy console output">
              ${icons.copy(13)}
              <span class="tool-btn-label">Copy</span>
            </button>
            <button type="button" id="btn-clear" class="tool-btn" title="Clear console (${isMac ? '⌘⇧L' : 'Ctrl+Shift+L'})">
              ${icons.trash(13)}
              <span class="tool-btn-label">Clear</span>
            </button>
          </div>
        </div>
        <div id="console-body" class="console-body" role="log" aria-live="polite"></div>

        <div id="preview-bar" class="pane-bar" hidden>
          <div class="pane-bar-left">
            <span class="pane-title">Preview</span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span id="preview-status" class="status-text is-live">Live</span>
          </div>
          <div class="pane-bar-right">
            <button type="button" id="btn-preview-auto" class="tool-btn is-active" title="Toggle live auto-preview as you type" aria-pressed="true">
              ${icons.zap(13)}
              <span class="tool-btn-label">Auto</span>
            </button>
            <button type="button" id="btn-preview-mobile" class="tool-btn" title="Toggle mobile (375px) viewport preview" aria-pressed="false">
              ${icons.smartphone(13)}
              <span class="tool-btn-label">Mobile</span>
            </button>
            <button type="button" id="btn-preview-refresh" class="tool-btn" title="Refresh preview (${isMac ? '⌘↵' : 'Ctrl+Enter'})">
              ${icons.refresh(13)}
              <span class="tool-btn-label">Refresh</span>
            </button>
          </div>
        </div>
        <div id="preview-shell" class="preview-shell" hidden>
          <div class="preview-stage">
            <iframe
              id="preview-frame"
              class="preview-frame"
              title="HTML and CSS live preview"
              sandbox="allow-scripts"
              referrerpolicy="no-referrer"
            ></iframe>
          </div>
        </div>
      </section>
    </main>

    <div id="toast" class="toast" role="status" aria-live="polite"></div>

    <div id="settings-modal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-title" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-header">
          <h2 id="settings-title" class="modal-title">Settings</h2>
          <button type="button" id="btn-close-settings" class="modal-close" aria-label="Close settings">
            ${icons.close(16)}
          </button>
        </div>
        <div class="modal-body">
          <div class="settings-section">
            <h3 class="settings-section-title">Editor</h3>

            <div class="setting-row">
              <div>
                <div class="setting-label">Editor theme</div>
                <div class="setting-desc">Syntax highlighting palette</div>
              </div>
              <select id="setting-editor-theme" class="setting-select" aria-label="Editor theme">
                ${EDITOR_THEMES.map((t) => `<option value="${t.id}">${t.label}</option>`).join('')}
              </select>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Font size</div>
                <div class="setting-desc">Code text size in pixels</div>
              </div>
              <div class="stepper">
                <button type="button" id="font-dec" class="stepper-btn" aria-label="Decrease font size">−</button>
                <span id="setting-font-size" class="stepper-value">14px</span>
                <button type="button" id="font-inc" class="stepper-btn" aria-label="Increase font size">+</button>
              </div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Tab size</div>
                <div class="setting-desc">Spaces inserted per indent</div>
              </div>
              <div class="seg-mini" role="group" aria-label="Tab size">
                <button type="button" class="seg-mini-btn" data-tab-size="2">2</button>
                <button type="button" class="seg-mini-btn" data-tab-size="4">4</button>
              </div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Word wrap</div>
                <div class="setting-desc">Wrap long lines in the editor</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="setting-word-wrap" />
                <span class="switch-track"></span>
              </label>
            </div>
          </div>

          <div class="settings-section">
            <h3 class="settings-section-title">Workspace &amp; Execution</h3>

            <div class="setting-row">
              <div>
                <div class="setting-label">Panel layout</div>
                <div class="setting-desc">Split direction on desktop</div>
              </div>
              <div class="seg-mini" role="group" aria-label="Panel layout">
                <button type="button" class="seg-mini-btn" data-layout="horizontal">Side-by-Side</button>
                <button type="button" class="seg-mini-btn" data-layout="vertical">Stacked</button>
              </div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Execution timeout</div>
                <div class="setting-desc">Stops runaway loops automatically</div>
              </div>
              <select id="setting-timeout" class="setting-select" aria-label="Execution timeout">
                <option value="2000">2 seconds</option>
                <option value="5000">5 seconds</option>
                <option value="10000">10 seconds</option>
                <option value="30000">30 seconds</option>
              </select>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-label">Auto-save code</div>
                <div class="setting-desc">Save drafts locally in your browser</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="setting-autosave" />
                <span class="switch-track"></span>
              </label>
            </div>
          </div>

          <div class="settings-section">
            <h3 class="settings-section-title">Keyboard Shortcuts</h3>
            <div class="shortcuts-grid">
              ${KEYBOARD_SHORTCUTS.map(
                (item) => `
                  <div class="shortcut-row">
                    <span>${item.action}</span>
                    <span class="shortcut-keys">
                      ${item.keys.map((k) => `<kbd>${k}</kbd>`).join('')}
                    </span>
                  </div>
                `
              ).join('')}
            </div>
          </div>

          <div class="settings-section">
            <h3 class="settings-section-title">Runtime Environment</h3>
            <p class="runtime-note">
              Code executes entirely in your browser with no backend server.
              <strong>JavaScript</strong> runs inside an opaque-origin sandboxed iframe (<code>sandbox="allow-scripts"</code>, strict CSP blocking network egress) backed by a Web Worker.
              <strong>Python 3</strong> runs via Pyodide (WebAssembly) inside its own opaque-origin sandboxed iframe with CSP restricted to the Pyodide CDN.
              <strong>HTML / CSS</strong> renders live inside an opaque-origin sandboxed iframe with a strict CSP blocking network requests and external form submissions.
              None of these runtimes can access this app's DOM, cookies, or browser storage.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
`;

// ============================================================================
// DOM References
// ============================================================================
const els = {
  langBtns: Array.from(document.querySelectorAll('.lang-btn')),
  btnVscodeTabs: document.getElementById('btn-vscode-tabs'),
  vscodeTabs: document.getElementById('vscode-tabs'),
  mobileTabs: Array.from(document.querySelectorAll('.mobile-tab')),
  workspace: document.getElementById('workspace'),
  paneEditor: document.getElementById('pane-editor'),
  paneConsole: document.getElementById('pane-console'),
  resizer: document.getElementById('split-resizer'),
  editorMount: document.getElementById('editor-mount'),
  activeFilename: document.getElementById('active-filename'),
  webFileTabs: document.getElementById('web-file-tabs'),
  webFileTabBtns: Array.from(document.querySelectorAll('.web-file-tab')),
  saveIndicator: document.getElementById('save-indicator'),
  cursorPos: document.getElementById('cursor-pos'),
  btnRun: document.getElementById('btn-run'),
  btnRunIcon: document.getElementById('btn-run-icon'),
  btnRunLabel: document.getElementById('btn-run-label'),
  btnRunHint: document.getElementById('btn-run-hint'),
  btnTheme: document.getElementById('btn-theme'),
  btnSettings: document.getElementById('btn-settings'),
  btnCopy: document.getElementById('btn-copy'),
  btnDownload: document.getElementById('btn-download'),
  resetSlot: document.getElementById('reset-slot'),
  consoleBar: document.getElementById('console-bar'),
  btnConsoleWrap: document.getElementById('btn-console-wrap'),
  btnCopyOutput: document.getElementById('btn-copy-output'),
  btnClear: document.getElementById('btn-clear'),
  execStatus: document.getElementById('exec-status'),
  consoleBody: document.getElementById('console-body'),
  previewBar: document.getElementById('preview-bar'),
  previewStatus: document.getElementById('preview-status'),
  btnPreviewAuto: document.getElementById('btn-preview-auto'),
  btnPreviewMobile: document.getElementById('btn-preview-mobile'),
  btnPreviewRefresh: document.getElementById('btn-preview-refresh'),
  previewShell: document.getElementById('preview-shell'),
  previewFrame: document.getElementById('preview-frame'),
  toast: document.getElementById('toast'),
  settingsModal: document.getElementById('settings-modal'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  settingEditorTheme: document.getElementById('setting-editor-theme'),
  settingFontSize: document.getElementById('setting-font-size'),
  fontDec: document.getElementById('font-dec'),
  fontInc: document.getElementById('font-inc'),
  tabSizeBtns: Array.from(document.querySelectorAll('[data-tab-size]')),
  layoutBtns: Array.from(document.querySelectorAll('[data-layout]')),
  settingWordWrap: document.getElementById('setting-word-wrap'),
  settingTimeout: document.getElementById('setting-timeout'),
  settingAutoSave: document.getElementById('setting-autosave'),
};

// ============================================================================
// Toast Helper
// ============================================================================
let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('is-visible');
  }, 2000);
}

// ============================================================================
// Console Rendering
// ============================================================================
function renderStatus() {
  const { state: statusState, label, durationMs } = state.execStatus;
  let html = '';

  if (statusState === 'loading' || statusState === 'running') {
    html = `${icons.spinner(12)}<span>${escapeHtml(label)}</span>`;
  } else if (statusState === 'success') {
    const timePart = durationMs !== null ? ` · ${formatDuration(durationMs)}` : '';
    html = `${icons.checkCircle(12)}<span>Completed${timePart}</span>`;
  } else if (statusState === 'error') {
    const timePart = durationMs !== null ? ` · ${formatDuration(durationMs)}` : '';
    html = `${icons.alertCircle(12)}<span>Error${timePart}</span>`;
  } else if (statusState === 'timeout') {
    const timePart = durationMs !== null ? ` · ${formatDuration(durationMs)}` : '';
    html = `${icons.alertCircle(12)}<span>Timed out${timePart}</span>`;
  } else if (statusState === 'stopped') {
    html = `${icons.warningTriangle(12)}<span>Stopped</span>`;
  } else {
    html = `<span>${escapeHtml(label)}</span>`;
  }

  els.execStatus.className = `status-text is-${statusState}`;
  els.execStatus.innerHTML = html;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function streamPrefix(stream) {
  switch (stream) {
    case 'stderr':
      return '✕';
    case 'warn':
      return '!';
    case 'info':
      return 'i';
    case 'result':
      return '←';
    default:
      return '';
  }
}

function createConsoleRunButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn-run console-run-again';
  button.style.marginTop = '12px';
  button.innerHTML = `${icons.play(13)}<span>Run again</span>`;
  button.addEventListener('click', () => els.btnRun.click());
  return button;
}

function renderConsole() {
  const body = els.consoleBody;
  body.classList.toggle('is-wrapped', state.consoleWrap);
  body.innerHTML = '';

  if (
    state.execStatus.state === 'loading' ||
    (state.pyStatus.state === 'loading' && state.language === 'python')
  ) {
    const banner = document.createElement('div');
    banner.className = 'runtime-banner';
    banner.innerHTML = `${icons.spinner(14)}<span>${escapeHtml(
      state.pyStatus.message || 'Initializing Python 3 WebAssembly runtime...'
    )}</span>`;
    body.appendChild(banner);
  }

  if (state.outputEntries.length === 0) {
    if (state.execStatus.state === 'running' || state.execStatus.state === 'loading') {
      return;
    }
    const empty = document.createElement('div');
    empty.className = 'console-empty';
    const langMeta = LANGUAGES[state.language];
    if (state.execStatus.state === 'success') {
      empty.innerHTML = `
        <div class="console-empty-icon">${icons.checkCircle(20)}</div>
        <p class="console-empty-title">Finished with no output</p>
        <p class="console-empty-desc">Use ${
          state.language === 'python' ? '<code>print()</code>' : '<code>console.log()</code>'
        } to write output to the console.</p>
      `;
      empty.appendChild(createConsoleRunButton());
    } else {
      empty.innerHTML = `
        <div class="console-empty-icon">${icons.terminal(20)}</div>
        <p class="console-empty-title">No output yet</p>
        <p class="console-empty-desc">Press <kbd>${isMac ? '⌘ Enter' : 'Ctrl+Enter'}</kbd> or click <strong>Run</strong> to execute ${escapeHtml(langMeta.filename)}.</p>
      `;
      const runNowBtn = document.createElement('button');
      runNowBtn.type = 'button';
      runNowBtn.className = 'btn-run';
      runNowBtn.style.marginTop = '12px';
      runNowBtn.innerHTML = `${icons.play(13)}<span>Run now</span>`;
      runNowBtn.addEventListener('click', () => els.btnRun.click());
      empty.appendChild(runNowBtn);
    }
    body.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const entry of state.outputEntries) {
    const row = document.createElement('div');
    row.className = `console-line stream-${entry.stream}`;

    const prefix = streamPrefix(entry.stream);
    if (prefix) {
      const tag = document.createElement('span');
      tag.className = 'console-line-tag';
      tag.setAttribute('aria-hidden', 'true');
      tag.textContent = prefix;
      row.appendChild(tag);
    }

    const pre = document.createElement('pre');
    pre.className = 'console-line-text';
    pre.textContent = entry.text;
    row.appendChild(pre);

    fragment.appendChild(row);
  }
  body.appendChild(fragment);

  // Append clean summary divider once execution completes
  if (['success', 'error', 'timeout', 'stopped'].includes(state.execStatus.state)) {
    const summary = document.createElement('div');
    summary.className = `console-summary is-${
      state.execStatus.state === 'success'
        ? 'success'
        : state.execStatus.state === 'stopped'
          ? 'warn'
          : 'error'
    }`;
    const durationText =
      state.execStatus.durationMs !== null
        ? ` in ${formatDuration(state.execStatus.durationMs)}`
        : '';
    const labels = {
      success: `Program finished${durationText}`,
      error: `Program exited with errors${durationText}`,
      timeout: `Program terminated after timeout${durationText}`,
      stopped: 'Execution interrupted by user',
    };
    summary.textContent = labels[state.execStatus.state];
    body.appendChild(summary);
  }

  // Keep a rerun action available even after console output is present.
  if (!runner.isRunning) {
    body.appendChild(createConsoleRunButton());
  }

  body.scrollTop = body.scrollHeight;
}

// ============================================================================
// Runner & Editor Initialization
// ============================================================================
const runner = new CodeRunner({
  onOutput: (stream, text) => {
    state.outputEntries.push({ stream, text });
    renderConsole();
  },
  onClear: () => {
    state.outputEntries = [];
    renderConsole();
  },
  onRuntimeStatus: (lang, runtimeState, message) => {
    if (lang === 'python') {
      state.pyStatus = { state: runtimeState, message };
      if (runner.isRunning && state.language === 'python' && runtimeState === 'loading') {
        state.execStatus = { state: 'loading', label: 'Loading Python...', durationMs: null };
        updateRunButton(true);
        renderStatus();
        renderConsole();
      } else if (runner.isRunning && state.language === 'python' && runtimeState === 'ready') {
        state.execStatus = { state: 'running', label: 'Running...', durationMs: null };
        updateRunButton(true);
        renderStatus();
        renderConsole();
      } else if (!runner.isRunning && state.language === 'python') {
        if (runtimeState === 'ready' && state.execStatus.state !== 'running') {
          state.execStatus = { state: 'idle', label: 'Python ready', durationMs: null };
          renderStatus();
        } else if (runtimeState === 'loading') {
          state.execStatus = { state: 'loading', label: 'Loading Python...', durationMs: null };
          renderStatus();
          renderConsole();
        } else if (runtimeState === 'error') {
          state.execStatus = { state: 'error', label: 'Python unavailable', durationMs: null };
          renderStatus();
        }
      }
      // Keep the console and Run control synchronized when Pyodide finishes
      // preloading, even if the user has not switched languages.
      renderConsole();
      if (!runner.isRunning) updateRunButton(false);
    }
  },
  onFinish: ({ status, durationMs }) => {
    state.execStatus = { state: status, label: status, durationMs };
    updateRunButton(false);
    renderStatus();
    renderConsole();
  },
});

let autoSaveTimer = null;
function scheduleSave(lang, code) {
  if (els.saveIndicator) {
    els.saveIndicator.textContent = 'Draft…';
    els.saveIndicator.classList.add('is-dirty');
  }
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    saveCode(lang, code);
  }, 350);
}

let previewTimer = null;
function renderHtmlPreview({ switchMobile = false } = {}) {
  const activeFile = state.vscodeTabs ? activeWorkspaceFile() : null;
  const htmlFile = activeFile?.type === 'html' ? activeFile : state.files.find((file) => file.type === 'html');
  const cssFile = activeFile?.type === 'css' ? activeFile : state.files.find((file) => file.type === 'css');
  const htmlCode = state.vscodeTabs && htmlFile ? editor.getCode(htmlFile.id) : editor.getCode('html');
  const cssCode = state.vscodeTabs && cssFile ? editor.getCode(cssFile.id) : editor.getCode('css');
  els.previewFrame.srcdoc = buildPreviewDocument(htmlCode, cssCode);

  if (els.previewStatus) {
    const label = state.previewAuto ? 'Live' : 'Rendered';
    els.previewStatus.textContent = label;
    els.previewStatus.className = state.previewAuto ? 'status-text is-live' : 'status-text is-success';
  }

  if (switchMobile && window.innerWidth <= 820) {
    setMobileView('console');
  }
}

function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    if (state.language === 'html') {
      renderHtmlPreview();
    }
  }, 220);
}

const editor = new CodeEditorManager(els.editorMount, {
  initialLanguage: activeBufferKey(),
  initialCodeByLang: {
    javascript: loadSavedCode('javascript'),
    python: loadSavedCode('python'),
    html: loadSavedCode('html'),
    css: loadSavedCode('css'),
    ...Object.fromEntries(state.files.map((file) => [file.id, loadWorkspaceCode(file)])),
  },
  languageByKey: Object.fromEntries(state.files.map((file) => [file.id, file.type])),
  settings: state.settings,
  onRun: () => handleRunOrStop(),
  onClear: () => handleClearConsole(),
  onDownload: () => handleDownload(),
  onChange: (lang, code) => {
    if (state.settings.autoSave) {
      if (state.vscodeTabs) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => {
          try { localStorage.setItem(WORKSPACE_CODE_PREFIX + lang, code); } catch {}
          if (els.saveIndicator) {
            els.saveIndicator.textContent = 'Saved';
            els.saveIndicator.classList.remove('is-dirty');
          }
        }, 350);
      } else scheduleSave(lang, code);
    }
    if (state.language === 'html' && state.previewAuto) schedulePreview();
  },
  onCursorChange: (line, col) => {
    els.cursorPos.textContent = `Ln ${line}, Col ${col}`;
  },
});

// ============================================================================
// UI Synchronization Helpers
// ============================================================================
function updateRunButton(running) {
  els.btnRun.classList.toggle('is-running', running);
  if (running) {
    els.btnRunIcon.innerHTML = icons.stop(12);
    els.btnRunLabel.textContent = 'Stop';
    els.btnRunHint.style.display = 'none';
    els.btnRun.setAttribute('aria-label', 'Stop execution');
  } else {
    els.btnRunIcon.innerHTML = icons.play(13);
    els.btnRunLabel.textContent = 'Run';
    els.btnRunHint.style.display = '';
    els.btnRun.setAttribute('aria-label', 'Run code');
  }
}

function updateThemeUI() {
  const isDark = state.settings.appTheme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  els.btnTheme.innerHTML = isDark ? icons.sun(16) : icons.moon(16);
  els.btnTheme.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  els.btnTheme.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
}

function updateLanguageUI() {
  const isWeb = state.language === 'html';
  const fileMeta = activeFileMeta();
  els.activeFilename.textContent = fileMeta.filename;
  els.vscodeTabs.hidden = !state.vscodeTabs;
  els.btnVscodeTabs.classList.toggle('is-active', state.vscodeTabs);
  els.btnVscodeTabs.setAttribute('aria-pressed', String(state.vscodeTabs));
  els.langBtns.forEach((btn) => { btn.hidden = state.vscodeTabs; });
  els.langBtns[0]?.parentElement?.classList.toggle('is-vscode-mode', state.vscodeTabs);
  els.vscodeTabs.closest('.pane-bar')?.classList.toggle('is-vscode-mode', state.vscodeTabs);

  if (state.vscodeTabs) {
    const openFiles = state.vscodeOpenFiles.map((id) => state.files.find((file) => file.id === id)).filter(Boolean);
    els.vscodeTabs.innerHTML = openFiles.map((file) => {
      const badge = FILE_TYPES[fileExtension(file.name)]?.badge() || '<span class="file-generic-badge" aria-hidden="true">•</span>';
      const active = file.id === state.activeVscodeFileId;
      return `<div class="vscode-tab${active ? ' is-active' : ''}" data-vscode-file="${file.id}" role="tab" aria-selected="${active}" tabindex="0">
        ${badge}<span class="vscode-tab-name">${escapeHtml(file.name)}</span>
        <span class="vscode-tab-close" role="button" tabindex="0" aria-label="Close ${escapeHtml(file.name)}" title="Close tab">${icons.close(12)}</span>
      </div>`;
    }).join('') + `<button type="button" class="vscode-add-file" id="btn-add-file" aria-label="Add or open file" title="New or open file">${icons.plus(16)}</button>`;
  }

  els.activeFilename.hidden = isWeb || state.vscodeTabs;
  els.webFileTabs.hidden = !isWeb || state.vscodeTabs;
  els.webFileTabBtns.forEach((btn) => {
    const active = btn.dataset.webTab === state.webTab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  els.langBtns.forEach((btn) => {
    const active = btn.dataset.lang === state.language;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  els.consoleBar.hidden = isWeb;
  els.consoleBody.hidden = isWeb;
  els.previewBar.hidden = !isWeb;
  els.previewShell.hidden = !isWeb;
  els.paneConsole.setAttribute('aria-label', isWeb ? 'HTML and CSS live preview' : 'Program output console');
  const outputMobileTab = els.mobileTabs.find((t) => t.dataset.mobileTab === 'console');
  if (outputMobileTab) outputMobileTab.textContent = isWeb ? 'Preview' : 'Output';

  if (isWeb) {
    els.previewShell.classList.toggle('is-mobile', state.previewMobile);
    renderHtmlPreview();
  } else {
    if (!runner.isRunning) {
      if (state.language === 'python' && state.pyStatus.state === 'loading') {
        state.execStatus = { state: 'loading', label: 'Loading Python...', durationMs: null };
      } else if (state.language === 'python' && state.pyStatus.state === 'error') {
        state.execStatus = { state: 'error', label: 'Python unavailable', durationMs: null };
      } else if (state.language === 'python' && state.pyStatus.state === 'ready' && state.execStatus.state === 'idle') {
        state.execStatus = { state: 'idle', label: 'Python ready', durationMs: null };
      } else if (state.execStatus.state === 'idle') {
        state.execStatus = { state: 'idle', label: 'Ready', durationMs: null };
      }
      renderStatus();
    }
    renderConsole();
  }
}

function applySplitLayout() {
  const isVertical = state.settings.layout === 'vertical';
  els.workspace.classList.toggle('is-vertical', isVertical);
  els.resizer.setAttribute('aria-orientation', isVertical ? 'horizontal' : 'vertical');

  const pct = Math.min(78, Math.max(22, (state.settings.splitRatio || 0.58) * 100));
  els.paneEditor.style.flexBasis = `${pct}%`;
  els.resizer.setAttribute('aria-valuemin', '22');
  els.resizer.setAttribute('aria-valuemax', '78');
  els.resizer.setAttribute('aria-valuenow', String(Math.round(pct)));
}

function syncSettingsModalUI() {
  els.settingEditorTheme.value = state.settings.editorTheme;
  els.settingFontSize.textContent = `${state.settings.fontSize}px`;
  els.settingWordWrap.checked = Boolean(state.settings.wordWrap);
  els.settingTimeout.value = String(state.settings.timeoutMs);
  els.settingAutoSave.checked = Boolean(state.settings.autoSave);

  els.tabSizeBtns.forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.tabSize) === state.settings.tabSize);
  });

  els.layoutBtns.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.layout === state.settings.layout);
  });
}

function setMobileView(view) {
  state.mobileView = view;
  els.workspace.dataset.mobileView = view;
  els.mobileTabs.forEach((tab) => {
    const active = tab.dataset.mobileTab === view;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
}

function renderResetSlot() {
  if (!state.resetArmed) {
    els.resetSlot.innerHTML = `
      <button type="button" id="btn-reset" class="tool-btn" title="Reset code to starter template">
        ${icons.rotateCcw(13)}
        <span class="tool-btn-label">Reset</span>
      </button>
    `;
    document.getElementById('btn-reset')?.addEventListener('click', armReset);
  } else {
    els.resetSlot.innerHTML = `
      <span class="reset-confirm-group">
        <button type="button" id="btn-reset-confirm" class="tool-btn is-confirm" title="Confirm reset">
          Confirm reset
        </button>
        <button type="button" id="btn-reset-cancel" class="tool-btn" title="Cancel">
          Cancel
        </button>
      </span>
    `;
    document.getElementById('btn-reset-confirm')?.addEventListener('click', confirmReset);
    document.getElementById('btn-reset-cancel')?.addEventListener('click', cancelReset);
  }
}

// ============================================================================
// Language & Web File Switching
// ============================================================================
function handleLanguageSwitch(language) {
  if (!LANGUAGES[language] || language === state.language) return;

  if (runner.isRunning) {
    runner.stop({ silent: true });
    updateRunButton(false);
  }

  clearTimeout(previewTimer);
  cancelReset();

  state.language = language;
  saveLanguage(language);
  state.outputEntries = [];
  state.execStatus = {
    state: 'idle',
    label: language === 'python' && state.pyStatus.state === 'ready' ? 'Python ready' : 'Ready',
    durationMs: null,
  };

  const bufferKey = language === 'html' ? state.webTab : language;
  editor.setLanguage(bufferKey);

  if (language === 'python' && state.pyStatus.state === 'idle') {
    runner.preloadPython();
  }

  updateRunButton(false);
  updateLanguageUI();
}

function handleWebTabSwitch(tab) {
  if (!['html', 'css'].includes(tab) || tab === state.webTab) return;

  clearTimeout(previewTimer);
  cancelReset();

  state.webTab = tab;
  editor.setLanguage(tab);
  updateLanguageUI();
}

// ============================================================================
// Actions
// ============================================================================
function toggleVscodeTabs() {
  state.vscodeTabs = !state.vscodeTabs;
  if (state.vscodeTabs) {
    const currentType = state.language === 'html' ? state.webTab : state.language;
    const active = state.files.find((file) => file.id === state.activeVscodeFileId) ||
      state.files.find((file) => file.type === currentType) || state.files[0];
    if (active) {
      if (!state.vscodeOpenFiles.length) state.vscodeOpenFiles = [active.id];
      if (!state.vscodeOpenFiles.includes(active.id)) state.vscodeOpenFiles.push(active.id);
      activateWorkspaceFile(active.id);
    }
  } else {
    const legacyKey = state.language === 'html' ? state.webTab : state.language;
    editor.setLanguage(legacyKey);
  }
  updateLanguageUI();
}

function activateWorkspaceFile(fileId) {
  const file = state.files.find((item) => item.id === fileId);
  if (!file) return;
  if (runner.isRunning) { runner.stop({ silent: true }); updateRunButton(false); }
  clearTimeout(previewTimer);
  cancelReset();
  state.activeVscodeFileId = file.id;
  state.language = file.type === 'css' ? 'html' : file.type;
  if (file.type === 'html' || file.type === 'css') state.webTab = file.type;
  editor.setLanguage(file.id, file.type);
  if (file.type === 'python' && state.pyStatus.state === 'idle') runner.preloadPython();
  state.execStatus = { state: 'idle', label: 'Ready', durationMs: null };
  saveWorkspaceFiles();
  updateLanguageUI();
}

function handleVscodeFileSwitch(fileId) {
  activateWorkspaceFile(fileId);
}

function closeVscodeFile(fileId) {
  if (state.vscodeOpenFiles.length <= 1) { showToast('Keep at least one file tab open'); return; }
  const index = state.vscodeOpenFiles.indexOf(fileId);
  if (index === -1) return;
  const wasActive = fileId === state.activeVscodeFileId;
  state.vscodeOpenFiles = state.vscodeOpenFiles.filter((id) => id !== fileId);
  if (wasActive) {
    const nextId = state.vscodeOpenFiles[Math.min(index, state.vscodeOpenFiles.length - 1)];
    activateWorkspaceFile(nextId);
  } else { saveWorkspaceFiles(); updateLanguageUI(); }
}

function createWorkspaceFile() {
  const rawName = window.prompt('File name (example: app.js, script.py, index.html, styles.css):');
  if (rawName === null) return;
  const name = rawName.trim();
  if (!name || !/^[\w.-]+$/.test(name) || name.startsWith('.')) { showToast('Enter a valid file name'); return; }
  const info = fileTypeForName(name);
  if (!info) { showToast('Supported extensions: .js, .mjs, .cjs, .py, .html, .htm, .css'); return; }
  if (state.files.some((file) => file.name.toLowerCase() === name.toLowerCase())) {
    showToast('A file with that name already exists'); return;
  }
  const id = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const file = { id, name, type: info.type };
  state.files.push(file);
  state.vscodeOpenFiles.push(id);
  try { localStorage.setItem(WORKSPACE_CODE_PREFIX + id, ''); } catch {}
  editor.setLanguage(id, info.type);
  state.activeVscodeFileId = id;
  state.language = info.type === 'css' ? 'html' : info.type;
  if (info.type === 'html' || info.type === 'css') state.webTab = info.type;
  saveWorkspaceFiles();
  updateLanguageUI();
  showToast(`Created ${name}`);
}

function openExistingWorkspaceFile() {
  const closed = state.files.filter((file) => !state.vscodeOpenFiles.includes(file.id));
  if (!closed.length) { showToast('There are no closed files to open'); return; }
  const choice = window.prompt(`Open file:\n${closed.map((file, index) => `${index + 1}. ${file.name}`).join('\n')}\n\nEnter a number:`);
  if (choice === null) return;
  const index = Number(choice) - 1;
  const file = closed[index];
  if (!Number.isInteger(index) || !file) { showToast('Invalid file selection'); return; }
  state.vscodeOpenFiles.push(file.id);
  activateWorkspaceFile(file.id);
}
function handleRunOrStop() {
  if (state.language === 'html') {
    renderHtmlPreview({ switchMobile: true });
    return;
  }

  if (runner.isRunning) {
    runner.stop();
    return;
  }

  const code = editor.getCode(activeBufferKey());
  state.outputEntries = [];
  updateRunButton(true);

  if (state.language === 'python' && state.pyStatus.state !== 'ready') {
    state.execStatus = { state: 'loading', label: 'Loading Python...', durationMs: null };
  } else {
    state.execStatus = { state: 'running', label: 'Running...', durationMs: null };
  }

  renderStatus();
  renderConsole();

  // Switch straight to output view on narrow screens
  if (window.innerWidth <= 820) {
    setMobileView('console');
  }

  runner.run(state.language, code, state.settings.timeoutMs);
}

function handleClearConsole() {
  if (state.language === 'html') {
    els.previewFrame.srcdoc = '';
    if (els.previewStatus) {
      els.previewStatus.textContent = 'Cleared';
      els.previewStatus.className = 'status-text is-idle';
    }
    return;
  }
  state.outputEntries = [];
  if (!runner.isRunning) {
    state.execStatus = { state: 'idle', label: 'Ready', durationMs: null };
    renderStatus();
  }
  renderConsole();
}

let copyCodeTimer = null;
async function handleCopyCode() {
  const code = editor.getCode(activeBufferKey());
  try {
    await navigator.clipboard.writeText(code);
    els.btnCopy.innerHTML = `${icons.check(13)}<span class="tool-btn-label">Copied</span>`;
    showToast('Code copied to clipboard');
    clearTimeout(copyCodeTimer);
    copyCodeTimer = setTimeout(() => {
      els.btnCopy.innerHTML = `${icons.copy(13)}<span class="tool-btn-label">Copy</span>`;
    }, 1600);
  } catch {
    showToast('Unable to access clipboard');
  }
}

let copyOutputTimer = null;
async function handleCopyOutput() {
  if (state.outputEntries.length === 0) {
    showToast('Nothing to copy yet');
    return;
  }
  const text = state.outputEntries.map((e) => e.text).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    els.btnCopyOutput.innerHTML = `${icons.check(13)}<span class="tool-btn-label">Copied</span>`;
    showToast('Output copied to clipboard');
    clearTimeout(copyOutputTimer);
    copyOutputTimer = setTimeout(() => {
      els.btnCopyOutput.innerHTML = `${icons.copy(13)}<span class="tool-btn-label">Copy</span>`;
    }, 1600);
  } catch {
    showToast('Unable to access clipboard');
  }
}

function handleDownload() {
  const fileMeta = activeFileMeta();
  const code = editor.getCode(activeBufferKey());
  const blob = new Blob([code], { type: `${fileMeta.mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileMeta.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`Downloaded ${fileMeta.filename}`);
}

function armReset() {
  state.resetArmed = true;
  renderResetSlot();
  clearTimeout(state.resetTimer);
  state.resetTimer = setTimeout(() => cancelReset(), 5000);
}

function cancelReset() {
  if (!state.resetArmed) return;
  state.resetArmed = false;
  clearTimeout(state.resetTimer);
  renderResetSlot();
}

function confirmReset() {
  const key = activeBufferKey();
  const fileMeta = activeFileMeta();
  const starter = state.vscodeTabs ? fileStarter() : getStarterCode(key);
  editor.setCode(starter, key);
  if (state.settings.autoSave) {
    if (state.vscodeTabs) { try { localStorage.setItem(WORKSPACE_CODE_PREFIX + key, starter); } catch {} }
    else saveCode(key, starter);
  }
  if (state.language === 'html') {
    renderHtmlPreview();
  }
  cancelReset();
  showToast(`Reset ${fileMeta.filename} to starter template`);
}

function toggleAppTheme() {
  const nextTheme = state.settings.appTheme === 'dark' ? 'light' : 'dark';
  const currentEditorMeta = EDITOR_THEMES.find((t) => t.id === state.settings.editorTheme);
  let nextEditorTheme = state.settings.editorTheme;

  // Keep editor theme polarity synchronized with app theme
  if (!currentEditorMeta || currentEditorMeta.mode !== nextTheme) {
    nextEditorTheme = nextTheme === 'dark' ? 'midnight' : 'github-light';
  }

  state.settings.appTheme = nextTheme;
  state.settings.editorTheme = nextEditorTheme;
  saveSettings(state.settings);
  updateThemeUI();
  editor.applySettings({ editorTheme: nextEditorTheme });
  syncSettingsModalUI();
}

function openSettings() {
  state.isSettingsOpen = true;
  syncSettingsModalUI();
  els.settingsModal.classList.add('is-open');
  els.settingsModal.setAttribute('aria-hidden', 'false');
  els.btnCloseSettings.focus();
}

function closeSettings() {
  state.isSettingsOpen = false;
  els.settingsModal.classList.remove('is-open');
  els.settingsModal.setAttribute('aria-hidden', 'true');
  editor.focus();
}

function updateSetting(patch) {
  state.settings = { ...state.settings, ...patch };
  if (patch.editorTheme) {
    const themeMeta = EDITOR_THEMES.find((t) => t.id === patch.editorTheme);
    if (themeMeta && themeMeta.mode !== state.settings.appTheme) {
      state.settings.appTheme = themeMeta.mode;
      updateThemeUI();
    }
  }
  saveSettings(state.settings);
  editor.applySettings(state.settings);
  applySplitLayout();
  syncSettingsModalUI();
}

// ============================================================================
// Resizable Split Divider (Mouse + Touch via Pointer Events)
// ============================================================================
let isDragging = false;

function handleResizeStart(e) {
  if (window.innerWidth <= 820) return;
  isDragging = true;
  els.resizer.classList.add('is-dragging');
  els.resizer.setPointerCapture?.(e.pointerId);
  document.body.classList.add(
    state.settings.layout === 'vertical' ? 'is-resizing-vertical' : 'is-resizing'
  );
}

function handleResizeMove(e) {
  if (!isDragging) return;
  const rect = els.workspace.getBoundingClientRect();
  const ratio =
    state.settings.layout === 'vertical'
      ? (e.clientY - rect.top) / rect.height
      : (e.clientX - rect.left) / rect.width;
  const clamped = Math.min(0.78, Math.max(0.22, ratio));
  state.settings.splitRatio = clamped;
  els.paneEditor.style.flexBasis = `${clamped * 100}%`;
  els.resizer.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
}

function handleResizeEnd() {
  if (!isDragging) return;
  isDragging = false;
  els.resizer.classList.remove('is-dragging');
  document.body.classList.remove('is-resizing', 'is-resizing-vertical');
  saveSettings(state.settings);
}

// ============================================================================
// Event Binding
// ============================================================================
els.langBtns.forEach((btn) => {
  btn.addEventListener('click', () => handleLanguageSwitch(btn.dataset.lang));
});
els.btnVscodeTabs.addEventListener('click', toggleVscodeTabs);
els.vscodeTabs.parentElement.addEventListener('click', (event) => {
  const action = event.target.closest('[data-file-action]');
  if (action) {
    document.getElementById('vscode-file-menu').hidden = true;
    if (action.dataset.fileAction === 'new') createWorkspaceFile();
    else openExistingWorkspaceFile();
    return;
  }
  const addButton = event.target.closest('#btn-add-file');
  if (addButton) {
    const menu = document.getElementById('vscode-file-menu');
    const paneLeft = els.vscodeTabs.parentElement;
    const buttonRect = addButton.getBoundingClientRect();
    const parentRect = paneLeft.getBoundingClientRect();
    menu.style.left = `${Math.max(0, buttonRect.left - parentRect.left)}px`;
    menu.style.right = 'auto';
    menu.hidden = !menu.hidden;
    return;
  }
  const close = event.target.closest('.vscode-tab-close');
  const tab = event.target.closest('.vscode-tab');
  if (!tab) return;
  if (close) { closeVscodeFile(tab.dataset.vscodeFile); return; }
  handleVscodeFileSwitch(tab.dataset.vscodeFile);
});
els.vscodeTabs.addEventListener('keydown', (event) => {
  const close = event.target.closest('.vscode-tab-close');
  const tab = event.target.closest('.vscode-tab');
  if (!tab || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  if (close) closeVscodeFile(tab.dataset.vscodeFile);
  else handleVscodeFileSwitch(tab.dataset.vscodeFile);
});

els.webFileTabBtns.forEach((btn) => {
  btn.addEventListener('click', () => handleWebTabSwitch(btn.dataset.webTab));
});

els.mobileTabs.forEach((tab) => {
  tab.addEventListener('click', () => setMobileView(tab.dataset.mobileTab));
});

els.btnRun.addEventListener('click', handleRunOrStop);
els.btnTheme.addEventListener('click', toggleAppTheme);
els.btnSettings.addEventListener('click', openSettings);
els.btnCloseSettings.addEventListener('click', closeSettings);
els.btnCopy.addEventListener('click', handleCopyCode);
els.btnDownload.addEventListener('click', handleDownload);
els.btnCopyOutput.addEventListener('click', handleCopyOutput);
els.btnClear.addEventListener('click', handleClearConsole);

els.btnConsoleWrap.addEventListener('click', () => {
  state.consoleWrap = !state.consoleWrap;
  els.btnConsoleWrap.classList.toggle('is-active', state.consoleWrap);
  els.btnConsoleWrap.setAttribute('aria-pressed', String(state.consoleWrap));
  renderConsole();
});

els.btnPreviewAuto.addEventListener('click', () => {
  state.previewAuto = !state.previewAuto;
  els.btnPreviewAuto.classList.toggle('is-active', state.previewAuto);
  els.btnPreviewAuto.setAttribute('aria-pressed', String(state.previewAuto));
  if (els.previewStatus) {
    els.previewStatus.textContent = state.previewAuto ? 'Live' : 'Manual';
    els.previewStatus.className = state.previewAuto ? 'status-text is-live' : 'status-text is-idle';
  }
  if (state.previewAuto && state.language === 'html') {
    renderHtmlPreview();
  }
});

els.btnPreviewMobile.addEventListener('click', () => {
  state.previewMobile = !state.previewMobile;
  els.btnPreviewMobile.classList.toggle('is-active', state.previewMobile);
  els.btnPreviewMobile.setAttribute('aria-pressed', String(state.previewMobile));
  els.previewShell.classList.toggle('is-mobile', state.previewMobile);
});

els.btnPreviewRefresh.addEventListener('click', () => {
  renderHtmlPreview();
});

els.settingsModal.addEventListener('click', (e) => {
  if (e.target === els.settingsModal) closeSettings();
});

els.settingEditorTheme.addEventListener('change', (e) => {
  updateSetting({ editorTheme: e.target.value });
});

els.fontDec.addEventListener('click', () => {
  updateSetting({ fontSize: Math.max(12, state.settings.fontSize - 1) });
});

els.fontInc.addEventListener('click', () => {
  updateSetting({ fontSize: Math.min(20, state.settings.fontSize + 1) });
});

els.tabSizeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    updateSetting({ tabSize: Number(btn.dataset.tabSize) });
  });
});

els.layoutBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    updateSetting({ layout: btn.dataset.layout });
  });
});

els.settingWordWrap.addEventListener('change', (e) => {
  updateSetting({ wordWrap: e.target.checked });
});

els.settingTimeout.addEventListener('change', (e) => {
  updateSetting({ timeoutMs: Number(e.target.value) });
});

els.settingAutoSave.addEventListener('change', (e) => {
  updateSetting({ autoSave: e.target.checked });
  if (e.target.checked) {
    saveCode('javascript', editor.getCode('javascript'));
    saveCode('python', editor.getCode('python'));
    saveCode('html', editor.getCode('html'));
    saveCode('css', editor.getCode('css'));
    state.files.forEach((file) => {
      try { localStorage.setItem(WORKSPACE_CODE_PREFIX + file.id, editor.getCode(file.id)); } catch {}
    });
  }
});

// Resizer events
els.resizer.addEventListener('pointerdown', handleResizeStart);
window.addEventListener('pointermove', handleResizeMove);
window.addEventListener('pointerup', handleResizeEnd);
window.addEventListener('pointercancel', handleResizeEnd);
els.resizer.addEventListener('dblclick', () => {
  updateSetting({ splitRatio: 0.58 });
});
els.resizer.addEventListener('keydown', (e) => {
  const isVertical = state.settings.layout === 'vertical';
  const decKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
  const incKey = isVertical ? 'ArrowDown' : 'ArrowRight';
  if (e.key === decKey) {
    e.preventDefault();
    updateSetting({ splitRatio: Math.max(0.22, state.settings.splitRatio - 0.04) });
  } else if (e.key === incKey) {
    e.preventDefault();
    updateSetting({ splitRatio: Math.min(0.78, state.settings.splitRatio + 0.04) });
  }
});

// Global keyboard shortcuts
window.addEventListener('keydown', (e) => {
  // CodeMirror's own keymap already handles editor shortcuts and prevents
  // their default action. Avoid running the same shortcut a second time here.
  if (e.defaultPrevented) return;

  const mod = e.metaKey || e.ctrlKey;

  if (e.key === 'Escape') {
    if (state.isSettingsOpen) {
      closeSettings();
    } else if (state.resetArmed) {
      cancelReset();
    } else if (runner.isRunning) {
      runner.stop();
    }
    return;
  }

  if (mod && e.key === 'Enter' && !state.isSettingsOpen) {
    e.preventDefault();
    handleRunOrStop();
  } else if (mod && e.shiftKey && e.key.toLowerCase() === 'l' && !state.isSettingsOpen) {
    e.preventDefault();
    handleClearConsole();
  } else if (mod && e.key.toLowerCase() === 's' && !state.isSettingsOpen) {
    e.preventDefault();
    handleDownload();
  }
});

// Clean up workers on page unload
window.addEventListener('beforeunload', () => {
  runner.dispose();
});


// ============================================================================
// PWA Installation
// ============================================================================
let deferredInstallPrompt = null;
const installButton = document.getElementById('btn-install');
const isIOSDevice = /iphone|ipad|ipod/i.test(navigator.userAgent);

function isAppInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
}

if (installButton) {
  // Keep the install action available in browsers that do not support
  // beforeinstallprompt (for example Firefox and some mobile browsers).
  installButton.hidden = isAppInstalled();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    installButton.hidden = false;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installButton.hidden = true;
    showToast('Quro installed successfully');
  });

  installButton.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') {
        installButton.hidden = true;
      }
      return;
    }

    if (isIOSDevice) {
      showToast('To install Quro: tap Share, then “Add to Home Screen”.');
      return;
    }

    showToast('To install Quro, open your browser menu and choose “Install app” or “Add to Home Screen”, if available.');
  });
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    const manifestUrl = document.querySelector('link[rel="manifest"]')?.href;
    if (!manifestUrl) return;
    const serviceWorkerUrl = new URL('sw.js', manifestUrl);
    const serviceWorkerScope = new URL('./', manifestUrl).pathname;
    navigator.serviceWorker.register(serviceWorkerUrl, { scope: serviceWorkerScope })
      .catch((error) => console.warn('Quro offline support could not be enabled:', error));
  });
}

// ============================================================================
// Initial Paint
// ============================================================================
updateThemeUI();
applySplitLayout();
renderResetSlot();
updateLanguageUI();
syncSettingsModalUI();

if (state.language === 'python') {
  runner.preloadPython();
}
