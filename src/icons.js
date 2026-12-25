const svg = (inner, size = 16, cls = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true">${inner}</svg>`;

export const icons = {
  logo: () =>
    `<img src="./assets/aistudio/Neon_Q_Coding_Orbit_Logo_61341960.png" alt="Quro" class="brand-logo" width="26" height="26" />`,

  play: (size = 14) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 4.8a1 1 0 0 1 1.52-.85l11.2 6.8a1 1 0 0 1 0 1.7l-11.2 6.8a1 1 0 0 1-1.52-.85V4.8Z"/></svg>`,

  stop: (size = 13) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2.5"/></svg>`,

  sun: (size = 16) =>
    svg(
      `<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>`,
      size
    ),

  moon: (size = 16) =>
    svg(`<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>`, size),

  settings: (size = 16) =>
    svg(
      `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>`,
      size
    ),

  copy: (size = 14) =>
    svg(
      `<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>`,
      size
    ),

  check: (size = 14) => svg(`<path d="M20 6 9 17l-5-5"/>`, size),

  download: (size = 14) =>
    svg(
      `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>`,
      size
    ),

  rotateCcw: (size = 14) =>
    svg(`<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>`, size),

  trash: (size = 14) =>
    svg(
      `<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>`,
      size
    ),

  close: (size = 16) => svg(`<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`, size),

  spinner: (size = 14) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" class="spin-icon" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>`,

  terminal: (size = 20) =>
    svg(`<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>`, size),

  vscode: (size = 18) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.2 2.1 9.1 9.4 4.6 6 2 7.5v9l2.6 1.5 4.5-3.4 8.1 7.3L22 20V4l-4.8-1.9ZM4.5 9.1l2.8 2.9-2.8 2.9V9.1Zm6.2 2.9 5.7-4.6v9.2l-5.7-4.6Zm8.1-6.4 1.1-.5v14l-1.1-.5V5.6Z"/></svg>`,

  plus: (size = 16) => svg(`<path d="M12 5v14M5 12h14"/>`, size),

  alertCircle: (size = 14) =>
    svg(
      `<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>`,
      size
    ),

  checkCircle: (size = 14) =>
    svg(`<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>`, size),

  warningTriangle: (size = 14) =>
    svg(
      `<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>`,
      size
    ),

  wrap: (size = 14) =>
    svg(
      `<line x1="3" x2="21" y1="6" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/><line x1="3" x2="10" y1="18" y2="18"/>`,
      size
    ),

  jsBadge: () =>
    `<span class="lang-mark lang-mark-js" aria-hidden="true">JS</span>`,

  pyBadge: () =>
    `<span class="lang-mark lang-mark-py" aria-hidden="true">Py</span>`,

  htmlBadge: () =>
    `<span class="lang-mark lang-mark-html" aria-hidden="true">&lt;/&gt;</span>`,

  refresh: (size = 14) =>
    svg(
      `<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>`,
      size
    ),

  smartphone: (size = 14) =>
    svg(
      `<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>`,
      size
    ),

  monitor: (size = 14) =>
    svg(
      `<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>`,
      size
    ),

  zap: (size = 14) =>
    svg(
      `<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>`,
      size
    ),
};
