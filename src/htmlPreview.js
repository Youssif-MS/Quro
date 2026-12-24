// Builds an isolated srcdoc document for the opaque-origin HTML/CSS preview iframe.
// Uses a restrictive CSP that permits inline styles/scripts and static assets
// while blocking network requests (connect-src 'none') and external form targets.

const PREVIEW_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com data:",
  "img-src data: blob: https: http:",
  "media-src data: blob: https:",
  "script-src 'unsafe-inline'",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const LOCAL_STYLESHEET_LINK_RE =
  /<link\b[^>]*\bhref\s*=\s*["'](?:\.\/)?styles\.css(?:\?[^"']*)?["'][^>]*\/?>/gi;

function buildCspMetaTag() {
  return `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}" />`;
}

function buildStyleTag(cssCode) {
  // Prevent a literal </style> inside user CSS from prematurely closing the style element
  const safeCss = String(cssCode || '').replace(/<\/style/gi, '<\\/style');
  return `<style data-coderun-styles="true">\n${safeCss}\n</style>`;
}

/**
 * Combines user HTML and CSS buffers into a complete standalone HTML5 document
 * suitable for `<iframe sandbox="allow-scripts" srcdoc="...">`.
 *
 * @param {string} htmlCode
 * @param {string} cssCode
 * @returns {string}
 */
export function buildPreviewDocument(htmlCode = '', cssCode = '') {
  const rawHtml = String(htmlCode ?? '');
  const rawCss = String(cssCode ?? '');
  const cspMeta = buildCspMetaTag();
  const styleTag = buildStyleTag(rawCss);

  const hasDocWrapper = /<!doctype\s+html|<html[\s>]/i.test(rawHtml);

  if (hasDocWrapper) {
    let doc = rawHtml;
    let injectedStyle = false;

    // Replace local <link href="styles.css"> references directly with the live CSS buffer
    if (LOCAL_STYLESHEET_LINK_RE.test(doc)) {
      LOCAL_STYLESHEET_LINK_RE.lastIndex = 0;
      doc = doc.replace(LOCAL_STYLESHEET_LINK_RE, () => {
        if (!injectedStyle) {
          injectedStyle = true;
          return styleTag;
        }
        return '';
      });
    }

    if (/<head[\s>]/i.test(doc)) {
      doc = doc.replace(
        /(<head\b[^>]*>)/i,
        `$1\n  ${cspMeta}`
      );
      if (!injectedStyle) {
        doc = doc.replace(/<\/head>/i, `  ${styleTag}\n</head>`);
        injectedStyle = true;
      }
      return doc;
    }

    // Full <html> document without explicit <head>
    const headBlock = `<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  ${cspMeta}\n  ${injectedStyle ? '' : styleTag}\n</head>`;
    return doc.replace(/(<html\b[^>]*>)/i, `$1\n${headBlock}`);
  }

  // Fragment mode: wrap user HTML markup cleanly in a complete HTML5 boilerplate
  const bodyHtml = rawHtml.replace(LOCAL_STYLESHEET_LINK_RE, '');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  ${cspMeta}
  ${styleTag}
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
