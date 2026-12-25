import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  keymap,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import {
  indentOnInput,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentUnit,
} from '@codemirror/language';
import {
  closeBrackets,
  closeBracketsKeymap,
  autocompletion,
  completionKeymap,
} from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { getThemeExtension } from './themes.js';

export class CodeEditorManager {
  constructor(parent, options) {
    this.parent = parent;
    this.onRun = options.onRun;
    this.onClear = options.onClear;
    this.onDownload = options.onDownload;
    this.onChange = options.onChange;
    this.onCursorChange = options.onCursorChange;

    this.currentLanguage = options.initialLanguage;
    this.settings = { ...options.settings };

    // Keep independent EditorState per language so code, undo history, cursor & scroll are preserved
    this.states = {};
    this.compartments = {
      theme: new Compartment(),
      language: new Compartment(),
      tabSize: new Compartment(),
      wordWrap: new Compartment(),
      fontSize: new Compartment(),
    };

    const initialCode = options.initialCodeByLang[this.currentLanguage] ?? '';
    this.states[this.currentLanguage] = this._createState(
      this.currentLanguage,
      initialCode
    );

    // Pre-initialize the other language state so switching is instant
    for (const [lang, code] of Object.entries(options.initialCodeByLang)) {
      if (!this.states[lang]) {
        this.states[lang] = this._createState(lang, code, options.languageByKey?.[lang] || lang);
      }
    }

    this.view = new EditorView({
      state: this.states[this.currentLanguage],
      parent: this.parent,
    });

    this._emitCursor();
  }

  _languageExtension(lang) {
    if (lang === 'python') return python();
    if (lang === 'html') return html({ autoCloseTags: true, matchClosingTags: true });
    if (lang === 'css') return css();
    return javascript({ jsx: false, typescript: false });
  }

  _fontSizeExtension(size) {
    return EditorView.theme({
      '&': { fontSize: `${size}px` },
      '.cm-scroller': {
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        lineHeight: '1.62',
      },
      '.cm-gutters': {
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        fontVariantNumeric: 'tabular-nums',
      },
    });
  }

  _createState(language, doc, languageMode = language) {
    const customKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          this.onRun?.();
          return true;
        },
      },
      {
        key: 'Mod-Shift-l',
        run: () => {
          this.onClear?.();
          return true;
        },
      },
      {
        key: 'Mod-s',
        run: () => {
          this.onDownload?.();
          return true;
        },
      },
    ]);

    // Bind each listener to its own buffer. Reading currentLanguage here can
    // misattribute a late editor update when switching between HTML and CSS.
    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        this.onChange?.(language, update.state.doc.toString());
      }
      if (update.selectionSet || update.docChanged) {
        this._emitCursor(update.state);
      }
    });

    return EditorState.create({
      doc,
      extensions: [
        customKeymap,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        this.compartments.language.of(this._languageExtension(languageMode)),
        this.compartments.theme.of(getThemeExtension(this.settings.editorTheme)),
        this.compartments.tabSize.of([
          EditorState.tabSize.of(this.settings.tabSize),
          indentUnit.of(' '.repeat(this.settings.tabSize)),
        ]),
        this.compartments.wordWrap.of(
          this.settings.wordWrap ? EditorView.lineWrapping : []
        ),
        this.compartments.fontSize.of(this._fontSizeExtension(this.settings.fontSize)),
        updateListener,
      ],
    });
  }

  _emitCursor(state = this.view?.state) {
    if (!state || !this.onCursorChange) return;
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    const col = head - line.from + 1;
    this.onCursorChange(line.number, col);
  }

  setLanguage(language, languageMode = language) {
    if (language === this.currentLanguage) return;

    // Save current editor state (code, selection, history)
    this.states[this.currentLanguage] = this.view.state;
    this.currentLanguage = language;

    const nextState = this.states[language] || this._createState(language, '', languageMode);
    this.view.setState(nextState);

    // Ensure latest shared settings are applied to the restored state.
    this.applySettings(this.settings);
    this._emitCursor(this.view.state);

    // Re-measure after a buffer switch. This is especially important on mobile,
    // where the editor may have been resized while its previous tab was active.
    this.view.requestMeasure();
    requestAnimationFrame(() => {
      if (!this.view.destroyed && this.currentLanguage === language) {
        this.view.requestMeasure();
        this.view.focus();
      }
    });
  }

  getCode(language = this.currentLanguage) {
    if (language === this.currentLanguage) {
      return this.view.state.doc.toString();
    }
    return this.states[language]?.doc.toString() ?? '';
  }

  setCode(code, language = this.currentLanguage) {
    if (language === this.currentLanguage) {
      this.view.dispatch({
        changes: { from: 0, to: this.view.state.doc.length, insert: code },
        selection: { anchor: 0 },
      });
      this.view.focus();
    } else {
      this.states[language] = this._createState(language, code);
    }
    this.onChange?.(language, code);
  }

  applySettings(newSettings) {
    this.settings = { ...this.settings, ...newSettings };
    this.view.dispatch({
      effects: [
        this.compartments.theme.reconfigure(getThemeExtension(this.settings.editorTheme)),
        this.compartments.tabSize.reconfigure([
          EditorState.tabSize.of(this.settings.tabSize),
          indentUnit.of(' '.repeat(this.settings.tabSize)),
        ]),
        this.compartments.wordWrap.reconfigure(
          this.settings.wordWrap ? EditorView.lineWrapping : []
        ),
        this.compartments.fontSize.reconfigure(this._fontSizeExtension(this.settings.fontSize)),
      ],
    });
  }

  focus() {
    this.view.focus();
  }

  destroy() {
    this.view.destroy();
  }
}
