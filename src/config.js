export const LANGUAGES = {
  javascript: {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    filename: 'main.js',
    mime: 'text/javascript',
    runtimeNote: 'Runs in an isolated browser Web Worker (ES2023 sandbox).',
    starterCode: '',
  },
  python: {
    id: 'python',
    label: 'Python 3',
    shortLabel: 'Py',
    filename: 'main.py',
    mime: 'text/x-python',
    runtimeNote: 'Runs locally via Pyodide (Python 3 WebAssembly) in a dedicated Web Worker.',
    starterCode: '',
  },
  html: {
    id: 'html',
    label: 'HTML / CSS',
    shortLabel: 'HTML',
    filename: 'index.html',
    mime: 'text/html',
    runtimeNote: 'Renders live inside an opaque-origin sandboxed iframe with a strict CSP.',
    starterCode: '',
    starterCss: '',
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
