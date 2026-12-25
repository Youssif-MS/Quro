import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSPACE_FILES,
  normalizeWorkspaceFiles,
  normalizeOpenFileIds,
  resolveActiveWorkspaceFile,
} from '../src/workspace.js';

test('restores only valid unique workspace files', () => {
  const files = normalizeWorkspaceFiles([
    { id: 'one', name: 'app.js', type: 'javascript' },
    { id: 'one', name: 'other.py', type: 'python' },
    { id: 'two', name: 'APP.JS', type: 'javascript' },
    { id: 'bad/name', name: 'valid.py', type: 'python' },
    { id: 'three', name: '../escape.js', type: 'javascript' },
    { id: 'four', name: 'wrong.py', type: 'javascript' },
    { id: 'five', name: 'style.css', type: 'css' },
  ]);

  assert.deepEqual(files, [
    { id: 'one', name: 'app.js', type: 'javascript' },
    { id: 'five', name: 'style.css', type: 'css' },
  ]);
});

test('falls back to defaults for invalid or empty workspace data', () => {
  assert.deepEqual(normalizeWorkspaceFiles(null), DEFAULT_WORKSPACE_FILES);
  assert.deepEqual(normalizeWorkspaceFiles([{ id: 'x', name: 'nope.txt', type: 'text' }]), DEFAULT_WORKSPACE_FILES);
});

test('removes duplicate and stale open-tab ids while preserving order', () => {
  const files = normalizeWorkspaceFiles([
    { id: 'a', name: 'a.js', type: 'javascript' },
    { id: 'b', name: 'b.py', type: 'python' },
  ]);
  assert.deepEqual(normalizeOpenFileIds(['b', 'b', 'missing', 'a'], files), ['b', 'a']);
  assert.deepEqual(normalizeOpenFileIds([], files), ['a', 'b']);
});

test('active file always points to an existing open tab', () => {
  const files = normalizeWorkspaceFiles([
    { id: 'a', name: 'a.js', type: 'javascript' },
    { id: 'b', name: 'b.py', type: 'python' },
  ]);
  assert.deepEqual(resolveActiveWorkspaceFile('b', ['a', 'b'], files), {
    activeId: 'b',
    openIds: ['a', 'b'],
  });
  assert.deepEqual(resolveActiveWorkspaceFile('missing', ['a'], files), {
    activeId: 'a',
    openIds: ['a'],
  });
  assert.deepEqual(resolveActiveWorkspaceFile('b', ['a'], files), {
    activeId: 'a',
    openIds: ['a'],
  });
});
