// Link tags for blog posts. Used by build.mjs (the website) and by the Blog Manager (preview), so both always agree.
//
//   [[contact]]                       link with its normal text
//   [[contact|Talk to me]]            link with your own text
//   [[blog:custom-erp-vs-ready-made-erp]]   [[service:sap-implementation]]   [[category:erp]]
//   [[https://example.com|Any text]]
//
// Inside a sentence a tag becomes a text link. Alone on its own line it becomes a button (blog and service: a card).
const TAG = /\[\[([^[\]|\n]+?)(?:\|([^[\]\n]*?))?\]\]/g;
const LINE = /^[ \t]*\[\[([^[\]|\n]+?)(?:\|([^[\]\n]*?))?\]\][ \t]*$/;
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mdText = (s) => String(s).replace(/([\\`*_[\]<>])/g, '\\$1');

// site = { links: {contact:{url,text}}, blog: {slug:{url,title,description,cover}}, service: {…}, category: {…} }
export function findTag(target, site) {
  const t = target.trim();
  if (/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)[^\s"'<>]*$/i.test(t)) return { kind: 'url', url: t, text: t.replace(/^(https?:\/\/|mailto:|tel:)/i, '').replace(/\/$/, '') };
  const [, group, slug] = t.match(/^(blog|service|category):\s*(.+)$/i) || [];
  if (group) { const g = group.toLowerCase(), k = slug.trim().toLowerCase().replace(/^\/+|\/+$/g, ''); const x = Object.hasOwn(site[g] || {}, k) ? site[g][k] : null; return x ? { kind: g, ...x, text: x.title } : null; }
  const k = t.toLowerCase(); return Object.hasOwn(site.links, k) ? { kind: 'link', ...site.links[k] } : null;
}
const attrs = (url) => `href="${esc(url)}"${/^https?:\/\//i.test(url) && !/^https?:\/\/(www\.)?vinaybi\.in(\/|$)/i.test(url) ? ' target="_blank" rel="noopener"' : ''}`;
function block(x, text) {
  if (x.kind === 'blog' || x.kind === 'service') {
    return `<div class="tag-row"><a class="tag-card" ${attrs(x.url)}>${x.cover ? `<img src="${esc(x.cover)}" alt="" loading="lazy" decoding="async">` : ''}<span><small>${x.kind === 'blog' ? 'Read next' : 'Service'}</small><strong>${esc(text || x.title)}</strong><em>${esc(x.description || '')}</em></span></a></div>`;
  }
  return `<div class="tag-row"><a class="tag-btn" ${attrs(x.url)}>${esc(text || x.text)}</a></div>`;
}
// Returns { md, missing }. A tag that points to nothing leaves only its text in a sentence, and disappears on its own line.
export function expandTags(md, site) {
  const missing = []; let fence = '';
  const out = String(md).split('\n').map((line) => {
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (f) { if (!fence) fence = f[1]; else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = ''; return line; }
    if (fence) return line;
    const own = line.match(LINE);
    if (own) { const x = findTag(own[1], site); if (!x) { missing.push(own[1].trim()); return ''; } return `\n${block(x, own[2]?.trim())}\n`; }
    return line.split(/(`+[^`]*`+)/).map((part, i) => (i % 2 ? part : part.replace(TAG, (_, target, text) => {
      const x = findTag(target, site), own2 = text?.trim();
      if (!x) { missing.push(target.trim()); return mdText(own2 || target.replace(/^\w+:/, '').replace(/-/g, ' ').trim()); }
      return `[${mdText(own2 || x.text)}](<${x.url}>)`;
    }))).join('');
  });
  return { md: out.join('\n'), missing: [...new Set(missing)] };
}
