// Blog Manager: turns an uploaded .txt / .html / .md file into a blog post (title, description, category, keywords, article).
(() => {
  const CATS = {
    SAP: [/\bsap\b/gi, /s\/4\s*hana/gi, /\babap\b/gi, /\bfiori\b/gi],
    ERP: [/\berp\b/gi, /\bodoo\b/gi, /infor ln/gi, /\buat\b/gi, /go-?live/gi],
    CRM: [/\bcrm\b/gi, /\bleads?\b/gi, /sales pipeline/gi],
    'Power BI': [/power ?bi/gi, /\bdax\b/gi, /\bibcs\b/gi, /power query/gi],
    'Google Sheets': [/google sheets?/gi, /apps? script/gi],
    Automation: [/automat(?:e|ion|ed)/gi, /\bworkflow/gi],
    'Data Analysis': [/data analy/gi, /\bsql\b/gi, /\bpython\b/gi, /\bexcel\b/gi],
  };
  const KEYS = ['SAP S/4HANA', 'SAP PP', 'SAP SD', 'SAP MM', 'SAP', 'ERP implementation', 'custom ERP', 'ERP', 'Odoo', 'Infor LN', 'UAT', 'Tally', 'Busy', 'CRM', 'Power BI', 'DAX', 'IBCS',
    'Google Sheets', 'Apps Script', 'automation', 'inventory management', 'production planning', 'MRP', 'BOM', 'SQL', 'Excel', 'dashboard', 'small business', 'manufacturing', 'pharma'];
  const plain = (md) => md.replace(/\[\[[^[\]|\n]+\|([^[\]\n]*)\]\]/g, '$1').replace(/^[ \t]*\[\[[^[\]\n]*\]\][ \t]*$/gm, ' ').replace(/\[\[(?:\w+:)?([^[\]\n]*)\]\]/g, (_, x) => x.replace(/-/g, ' ')).replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^[ \t]*(?:#{1,6}|>|[-*+]|\d+[.)])[ \t]+/gm, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, '$1').replace(/[*_`~|]/g, '').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
  const cut = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const x = s.slice(0, n + 1); const dot = Math.max(x.lastIndexOf('. '), x.lastIndexOf('? '), x.lastIndexOf('। ')); return dot > n * 0.55 ? x.slice(0, dot + 1) : `${x.slice(0, Math.max(x.lastIndexOf(' '), 40)).replace(/[,;:\s-]+$/, '')}…`; };
  const slugify = (s) => { const x = String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); return x.length <= 60 ? x : x.slice(0, 61).replace(/-[^-]*$/, ''); };

  function describe(md) {
    for (const b of md.split(/\n{2,}/)) {
      if (/^\s*(#|\[\[[^\]]*\]\]\s*$|!\[|[-*+] |\d+[.)] |>|\||```|<)/.test(b)) continue;
      const t = plain(b).trim(); if (t.length >= 40) return cut(t, 155);
    }
    return cut(plain(md), 155);
  }
  function guessCategory(title, md) {
    const text = `${title} ${title} ${title} ${plain(md)}`; let best = 'ERP', top = 0;
    for (const [c, list] of Object.entries(CATS)) { const n = list.reduce((s, r) => s + (text.match(r) || []).length, 0); if (n > top) { top = n; best = c; } }
    return best;
  }
  function guessTags(title, md) {
    const text = `${title} ${plain(md)}`.toLowerCase(), out = [];
    for (const k of KEYS) { const l = k.toLowerCase(); if (new RegExp(`(^|[^a-z0-9])${l.replace(/[/]/g, '\\/')}(?![a-z0-9])`).test(text) && !out.some((o) => o.toLowerCase().includes(l))) out.push(k); if (out.length === 6) break; }
    return out;
  }
  const freeTags = (md) => md.replace(/\\\[\\\[(.+?)\\\]\\\]/g, (_, x) => `[[${x.replace(/\\(.)/g, '$1')}]]`); // \[\[contact\]\] → [[contact]]
  function finish(p) {
    p.title = p.title.replace(/\s+/g, ' ').trim(); p.body = freeTags(p.body).replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
    p.description = p.description ? p.description.replace(/\s+/g, ' ').trim() : describe(p.body);
    p.category ||= guessCategory(p.title, p.body);
    if (!p.tags?.length) p.tags = guessTags(p.title, p.body);
    return p;
  }

  // ---------- plain text ----------
  const LABEL = /^(title|description|meta description|category|tags|keywords|slug)\s*[:：]\s*(.+)$/i;
  const BUL = /^\s*(?:[•●▪◦‣·–—]|[-*+](?=\s))\s*/;
  const NUM = /^\s*(\d{1,2})[.)]\s+/;
  const isMd = (t) => /^#{1,4} \S/m.test(t) || (/\*\*[^*\n]+\*\*/.test(t) && /^\s*[-*] \S/m.test(t)) || /\[[^\]\n]+\]\(https?:/.test(t);
  // "<" in ordinary text must stay text on the website
  const safe = (s) => s.replace(/&(?=#?\w+;)/g, '&amp;').replace(/<(?=[a-z/!?])/gi, '&lt;');
  function headingLike(l, prev, next) {
    const t = l.trim();
    if (!t || t.length > 90 || /^\[\[.*\]\]$/.test(t) || BUL.test(l) || /[.,;:।]$/.test(t) || /^https?:/.test(t) || !/[\p{L}]/u.test(t) || t.split(/\s+/).length > 14) return false;
    if (prev?.trim() || !next) return false; // a heading starts a new block and has text after it
    return true;
  }
  function fromText(text) {
    text = text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
    const box = text.match(/^(`{3,}|~{3,})[^\n]*\n(\s*(?:\*\*)?Title\s*:[\s\S]*?)\n\1[ \t]*$/im); // ```  Title: …  ```
    if (box) text = box[2]; else if (/^(?:\*\*)?Title\s*:/im.test(text) && /^(?:\*\*)?(Slug|Description)\s*:/im.test(text)) text = text.slice(text.search(/^(?:\*\*)?Title\s*:/im)).replace(/\n`{3,}\s*$/, '\n');
    let lines = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n').map((l) => l.replace(/\s+$/, ''));
    const p = { title: '', description: '', category: '', tags: [], slug: '', body: '' };
    while (lines.length && !lines[0].trim()) lines.shift();
    for (;;) { // "Title: …" style lines at the top
      const m = lines[0]?.replace(/\*\*/g, '').trim().match(LABEL); if (!m) break;
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (k === 'title') p.title = v; else if (k.includes('description')) p.description = v; else if (k === 'category') p.category = v; else if (k === 'slug') p.slug = slugify(v.split('/').filter(Boolean).pop() || ''); else p.tags = v.split(',').map((x) => x.trim()).filter(Boolean);
      lines.shift(); while (lines.length && !lines[0].trim()) lines.shift();
    }
    if (isMd(lines.join('\n'))) {
      if (!p.title) { const i = lines.findIndex((l) => l.trim()); const h = lines[i]?.match(/^#\s+(.+)/); if (h || (lines[i] && lines[i].length < 110 && !/^#|[.।]$/.test(lines[i]))) { p.title = plain((h ? h[1] : lines[i]).trim()); lines.splice(i, 1); } }
      let code = false;
      p.body = lines.map((l) => { if (/^\s*```/.test(l)) { code = !code; return l; } return code ? l : safe(l).replace(/^# (?=\S)/, '## '); }).join('\n');
      return finish(p);
    }
    if (!p.title && lines[0] && lines[0].trim().length <= 130 && !/[.।]$/.test(lines[0].trim())) p.title = lines.shift().trim();
    const blanks = lines.some((l, i) => !l.trim() && i > 0 && i < lines.length - 1);
    const out = []; let para = [], list = null;
    const esc = (s) => safe(s.trim()).replace(/([*_`[\]])/g, '\\$1').replace(/^(#{1,6}\s|>|\+\s)/, '\\$1');
    const flush = () => { if (para.length) { out.push(para.join(' ')); para = []; } if (list) { out.push(list.join('\n')); list = null; } };
    lines.forEach((l, i) => {
      if (!l.trim()) { // keep one list together when its items are separated by blank lines
        const n = lines.slice(i + 1).find((x) => x.trim()); if (list && n && (BUL.test(n) || NUM.test(n)) && BUL.test(n) === /^-/.test(list[0])) return; flush(); return; }
      const next = lines.slice(i + 1).find((x) => x.trim());
      const alone = !lines[i + 1]?.trim();
      const num = l.match(NUM);
      if (BUL.test(l)) { if (para.length || (list && !/^-/.test(list[0]))) flush(); (list ||= []).push(`- ${esc(l.replace(BUL, ''))}`); return; }
      if (num) {
        const nn = next?.match(NUM); const pn = lines.slice(0, i).reverse().find((x) => x.trim())?.match(NUM);
        if (!nn && !pn && headingLike(l.replace(NUM, ''), lines[i - 1], next)) { flush(); out.push(`## ${esc(l)}`); return; } // "1. Heading" followed by a paragraph
        if (para.length || (list && /^-/.test(list[0]))) flush(); (list ||= []).push(`${num[1]}. ${esc(l.replace(NUM, ''))}`); return;
      }
      if (headingLike(l, blanks ? lines[i - 1] : '', next) && (blanks ? alone || lines[i + 1].length > 90 : l.length < 70 && lines[i + 1]?.length > 90)) { flush(); out.push(`## ${esc(l)}`); return; }
      if (list) flush();
      if (para.length) { const before = lines[i - 1]; if (!(before.length >= 55 && before.length <= 110 && !/[.!?:।]$/.test(before))) flush(); } // join only lines that were wrapped by the editor
      para.push(esc(l));
    });
    flush(); p.body = out.join('\n\n');
    return finish(p);
  }

  // ---------- HTML ----------
  function converter() {
    const t = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*', hr: '---' });
    t.use(turndownPluginGfm.gfm); const own = t.escape.bind(t);
    t.escape = (s) => own(s).replace(/&(?=#?\w+;)/g, '&amp;').replace(/<(?=[a-z/!?])/gi, '&lt;');
    return t;
  }
  function htmlToMd(root, warnings, images) {
    const doc = root.ownerDocument;
    if (root.querySelector('iframe,video,object,embed')) warnings.push('The file had a video or embed. It was left out; add its link to the article instead.');
    root.querySelectorAll('script,style,noscript,template,iframe,video,audio,object,embed,form,button,input,select,svg,canvas,nav,aside,link,meta').forEach((e) => e.remove());
    root.querySelectorAll('[hidden],[aria-hidden="true"]').forEach((e) => e.remove());
    root.querySelectorAll('span,font').forEach((e) => { const s = e.getAttribute('style') || ''; if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(s) && e.textContent.trim() && !e.closest('h1,h2,h3,h4,h5,h6,b,strong')) { const b = doc.createElement('strong'); b.append(...e.childNodes); e.replaceWith(b); } });
    root.querySelectorAll('b,strong').forEach((e) => { if (/font-weight\s*:\s*(normal|400)/i.test(e.getAttribute('style') || '') || e.querySelector('p,div,h1,h2,h3,ul,ol')) e.replaceWith(...e.childNodes); }); // Google Docs wraps everything in <b>
    root.querySelectorAll('h1').forEach((h) => { const n = doc.createElement('h2'); n.append(...h.childNodes); h.replaceWith(n); });
    root.querySelectorAll('h2,h3,h4,h5,h6').forEach((h) => { if (!h.textContent.trim()) h.remove(); else h.querySelectorAll('b,strong').forEach((b) => b.replaceWith(...b.childNodes)); });
    const lost = [];
    root.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '', alt = (img.getAttribute('alt') || '').replace(/[[\]\n]/g, ' ').trim();
      const m = src.match(/^data:image\/(png|jpe?g|webp|gif);base64,(.+)$/is);
      if (m) { const key = `/images/blog/__import-${images.length + 1}`; images.push({ key, alt, src }); img.setAttribute('src', key); } else if (!/^https:\/\//i.test(src)) { lost.push(src.split(/[\\/]/).pop() || 'photo'); img.remove(); }
      img.setAttribute('alt', alt); img.removeAttribute('title');
    });
    if (lost.length) warnings.push(`These photos were not inside the file. Add them with the Photo button: ${[...new Set(lost)].join(', ')}`);
    root.querySelectorAll('a').forEach((a) => { const h = a.getAttribute('href') || ''; if (!/^(https?:|mailto:|tel:|\/|#)/i.test(h)) a.replaceWith(...a.childNodes); });
    // tables without a header row: use the first row as header
    root.querySelectorAll('table').forEach((t) => { t.querySelectorAll('td p,th p,td div,th div').forEach((x) => x.replaceWith(...x.childNodes, ' ')); const r = t.rows[0]; if (r && !t.querySelector('th')) [...r.cells].forEach((c) => { const th = doc.createElement('th'); th.append(...c.childNodes); c.replaceWith(th); }); });
    return converter().turndown(root).split(/(^```[\s\S]*?^```)/m).map((x, i) => (i % 2 ? x : x.replace(/^(\s*)-   /gm, '$1- ').replace(/^(\s*\d+\.)  /gm, '$1 '))).join('').replace(/^(#{2,6}) (.*)$/gm, (_, h, x) => `${h} ${x.replace(/^(\d+)\\\./, '$1.')}`);
  }
  function fromHtml(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html'), warnings = [], images = [];
    const meta = (q) => doc.querySelector(q)?.getAttribute('content')?.trim() || '';
    const root = doc.querySelector('article') || doc.querySelector('main') || doc.body;
    root.querySelectorAll('footer').forEach((f) => f.remove());
    const h1 = root.querySelector('h1') || doc.querySelector('h1');
    const h = h1 || root.querySelector('h2');
    const title = (h1?.textContent || meta('meta[property="og:title"]') || doc.title || h?.textContent || '').replace(/\s+/g, ' ').trim();
    if (h1) h1.remove(); else if (h && h.textContent.trim() === title) h.remove();
    const p = { title, description: meta('meta[name="description"]') || meta('meta[property="og:description"]'), category: '', slug: '',
      tags: meta('meta[name="keywords"]').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 8), body: htmlToMd(root, warnings, images) };
    return { ...finish(p), warnings, images };
  }

  async function readText(file) { // Notepad may save as UTF-8, UTF-16 or the old Windows encoding
    const b = new Uint8Array(await file.arrayBuffer());
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
  }
  async function fromFile(file) {
    if (!/\.(txt|html?|md)$/i.test(file.name)) throw new Error('Use a .txt or .html file. For a Word file, copy the text and paste it into a blank post.');
    if (file.size > 12e6) throw new Error('The file is too large (12 MB at most).');
    const text = await readText(file);
    if (!text.trim()) throw new Error('The file is empty.');
    const html = /\.html?$/i.test(file.name) || /^\s*(<!doctype html|<html)/i.test(text);
    const p = html ? fromHtml(text) : { ...fromText(text), warnings: [], images: [] };
    if (!p.body) throw new Error('No article text was found in this file.');
    if (!p.title) { p.title = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '); p.warnings.push('The file had no title, so the file name was used. Please check the title.'); }
    p.slug ||= slugify(p.title);
    return p;
  }
  function fromClipboard(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html'), warnings = [], images = [];
    return { md: freeTags(htmlToMd(doc.body, warnings, images)).trim(), images };
  }
  window.Importer = { fromFile, fromText, fromHtml, fromClipboard, slugify, plain, cats: Object.keys(CATS) };
})();
