import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { oneDark } from '@codemirror/theme-one-dark';

function createTheme(editorColors, tokenStyles, isDark) {
  const uiTheme = EditorView.theme(
    {
      '&': {
        color: editorColors.fg,
        backgroundColor: editorColors.bg,
        height: '100%',
      },
      '.cm-content': {
        caretColor: editorColors.cursor,
        padding: '14px 0',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: editorColors.cursor,
        borderLeftWidth: '2px',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: editorColors.selection,
      },
      '.cm-activeLine': {
        backgroundColor: editorColors.activeLine,
      },
      '.cm-gutters': {
        backgroundColor: editorColors.gutterBg,
        color: editorColors.gutterFg,
        border: 'none',
        borderRight: `1px solid ${editorColors.gutterBorder}`,
        paddingRight: '4px',
      },
      '.cm-activeLineGutter': {
        backgroundColor: editorColors.activeLine,
        color: editorColors.gutterActiveFg,
      },
      '.cm-foldPlaceholder': {
        backgroundColor: editorColors.selection,
        border: `1px solid ${editorColors.gutterBorder}`,
        color: editorColors.fg,
      },
      '.cm-matchingBracket, .cm-nonmatchingBracket': {
        backgroundColor: editorColors.bracketMatch,
        outline: `1px solid ${editorColors.bracketOutline}`,
      },
      '.cm-searchMatch': {
        backgroundColor: editorColors.searchMatch,
      },
      '.cm-panels': {
        backgroundColor: editorColors.gutterBg,
        color: editorColors.fg,
        borderBottom: `1px solid ${editorColors.gutterBorder}`,
      },
      '.cm-tooltip': {
        backgroundColor: editorColors.tooltipBg,
        color: editorColors.fg,
        border: `1px solid ${editorColors.gutterBorder}`,
      },
      '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
        backgroundColor: editorColors.selection,
        color: editorColors.fg,
      },
    },
    { dark: isDark }
  );

  const highlightStyle = HighlightStyle.define(tokenStyles);
  return [uiTheme, syntaxHighlighting(highlightStyle)];
}

const midnightTheme = createTheme(
  {
    bg: '#0d1117',
    fg: '#e6edf3',
    cursor: '#58a6ff',
    selection: 'rgba(56, 139, 253, 0.28)',
    activeLine: 'rgba(110, 118, 129, 0.08)',
    gutterBg: '#0d1117',
    gutterFg: '#586270',
    gutterActiveFg: '#c9d1d9',
    gutterBorder: '#1f2630',
    bracketMatch: 'rgba(56, 139, 253, 0.18)',
    bracketOutline: 'rgba(88, 166, 255, 0.45)',
    searchMatch: 'rgba(210, 153, 34, 0.35)',
    tooltipBg: '#161b22',
  },
  [
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword], color: '#ff7b72' },
    { tag: [t.definitionKeyword, t.modifier], color: '#ff7b72' },
    { tag: [t.function(t.variableName), t.function(t.propertyName), t.labelName], color: '#d2a8ff' },
    { tag: [t.className, t.typeName, t.namespace], color: '#ffa657' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#a5d6ff' },
    { tag: [t.number, t.integer, t.float, t.bool, t.atom], color: '#79c0ff' },
    { tag: [t.variableName], color: '#e6edf3' },
    { tag: [t.propertyName, t.attributeName], color: '#79c0ff' },
    { tag: [t.operator, t.punctuation, t.separator], color: '#c9d1d9' },
    { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], color: '#8b949e', fontStyle: 'italic' },
    { tag: [t.meta, t.annotation], color: '#ffa657' },
    { tag: t.invalid, color: '#ffa198', textDecoration: 'underline' },
  ],
  true
);

const draculaTheme = createTheme(
  {
    bg: '#1c1e26',
    fg: '#f8f8f2',
    cursor: '#f8f8f2',
    selection: 'rgba(189, 147, 249, 0.28)',
    activeLine: 'rgba(68, 71, 90, 0.35)',
    gutterBg: '#1c1e26',
    gutterFg: '#6272a4',
    gutterActiveFg: '#f8f8f2',
    gutterBorder: '#282a36',
    bracketMatch: 'rgba(80, 250, 123, 0.16)',
    bracketOutline: 'rgba(80, 250, 123, 0.45)',
    searchMatch: 'rgba(241, 250, 140, 0.28)',
    tooltipBg: '#242733',
  },
  [
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], color: '#ff79c6' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#50fa7b' },
    { tag: [t.className, t.typeName, t.namespace], color: '#8be9fd', fontStyle: 'italic' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#f1fa8c' },
    { tag: [t.number, t.integer, t.float, t.bool, t.atom], color: '#bd93f9' },
    { tag: [t.variableName], color: '#f8f8f2' },
    { tag: [t.propertyName, t.attributeName], color: '#8be9fd' },
    { tag: [t.operator], color: '#ff79c6' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: '#6c79a6', fontStyle: 'italic' },
    { tag: [t.meta, t.annotation], color: '#ffb86c' },
  ],
  true
);

const githubLightTheme = createTheme(
  {
    bg: '#ffffff',
    fg: '#1f2328',
    cursor: '#0969da',
    selection: 'rgba(9, 105, 218, 0.16)',
    activeLine: 'rgba(234, 238, 242, 0.55)',
    gutterBg: '#ffffff',
    gutterFg: '#8c959f',
    gutterActiveFg: '#1f2328',
    gutterBorder: '#eaeef2',
    bracketMatch: 'rgba(9, 105, 218, 0.12)',
    bracketOutline: 'rgba(9, 105, 218, 0.4)',
    searchMatch: 'rgba(255, 211, 61, 0.45)',
    tooltipBg: '#f6f8fa',
  },
  [
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], color: '#cf222e' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#8250df' },
    { tag: [t.className, t.typeName, t.namespace], color: '#953800' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#0a3069' },
    { tag: [t.number, t.integer, t.float, t.bool, t.atom], color: '#0550ae' },
    { tag: [t.variableName], color: '#1f2328' },
    { tag: [t.propertyName, t.attributeName], color: '#0550ae' },
    { tag: [t.operator], color: '#cf222e' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: '#6e7781', fontStyle: 'italic' },
    { tag: [t.meta, t.annotation], color: '#953800' },
  ],
  false
);

const solarizedLightTheme = createTheme(
  {
    bg: '#fdf6e3',
    fg: '#586e75',
    cursor: '#268bd2',
    selection: 'rgba(38, 139, 210, 0.18)',
    activeLine: '#eee8d5',
    gutterBg: '#f6efdc',
    gutterFg: '#93a1a1',
    gutterActiveFg: '#586e75',
    gutterBorder: '#e6dec6',
    bracketMatch: 'rgba(42, 161, 152, 0.18)',
    bracketOutline: 'rgba(42, 161, 152, 0.45)',
    searchMatch: 'rgba(181, 137, 0, 0.28)',
    tooltipBg: '#eee8d5',
  },
  [
    { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword, t.definitionKeyword], color: '#859900' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#268bd2' },
    { tag: [t.className, t.typeName, t.namespace], color: '#b58900' },
    { tag: [t.string, t.special(t.string), t.regexp], color: '#2aa198' },
    { tag: [t.number, t.integer, t.float, t.bool, t.atom], color: '#d33682' },
    { tag: [t.variableName], color: '#586e75' },
    { tag: [t.propertyName, t.attributeName], color: '#268bd2' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: '#93a1a1', fontStyle: 'italic' },
    { tag: [t.meta, t.annotation], color: '#cb4b16' },
  ],
  false
);

const oneDarkWrapper = [
  oneDark,
  EditorView.theme({
    '&': { height: '100%' },
    '.cm-content': { padding: '14px 0' },
  }),
];

export function getThemeExtension(themeId) {
  switch (themeId) {
    case 'one-dark':
      return oneDarkWrapper;
    case 'dracula':
      return draculaTheme;
    case 'github-light':
      return githubLightTheme;
    case 'solarized-light':
      return solarizedLightTheme;
    case 'midnight':
    default:
      return midnightTheme;
  }
}
