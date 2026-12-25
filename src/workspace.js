const TYPE_BY_EXTENSION = Object.freeze({
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  html: 'html',
  htm: 'html',
  css: 'css',
});

export const DEFAULT_WORKSPACE_FILES = Object.freeze([
  { id: 'javascript', name: 'main.js', type: 'javascript' },
  { id: 'python', name: 'main.py', type: 'python' },
  { id: 'html', name: 'index.html', type: 'html' },
  { id: 'css', name: 'styles.css', type: 'css' },
]);

export function normalizeWorkspaceFiles(saved) {
  if (!Array.isArray(saved)) return DEFAULT_WORKSPACE_FILES.map((file) => ({ ...file }));

  const seenIds = new Set();
  const seenNames = new Set();
  const valid = [];

  for (const file of saved) {
    if (!file || typeof file.id !== 'string' || typeof file.name !== 'string') continue;
    const id = file.id.trim();
    const name = file.name.trim();
    const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
    const expectedType = TYPE_BY_EXTENSION[extension];
    const normalizedName = name.toLocaleLowerCase();

    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
        !/^[\w.-]+$/.test(name) || name.startsWith('.') ||
        !expectedType || file.type !== expectedType ||
        seenIds.has(id) || seenNames.has(normalizedName)) continue;

    seenIds.add(id);
    seenNames.add(normalizedName);
    valid.push({ id, name, type: expectedType });
    if (valid.length >= 200) break;
  }

  return valid.length
    ? valid
    : DEFAULT_WORKSPACE_FILES.map((file) => ({ ...file }));
}

export function normalizeOpenFileIds(saved, files) {
  const validIds = new Set(files.map((file) => file.id));
  const defaultIds = DEFAULT_WORKSPACE_FILES
    .map((file) => file.id)
    .filter((id) => validIds.has(id));
  const fallback = defaultIds.length
    ? defaultIds
    : files.slice(0, 4).map((file) => file.id);

  if (!Array.isArray(saved)) return fallback;
  const valid = [...new Set(saved)].filter((id) =>
    typeof id === 'string' && validIds.has(id)
  );
  return valid.length ? valid : fallback;
}

export function resolveActiveWorkspaceFile(savedActive, openIds, files) {
  const fileIds = new Set(files.map((file) => file.id));
  const activeId = typeof savedActive === 'string' &&
    fileIds.has(savedActive) && openIds.includes(savedActive)
    ? savedActive
    : (openIds[0] || files[0]?.id || 'javascript');

  return {
    activeId,
    openIds: openIds.includes(activeId) ? [...openIds] : [...openIds, activeId],
  };
}
