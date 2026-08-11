import { useEffect, useMemo, useRef } from 'react';
import './PreviewFrame.css';

function mimeFor(name) {
  if (name.endsWith('.css')) return 'text/css';
  if (name.endsWith('.js')) return 'text/javascript';
  if (name.endsWith('.json')) return 'application/json';
  return 'text/plain';
}

function rewriteOne(pre, url, post, blobMap) {
  if (/^(https?:|data:|blob:|#)/i.test(url)) return pre + url + post;
  const name = url.split('/').pop();
  return blobMap.has(name) ? pre + blobMap.get(name) + post : pre + url + post;
}

// Only href/src on link/script/img get rewritten to blob URLs — CSS url(...),
// srcset, <base>, form action, and anything built at runtime via JS aren't
// covered. Full coverage would need a Service-Worker-backed virtual
// filesystem; out of scope here (known, documented limitation).
function rewriteAssetRefs(html, blobMap) {
  let out = html;
  out = out.replace(/(<link\b[^>]*\bhref=["'])([^"']+)(["'])/gi, (m, pre, url, post) => rewriteOne(pre, url, post, blobMap));
  out = out.replace(/(<script\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (m, pre, url, post) => rewriteOne(pre, url, post, blobMap));
  out = out.replace(/(<img\b[^>]*\bsrc=["'])([^"']+)(["'])/gi, (m, pre, url, post) => rewriteOne(pre, url, post, blobMap));
  return out;
}

// Partial mitigation for running model-generated content unsandboxed (the
// iframe shares our origin so blob-URL navigation works — see below — but
// that means it can't be sandboxed later without breaking navigation).
// Blocks the clearest exfiltration path (fetch/XHR to a third-party origin)
// without breaking legitimate same-page interactivity.
const CSP_META = '<meta http-equiv="Content-Security-Policy" content="connect-src \'self\' blob:; form-action \'self\';">';

// A relative <a href="about.html"> can't resolve against a blob: document
// the way it would against a real URL, so instead of trying to rewrite it
// (which runs into a genuine circular-dependency problem once pages link to
// each other), we intercept the click and hand navigation to the parent app.
const NAV_SCRIPT = '<script>document.addEventListener("click",function(e){var a=e.target.closest("a[href]");if(!a)return;var href=a.getAttribute("href");if(href&&/^[\\w-]+\\.html$/i.test(href)){e.preventDefault();window.parent.postMessage({meetoraNavigate:href},"*");}});</script>';

function injectHead(html, snippet) {
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head([^>]*)>/i, `<head$1>${snippet}`);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html([^>]*)>/i, `<html$1><head>${snippet}</head>`);
  return snippet + html;
}

function injectBeforeBodyEnd(html, snippet) {
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${snippet}</body>`);
  return html + snippet;
}

function prepareHtml(content, blobMap, includeNav) {
  let out = rewriteAssetRefs(content, blobMap);
  out = injectHead(out, CSP_META);
  if (includeNav) out = injectBeforeBodyEnd(out, NAV_SCRIPT);
  return out;
}

function PreviewFrame({ files, activeFileName, onActiveFileChange, view }) {
  const iframeRef = useRef(null);
  const isMulti = files.length > 1;
  const activeFile = files.find((f) => f.name === activeFileName) || files[0];
  const isHtml = activeFile?.name.endsWith('.html');

  // Built once per `files` identity change, not per tab click — every page's
  // asset references are rewritten against the same complete map in one pass.
  const blobMap = useMemo(() => {
    if (!isMulti) return new Map();
    const map = new Map();
    for (const f of files) {
      if (f.name.endsWith('.html')) continue;
      map.set(f.name, URL.createObjectURL(new Blob([f.content], { type: mimeFor(f.name) })));
    }
    for (const f of files) {
      if (!f.name.endsWith('.html')) continue;
      const prepared = prepareHtml(f.content, map, true);
      map.set(f.name, URL.createObjectURL(new Blob([prepared], { type: 'text/html' })));
    }
    return map;
  }, [files, isMulti]);

  // Revoke the whole previous batch only when the set actually changes (a
  // new generation/edit) or on unmount — never per in-iframe navigation
  // between pages of the same batch.
  useEffect(() => {
    return () => {
      for (const url of blobMap.values()) URL.revokeObjectURL(url);
    };
  }, [blobMap]);

  useEffect(() => {
    if (!isMulti) return;
    const handler = (e) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const name = e.data?.meetoraNavigate;
      if (name && files.some((f) => f.name === name)) onActiveFileChange(name);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [files, isMulti, onActiveFileChange]);

  return (
    <>
      {isMulti && (
        <div className="file-tabs">
          {files.map((f) => (
            <button
              key={f.name}
              className={`file-tab ${f.name === activeFileName ? 'active' : ''}`}
              onClick={() => onActiveFileChange(f.name)}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      {view === 'preview' && isHtml && (
        <div className="preview-frame-inner">
          {isMulti ? (
            <iframe ref={iframeRef} title="preview" src={blobMap.get(activeFile.name)} />
          ) : (
            <iframe title="preview" srcDoc={prepareHtml(activeFile.content, blobMap, false)} />
          )}
        </div>
      )}
      {(view === 'code' || !isHtml) && <div className="code-view">{activeFile?.content}</div>}
    </>
  );
}

export default PreviewFrame;
