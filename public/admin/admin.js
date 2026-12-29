// Blog Manager screen. Talks only to /admin/api/* (worker/index.js); the GitHub token never reaches the browser.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const ic = (name) => { const t = document.createElement('template'); t.innerHTML = window.VI[name]; return t.content.firstChild; };
  const S = { posts: [], saved: '', today: '', cur: null, dirty: false, busy: false, tab: 'live', links: { links: {}, service: {}, category: {}, blog: {} } };
  const isLive = (p) => !p.draft && p.date <= S.today;

  let run = 0; // number of the newest "is it live yet?" check

  // ---------- small helpers ----------
  let toastTimer;
  function toast(text, bad = false) { const t = $('toast'); t.textContent = text; t.className = `bm-toast${bad ? ' bad' : ''}`; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 8000 : 3500); }
  function ask({ title, text = '', ok, input }) {
    const d = $('dialog'), i = $('dInput'); $('dTitle').textContent = title; $('dText').textContent = text; $('dText').hidden = !text; $('dOk').textContent = ok;
    i.hidden = input === undefined; i.value = input ?? ''; d.returnValue = ''; d.showModal(); if (!i.hidden) i.select();
    return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'ok' ? (input === undefined ? true : i.value.trim()) : null), { once: true }));
  }
  $('dInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('dialog').close('ok'); } });
  async function api(path, body) {
    let r; if (['save', 'order', 'delete'].includes(path)) { run++; $('live').hidden = true; } // the strip on top belongs to an earlier change
    try { r = await fetch(`/admin/api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Blog-Manager': '1' }, body: JSON.stringify(body) } : { cache: 'no-store' }); } catch { throw new Error('No internet. Check your connection and try again.'); }
    const d = await r.json().catch(() => ({ error: `The server did not answer (${r.status}).` }));
    if (r.status === 401 && path !== 'login') showLogin();
    if (!r.ok) throw Object.assign(new Error(d.code === 'login' && S.cur ? 'Your login has expired. Log in again, your article is still here.' : d.error), { code: d.code });
    return d;
  }
  async function busy(btn, text, fn) {
    if (S.busy) return; S.busy = true; const label = btn.querySelector('span') || btn, old = label.textContent, all = [...document.querySelectorAll('.bm-actions .btn,.bm-order .btn')];
    label.textContent = text; all.concat(btn).forEach((b) => { b.disabled = true; });
    try { return await fn(); } catch (e) { toast(e.message, true); } finally { S.busy = false; label.textContent = old; all.concat(btn).forEach((b) => { b.disabled = false; }); }
  }

  // ---------- login ----------
  function showLogin(note = '') { $('loading').hidden = true; $('login').hidden = false; $('logout').hidden = true; $('loginErr').textContent = note; $('password').value = ''; $('password').focus(); }
  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = e.submitter || e.target.querySelector('.btn'); b.disabled = true; $('loginErr').textContent = '';
    try { await api('login', { password: $('password').value }); $('password').value = ''; $('login').hidden = true; $('logout').hidden = false; if (!S.cur) await load(); } catch (err) { $('loginErr').textContent = err.message; } finally { b.disabled = false; }
  });
  $('logout').addEventListener('click', async () => { if (await leaveOk()) { S.dirty = false; try { await api('logout', {}); } catch { /* cookie also expires by itself */ } location.reload(); } });

  // ---------- list ----------
  const live = () => S.posts.filter(isLive), orderNow = () => live().map((p) => p.slug).join('\n');
  const setOrder = (slugs) => S.posts.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
  async function load() {
    const [d, l] = await Promise.all([api('posts'), fetch('/admin/links.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => S.links)]); S.links = l; S.posts = d.posts; S.today = d.today; S.saved = orderNow();
    $('loading').hidden = true; $('logout').hidden = false; $('login').hidden = true; $('listView').hidden = false; $('editView').hidden = true; S.cur = null; S.dirty = false; draw();
  }
  const thumb = (cover) => { const b = el('div', { className: 'bm-thumb' }); if (cover) { const i = el('img', { alt: '', loading: 'lazy', src: cover.replace(/\.(png|jpe?g)$/i, '.webp') }); i.onerror = () => i.remove(); b.append(i); } return b; };
  const nice = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date');
  function draw(focus) {
    const q = $('search').value.trim().toLowerCase(), list = $('list'); list.replaceChildren();
    const L = live(), D = S.posts.filter((p) => !isLive(p)).sort((a, b) => (a.date < b.date ? 1 : -1)), drafts = S.tab === 'draft', all = drafts ? D : L, home = new Set(L.slice(0, 3).map((p) => p.slug));
    $('nLive').textContent = L.length; $('nDraft').textContent = D.length; $('segLive').setAttribute('aria-selected', !drafts); $('segDraft').setAttribute('aria-selected', drafts); $('hintLive').hidden = drafts || !L.length; $('hintDraft').hidden = !drafts || !D.length;
    const show = all.filter((p) => !q || `${p.title} ${p.category} ${p.tags.join(' ')}`.toLowerCase().includes(q));
    show.forEach((p) => {
      const n = all.indexOf(p), row = el('li', { className: `bm-row${drafts ? ' is-draft' : ''}` }); row.dataset.slug = p.slug;
      const grip = el('button', { className: 'bm-grip', type: 'button', title: 'Drag to move', disabled: !!q, ariaLabel: `Move ${p.title}` }, ic('grip')); grip.addEventListener('pointerdown', (e) => startDrag(e, row));
      const open = el('button', { type: 'button', textContent: p.title }); open.addEventListener('click', () => edit(p));
      const meta = el('div', { className: 'bm-meta' }, el('span', { className: `bm-pill${isLive(p) ? '' : ' draft'}`, textContent: isLive(p) ? 'Live' : p.draft ? 'Draft' : 'Future date' }));
      if (home.has(p.slug)) meta.append(el('span', { className: 'bm-pill home', textContent: 'On homepage' }));
      meta.append(el('span', { textContent: p.category }), el('span', { textContent: nice(p.date) }));
      const mv = (dir, name, label) => { const b = el('button', { className: 'bm-ic', type: 'button', title: label, ariaLabel: `${p.title}: ${label}`, disabled: !!q || !L[n + dir] }, ic(name)); b.dataset.k = `${p.slug} ${name}`; b.addEventListener('click', () => { const s = L.map((x) => x.slug); s.splice(n, 1); s.splice(n + dir, 0, p.slug); setOrder(s); draw(b.dataset.k); }); return b; };
      const info = el('div', { className: 'bm-info' }, open, meta);
      if (drafts) { const b = el('button', { className: 'btn btn-ghost', type: 'button', textContent: 'Open' }); b.addEventListener('click', () => edit(p)); row.append(thumb(p.cover), info, b); } else row.append(grip, thumb(p.cover), info, el('div', { className: 'bm-move' }, mv(-1, 'up', 'Move up'), mv(1, 'down', 'Move down')));
      list.append(row);
    });
    if (!show.length) list.append(el('li', { className: 'bm-empty', textContent: q ? `No ${drafts ? 'draft' : 'published article'} matches your search.` : drafts ? 'You have no drafts. When you choose "Save draft" in an article, it appears here.' : 'Nothing is published yet. Upload a file or write your first article.' }));
    $('orderBar').hidden = orderNow() === S.saved;
    if (focus) [...list.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focus)?.focus();
  }
  function startDrag(e, row) {
    if (e.button) return; e.preventDefault(); const list = $('list'), grip = e.currentTarget; grip.setPointerCapture(e.pointerId); row.classList.add('drag'); let y = e.clientY, raf;
    const place = () => { const others = [...list.children].filter((r) => r !== row); const after = others.find((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (after ? after !== row.nextElementSibling : row !== list.lastElementChild) { list.insertBefore(row, after || null); } };
    const tick = () => { const edge = 90, v = y < edge + 64 ? -(edge + 64 - y) / 6 : y > innerHeight - edge ? (y - innerHeight + edge) / 6 : 0; if (v) { scrollBy({ top: v, behavior: 'instant' }); place(); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick);
    const move = (ev) => { y = ev.clientY; place(); };
    const end = () => { cancelAnimationFrame(raf); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); const s = [...list.children].map((r) => r.dataset.slug); setOrder(s); draw(); };
    // on document: moving the row in the page can drop the pointer capture
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  }
  $('search').addEventListener('input', () => draw());
  $('segLive').addEventListener('click', () => { S.tab = 'live'; draw(); }); $('segDraft').addEventListener('click', () => { S.tab = 'draft'; draw(); });
  $('orderUndo').addEventListener('click', () => { setOrder(S.saved.split('\n')); draw(); });
  $('orderSave').addEventListener('click', (e) => busy(e.currentTarget, 'Saving…', async () => { const r = await api('order', { order: live().map((p) => p.slug) }); S.saved = orderNow(); draw(); watchLive(r.commit, 'New order'); }));

  // ---------- upload ----------
  const orderOpen = () => { const open = orderNow() !== S.saved; if (open) toast('Save or undo the new order first.', true); return open; };
  async function take(file) {
    if (!file) return;
    if (orderOpen()) return;
    try { const p = await Importer.fromFile(file); await openEditor({ ...p, isNew: true, date: S.today }); } catch (e) { toast(e.message, true); }
  }
  $('file').addEventListener('change', (e) => { take(e.target.files[0]); e.target.value = ''; });
  for (const t of ['dragenter', 'dragover']) $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.add('over'); });
  for (const t of ['dragleave', 'drop']) $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.remove('over'); });
  $('drop').addEventListener('drop', (e) => take(e.dataTransfer.files[0]));
  for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => e.preventDefault()); // a file dropped beside the box must not leave the page
  const blankPost = () => ({ title: '', slug: '', description: '', category: 'ERP', tags: [], body: '', date: S.today, warnings: [], images: [], isNew: true });
  $('blank').addEventListener('click', () => { if (!orderOpen()) openEditor(blankPost()); });
  const edit = (p) => { if (orderOpen()) return; if (p.broken) return toast('The top part of this file is damaged. Fix it on GitHub.', true); openEditor({ ...p, warnings: [], images: [], isNew: false }); };

  // ---------- photos ----------
  const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This photo could not be opened. Use JPG, PNG or WebP.')); i.src = src; });
  const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The photo could not be prepared.'))), type, q));
  const readB64 = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
  async function shrink(src) { // at most 1600px wide; WebP (JPG where the browser cannot make WebP)
    const i = await loadImg(src), k = Math.min(1, 1600 / i.naturalWidth, 2400 / i.naturalHeight), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) }), g = c.getContext('2d');
    g.drawImage(i, 0, 0, c.width, c.height); let b = await toBlob(c, 'image/webp', 0.84), ext = 'webp';
    if (b.type !== 'image/webp') { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); b = await toBlob(c, 'image/jpeg', 0.86); ext = 'jpg'; }
    return { blob: b, ext };
  }
  const rid = () => Math.random().toString(36).slice(2, 7);
  async function addPhoto(src, name) { const { blob, ext } = await shrink(src); const base = (Importer.slugify(name || '') || 'photo').slice(0, 40).replace(/-+$/, ''); const file = `${base}-${rid()}.${ext}`, path = `/images/blog/${file}`; S.cur.photos.set(path, { name: file, blob, url: URL.createObjectURL(blob) }); return path; }

  // cover in the same design as the existing covers
  async function drawCover(title, category) {
    await Promise.all(['700 66px "Space Grotesk"', '600 21px "JetBrains Mono"', '500 22px Inter'].map((f) => document.fonts.load(f))).catch(() => {});
    const c = el('canvas', { width: 1200, height: 630 }), g = c.getContext('2d');
    let f = g.createLinearGradient(0, 0, 1200, 630); f.addColorStop(0, '#1e1b4b'); f.addColorStop(0.55, '#3730a3'); f.addColorStop(1, '#4f46e5'); g.fillStyle = f; g.fillRect(0, 0, 1200, 630);
    f = g.createRadialGradient(1120, 60, 0, 1120, 60, 420); f.addColorStop(0, 'rgba(18,194,174,.42)'); f.addColorStop(1, 'rgba(18,194,174,0)'); g.fillStyle = f; g.fillRect(0, 0, 1200, 630);
    const mark = await loadImg('/brand/vinaybi-mark.svg');
    const tile = (x, y, s, r, m) => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, y, s, s, r); g.fill(); g.drawImage(mark, x + m, y + m, s - 2 * m, s - 2 * m); };
    tile(64, 56, 68, 16, 4);
    g.save(); g.shadowColor = 'rgba(15,12,60,.45)'; g.shadowBlur = 50; g.fillStyle = '#f6f6fd'; g.beginPath(); g.roundRect(820, 270, 440, 440, 90); g.fill(); g.restore(); g.drawImage(mark, 850, 275, 410, 410);
    g.textBaseline = 'alphabetic'; g.font = '700 34px "Space Grotesk",sans-serif'; g.fillStyle = '#fff'; g.fillText('vinay', 146, 102); const w = g.measureText('vinay').width; g.fillStyle = '#7fe3d6'; g.fillText('bi', 146 + w, 102);
    g.fillStyle = '#7fe3d6'; g.font = '600 21px "JetBrains Mono",monospace'; if ('letterSpacing' in g) g.letterSpacing = '2px'; g.fillText((category || 'Blog').toUpperCase().slice(0, 34), 64, 192); if ('letterSpacing' in g) g.letterSpacing = '0px';
    let size = 60, rows; const width = 735;
    for (; ; size -= 4) { g.font = `700 ${size}px "Space Grotesk",sans-serif`; rows = ['']; for (const word of (title || 'New article').split(/\s+/)) { const t = rows.at(-1) ? `${rows.at(-1)} ${word}` : word; if (g.measureText(t).width > width && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = t; } if (rows.length * size * 1.05 <= 300 || size <= 32) break; }
    g.fillStyle = '#fff'; rows.slice(0, 9).forEach((r, n) => g.fillText(r, 64, 192 + size * 1.1 + n * size * 1.05));
    g.font = '500 22px Inter,sans-serif'; g.fillStyle = '#d9dbf5'; g.fillText('vinaybi.in · Vinay Kumar · ERP · CRM · Power BI', 64, 574);
    return toBlob(c, 'image/webp', 0.92); // browsers without WebP give PNG
  }
  async function autoCover() { // redrawn when title or category changes, until you choose your own photo
    const cur = S.cur; if (!cur) return; const n = (cur.coverRun = (cur.coverRun || 0) + 1); const blob = await drawCover($('title').value.trim(), $('category').value.trim());
    if (S.cur !== cur || cur.coverRun !== n) return; if (cur.auto) URL.revokeObjectURL(cur.auto.url); cur.auto = { blob, url: URL.createObjectURL(blob) }; cur.cover = ''; showCover(); render();
  }
  const localUrl = (src) => S.cur?.photos.get(src)?.url || src;
  function showCover() { const c = S.cur, i = $('coverImg'); const src = c.auto?.url || localUrl(c.cover); i.style.visibility = src ? '' : 'hidden'; if (src) i.src = src; }

  // ---------- editor ----------
  const F = ['title', 'slug', 'description', 'category', 'date', 'body'];
  async function openEditor(p) {
    S.cur = { isNew: p.isNew, file: p.file ?? null, oid: p.oid ?? null, draft: p.draft === true, wasLive: !p.isNew && isLive(p), cover: p.cover || '', cover_alt: p.cover_alt || '', coverTitle: p.title, auto: null, photos: new Map(), slugTouched: !p.isNew };
    const live = S.posts.map((x) => x.category), cats = [...new Set([...live, ...Importer.cats, 'Case Study', 'Career'])]; $('cats').replaceChildren(...cats.map((c) => el('option', { value: c })));
    // an imported category keeps the spelling already used on the site
    const cat = cats.find((c) => c.toLowerCase() === (p.category || '').toLowerCase()) || p.category || 'ERP';
    let body = p.body;
    for (const im of p.images) { try { const path = await addPhoto(im.src, im.alt || p.slug); body = body.split(im.key).join(path); } catch { body = body.replace(new RegExp(`!\\[[^\\]]*\\]\\(${im.key}\\)`), ''); p.warnings.push('One photo in the file could not be opened and was left out.'); } }
    F.forEach((k) => { $(k).value = { ...p, category: cat, body }[k] || ''; }); $('tags').value = p.tags.join(', '); $('date').max = S.today;
    $('slug').disabled = !p.isNew; $('editTitle').textContent = p.isNew ? 'New article' : S.cur.wasLive ? 'Edit article' : 'Edit draft'; $('del').hidden = p.isNew; $('warn').hidden = !p.warnings.length; $('warn').textContent = p.warnings.join(' ');
    $('publish').querySelector('span').textContent = S.cur.wasLive ? 'Publish changes' : 'Publish'; $('saveDraft').textContent = S.cur.wasLive ? 'Move to drafts' : 'Save draft';
    $('listView').hidden = true; $('aiView').hidden = true; $('editView').hidden = false; tagPanel(false); tab('write'); scrollTo({ top: 0, behavior: 'instant' });
    S.dirty = p.isNew && !!p.body; help(); showCover(); render(); if (!S.cur.cover) autoCover();
  }
  function help() {
    const t = $('title').value.trim().length, d = $('description').value.trim().length, words = Importer.plain($('body').value).split(/\s+/).filter(Boolean).length;
    const set = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle('bad', !!bad); };
    set('titleHelp', `${t} characters. ${t > 65 ? 'Google may cut off the end. Up to 65 is better.' : '40 to 65 works well on Google.'}`, t > 65);
    set('descHelp', `${d} characters. Google shows this below the title. 120 to 160 works well.`, d > 160 || (d > 0 && d < 70));
    set('slugHelp', S.cur?.isNew ? 'The link cannot be changed after the first save. Keep it short and in English.' : 'The link stays the same, so old links from Google keep working.');
    set('bodyHelp', `${words} words, about ${Math.max(1, Math.round(words / 200))} min read. You can paste text straight from Word, Claude or ChatGPT.`);
  }
  const clean = (html) => DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'], ADD_ATTR: ['target'], ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|blob:|\/|#)/i });
  let renderTimer;
  function render() {
    if (!S.cur) return; const v = $('preview'), top = v.scrollTop, date = $('date').value || S.today; const words = $('body').value.split(/\s+/).length;
    const cover = S.cur.auto?.url || localUrl(S.cur.cover), prose = el('div', { className: 'prose' }); const tags = SiteTags.expandTags($('body').value, site()); prose.innerHTML = clean(marked.parse(tags.md, { gfm: true })); warnTags(tags.missing);
    prose.querySelectorAll('img').forEach((i) => { i.src = localUrl(i.getAttribute('src')); }); prose.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    const m = el('div', { className: 'post-meta' }, el('span', {}, ic('calendar'), nice(date)), el('span', {}, ic('clock'), `${Math.max(1, Math.round(words / 200))} min read`), el('span', {}, ic('tag'), $('category').value || 'General'));
    v.replaceChildren(el('div', { className: 'page-head' }, el('h1', { textContent: $('title').value || 'Your title' }), el('p', { textContent: $('description').value }), m));
    if (cover) v.append(el('div', { className: 'post-cover' }, el('img', { src: cover, alt: '' }))); v.append(prose); v.scrollTop = top;
  }
  const changed = () => { S.dirty = true; help(); clearTimeout(renderTimer); renderTimer = setTimeout(render, 180); };
  let coverTimer; const coverSoon = () => { if (S.cur?.auto) { clearTimeout(coverTimer); coverTimer = setTimeout(autoCover, 400); } };
  $('form').addEventListener('input', changed); $('form').addEventListener('submit', (e) => e.preventDefault());
  $('title').addEventListener('input', () => { if (!S.cur.slugTouched) $('slug').value = Importer.slugify($('title').value); coverSoon(); });
  $('category').addEventListener('input', coverSoon);
  $('slug').addEventListener('input', () => { S.cur.slugTouched = !!$('slug').value; }); $('slug').addEventListener('change', () => { $('slug').value = Importer.slugify($('slug').value); });
  function tab(t) { $('edit').dataset.tab = t; $('tabWrite').setAttribute('aria-selected', t === 'write'); $('tabPreview').setAttribute('aria-selected', t === 'preview'); if (t === 'preview') render(); }
  $('tabWrite').addEventListener('click', () => tab('write')); $('tabPreview').addEventListener('click', () => tab('preview'));

  // article toolbar
  function put(text, a, b) { const t = $('body'); t.focus(); const s = a ?? t.selectionStart, e = b ?? t.selectionEnd; t.setSelectionRange(s, e); if (!document.execCommand('insertText', false, text)) t.setRangeText(text, s, e, 'end'); changed(); } // execCommand keeps Ctrl+Z working
  function lines(fn) { const t = $('body'), v = t.value, s = v.lastIndexOf('\n', t.selectionStart - 1) + 1; let e = v.indexOf('\n', t.selectionEnd); if (e < 0) e = v.length; put(fn(v.slice(s, e).split('\n')).join('\n'), s, e); }
  const bare = (l) => l.replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)/, '');
  $('tools').addEventListener('mousedown', (e) => e.preventDefault());
  $('tools').addEventListener('click', async (e) => {
    const k = e.target.closest('button')?.dataset.t, t = $('body'); if (!k) return; if (k === 'tag') return tagPanel($('tagPanel').hidden); const s = t.selectionStart, en = t.selectionEnd, sel = t.value.slice(s, en);
    if (k === 'h2' || k === 'h3') { const h = k === 'h2' ? '## ' : '### '; lines((a) => a.map((l) => (l.startsWith(h) ? bare(l) : l.trim() || a.length === 1 ? h + (bare(l) || 'Heading') : l))); }
    if (k === 'ul') lines((a) => a.map((l) => (/^- /.test(l) ? bare(l) : l.trim() || a.length === 1 ? `- ${bare(l)}` : l)));
    if (k === 'ol') { let n = 0; lines((a) => a.map((l) => (l.trim() || a.length === 1 ? `${++n}. ${bare(l)}` : l))); }
    if (k === 'b') put(/^\*\*[\s\S]+\*\*$/.test(sel) ? sel.slice(2, -2) : `**${sel || 'bold text'}**`);
    if (k === 'img') $('imgFile').click();
  });
  async function insertPhotos(files) {
    for (const f of files) { const url = URL.createObjectURL(f); try { const name = f.name.replace(/\.[^.]+$/, ''); const path = await addPhoto(url, name); const t = $('body'), v = t.value, s = t.selectionStart; const alt = name.replace(/[-_[\]]+/g, ' ').trim(); put(`${s && !v.slice(0, s).endsWith('\n\n') ? '\n\n' : ''}![${alt}](${path})\n\n`); } catch (e) { toast(e.message, true); } finally { URL.revokeObjectURL(url); } }
  }
  $('imgFile').addEventListener('change', async (e) => { await insertPhotos([...e.target.files]); e.target.value = ''; });
  $('body').addEventListener('paste', async (e) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/')), html = e.clipboardData.getData('text/html');
    if (html && /<(h[1-6]|ul|ol|table|strong|b|p|a|img)\b/i.test(html) && !/data-vscode|vscode-/.test(html)) { e.preventDefault(); const { md, images } = Importer.fromClipboard(html); let out = md; const t = $('body'), s = t.selectionStart, n = t.selectionEnd; for (const im of images) { try { out = out.split(im.key).join(await addPhoto(im.src, im.alt)); } catch { out = out.replace(new RegExp(`!\\[[^\\]]*\\]\\(${im.key}\\)`), ''); } } put(out, s, n); } else if (files.length) { e.preventDefault(); insertPhotos(files); }
  });

  // ---------- link tags ----------
  // same list as the website, but with the posts as they are right now
  const site = () => ({ ...S.links, blog: Object.fromEntries(live().map((p) => [p.slug, { url: `/blog/${p.slug}/`, title: p.title, description: p.description, cover: p.cover.replace(/\.(png|jpe?g)$/i, '.webp') }])) });
  function warnTags(missing) { $('tagWarn').textContent = missing.length ? `Not found on the website: ${missing.map((m) => `[[${m}]]`).join(', ')}. A link to a draft works only after that draft is published.` : ''; }
  function leftovers() { // things that should not go live by accident
    const body = $('body').value, out = [], m = SiteTags.expandTags(body, site()).missing, add = body.match(/\[ADD\b[^\]\n]*\]?/gi);
    if (add) out.push(`${add.length} place${add.length > 1 ? 's' : ''} where the AI asked for your own details: ${add.slice(0, 3).join(' ')}`); if (m.length) out.push(`Tags that lead nowhere: ${m.map((x) => `[[${x}]]`).join(', ')}`); return out.join('. ');
  }
  let asBlock = false, range = [0, 0];
  const mark = () => { const t = $('body'); range = [t.selectionStart, t.selectionEnd]; const sel = t.value.slice(...range).trim(); if (sel && !/[[\]|\n]/.test(sel)) $('cText').value = sel; };
  function tagPanel(open) { if (open) { mark(); $('tagSearch').value = ''; drawTags(); } $('tagPanel').hidden = !open; $('tagBtn').setAttribute('aria-expanded', open); }
  function setLook(block) { asBlock = block; $('asText').setAttribute('aria-checked', !block); $('asBlock').setAttribute('aria-checked', block); $('tagHelp').textContent = block ? 'Goes on its own line. Pages become a button; blogs and services become a card.' : 'Goes at the cursor. If you select words in the article first, those words become the link.'; }
  function addTag(target, text) {
    const t = $('body'), v = t.value; let [s, e] = range; let sel = v.slice(s, e); const lead = sel.match(/^\s*/)[0].length, tail = sel.trim() ? sel.match(/\s*$/)[0].length : 0; if (sel.trim()) { s += lead; e -= tail; sel = sel.trim(); }
    const words = (text || (asBlock ? '' : sel)).replace(/[[\]|\n]+/g, ' ').replace(/\*\*/g, '').trim(), tag = `[[${target}${words ? `|${words}` : ''}]]`;
    if (asBlock) { // own line, after the paragraph the cursor is in
      let at = v.indexOf('\n', e); if (at < 0) at = v.length; const before = v.slice(0, at).replace(/\n+$/, ''), after = v.slice(at).replace(/^\n+/, ''); put(`${before ? '\n\n' : ''}${tag}${after ? '\n\n' : '\n'}`, before.length, v.length - after.length);
    } else { const gap = s && !/[\s(]/.test(v[s - 1]) ? ' ' : ''; put(gap + tag + (/[\p{L}\p{N}]/u.test(v[e] || '') ? ' ' : ''), s, e); }
    mark(); $('cText').value = ''; toast(`Added: ${tag}`);
  }
  function drawTags() {
    const q = $('tagSearch').value.trim().toLowerCase(), st = site(), box = $('tagList'); box.replaceChildren();
    const groups = [['Contact and pages', Object.entries(st.links).map(([k, x]) => [k, x.text])], ['Blog posts', Object.entries(st.blog).filter(([k]) => k !== $('slug').value).map(([k, x]) => [`blog:${k}`, x.title])], ['Services', Object.entries(st.service).map(([k, x]) => [`service:${k}`, x.title])], ['Blog categories', Object.entries(st.category).map(([k, x]) => [`category:${k}`, x.title])]];
    for (const [name, items] of groups) { const show = items.filter(([k, t]) => !q || `${k} ${t}`.toLowerCase().includes(q)); if (show.length) box.append(el('h3', { textContent: name }), el('div', { className: 'bm-chips' }, ...show.map(([k, t]) => { const b = el('button', { type: 'button', textContent: t, title: `[[${k}]]` }); b.addEventListener('click', () => addTag(k)); return b; }))); }
    if (!box.children.length) box.append(el('p', { textContent: 'Nothing found. You can add any link below.' }));
  }
  for (const n of ['keyup', 'mouseup', 'touchend', 'input']) $('body').addEventListener(n, () => { if (!$('tagPanel').hidden) mark(); });
  $('tagPanel').addEventListener('input', (e) => e.stopPropagation()); // typing here is not a change to the article
  $('tagSearch').addEventListener('input', drawTags); $('tagClose').addEventListener('click', () => tagPanel(false)); $('asText').addEventListener('click', () => setLook(false)); $('asBlock').addEventListener('click', () => setLook(true)); setLook(false);
  function addCustom() {
    let u = $('cUrl').value.trim(); const text = $('cText').value.trim(); if (!u || !text) { $(text ? 'cUrl' : 'cText').focus(); return toast(text ? 'Add the link.' : 'Add the text people will see.', true); }
    if (/^[^\s@/:]+@[^\s@]+\.\w+$/.test(u)) u = `mailto:${u}`; else if (!/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(u)) u = `https://${u}`; u = u.replace(/[\s"'<>|[\]]/g, encodeURIComponent);
    if (!SiteTags.findTag(u, site())) return toast('This link is not valid.', true); addTag(u, text); $('cUrl').value = '';
  }
  $('cAdd').addEventListener('click', addCustom); for (const i of ['cText', 'cUrl', 'tagSearch']) $(i).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (i !== 'tagSearch') addCustom(); } });

  // ---------- write with AI ----------
  // "New layout every time": goes through all layouts in a mixed order before one repeats (remembered in this browser)
  const store = (v) => { try { if (v) localStorage.setItem('vb-layouts', JSON.stringify(v)); return JSON.parse(localStorage.getItem('vb-layouts')) || []; } catch { return v || S.used || []; } };
  let auto; const nextLayout = () => { const names = BlogLayouts.map((l) => l.name), used = store().filter((n) => names.includes(n)); const free = names.filter((n) => !used.includes(n)), pool = free.length ? free : names.filter((n) => n !== used.at(-1)); auto = pool[Math.floor(Math.random() * pool.length)]; };
  const useLayout = (name) => { let used = store().filter((n) => n !== name); if (used.length >= BlogLayouts.length - 1) used = []; S.used = [...used, name]; store(S.used); };
  const layout = () => BlogLayouts.find((l) => l.name === ($('aiLayout').value || auto));
  $('aiLayout').append(el('option', { value: '', textContent: 'New layout every time' }), ...BlogLayouts.map((l) => el('option', { value: l.name, textContent: l.name })));
  const prompt = () => BlogPrompt({ layout: layout(), idea: $('aiIdea').value.trim(), language: $('aiLang').value, length: $('aiLen').value, site: site(), posts: live(), categories: [...new Set([...live().map((p) => p.category), ...Importer.cats])] });
  const showPrompt = () => { $('aiPrompt').textContent = prompt(); $('aiLayoutHelp').textContent = $('aiLayout').value ? 'This layout is used for this post.' : `This time: ${auto}. The next post gets a different one.`; };
  const showAi = (on) => { $('aiView').hidden = !on; $('listView').hidden = on; scrollTo({ top: 0, behavior: 'instant' }); };
  $('aiOpen').addEventListener('click', () => { if (orderOpen()) return; nextLayout(); showPrompt(); showAi(true); $('aiIdea').focus({ preventScroll: true }); }); $('aiBack').addEventListener('click', () => showAi(false));
  for (const i of ['aiIdea', 'aiLang', 'aiLen', 'aiLayout']) $(i).addEventListener('input', showPrompt);
  $('aiCopy').addEventListener('click', async () => {
    if (!$('aiIdea').value.trim()) { $('aiIdea').focus(); return toast('Write your blog idea first.', true); }
    try { await navigator.clipboard.writeText(prompt()); useLayout(layout().name); toast('Prompt copied. Paste it into Claude, ChatGPT or Gemini.'); } catch { $('aiPrompt').parentElement.open = true; getSelection().selectAllChildren($('aiPrompt')); toast('Copying was blocked. The prompt is selected below, copy it by hand.', true); }
  });
  $('aiUse').addEventListener('click', async () => {
    const text = $('aiAnswer').value; if (!text.trim()) { $('aiAnswer').focus(); return toast('Paste the AI answer first.', true); }
    const p = Importer.fromText(text), warnings = []; if (!p.body) return toast('No article was found in this text.', true); if (!p.title) warnings.push('No title was found. Please add one.');
    const add = p.body.match(/\[ADD\b/gi); if (add) warnings.push(`The AI needs your own details in ${add.length} place${add.length > 1 ? 's' : ''}. Look for [ADD: ...] in the article.`);
    await openEditor({ ...p, slug: p.slug || Importer.slugify(p.title), warnings, images: [], isNew: true, date: S.today }); $('aiAnswer').value = ''; $('aiIdea').value = '';
  });

  // cover buttons
  $('coverPick').addEventListener('click', () => $('coverFile').click());
  $('coverAuto').addEventListener('click', () => { S.dirty = true; autoCover(); });
  $('coverFile').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f); try { const p = await addPhoto(url, `${$('slug').value || 'cover'}-cover`); S.cur.coverRun = (S.cur.coverRun || 0) + 1; S.cur.auto = null; S.cur.cover = p; S.cur.cover_alt = ''; S.dirty = true; showCover(); render(); } catch (err) { toast(err.message, true); } finally { URL.revokeObjectURL(url); } });

  // ---------- save ----------
  async function save(draft) {
    const c = S.cur, title = $('title').value.trim(), slug = c.isNew ? Importer.slugify($('slug').value) : $('slug').value, body = $('body').value.trim();
    if (!title) { tab('write'); $('title').focus(); throw new Error('Add a title.'); }
    if (!slug) { tab('write'); $('slug').focus(); throw new Error('Write the link in English letters, for example sap-go-live-checklist.'); }
    if (!body) { tab('write'); $('body').focus(); throw new Error('The article is empty.'); }
    let cover = c.cover; const images = [];
    if (c.auto) { clearTimeout(coverTimer); const blob = await drawCover(title, $('category').value.trim()); const name = `${slug.slice(0, 80)}-cover-${rid()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`; cover = `/images/blog/${name}`; images.push({ name, data: await readB64(blob) }); }
    for (const [path, p] of c.photos) if (path === cover || body.includes(path)) images.push({ name: p.name, data: await readB64(p.blob) }); // photos you removed again are not uploaded
    if (images.reduce((n, i) => n + i.data.length, 0) > 7.5e6) throw new Error('The photos are too large together. Remove some, or add them in two steps.');
    let date = $('date').value || S.today; if (date > S.today) date = S.today;
    const post = { title, slug, description: $('description').value.trim() || Importer.fromText(`${title}\n\n${body}`).description, category: $('category').value.trim(), date, tags: $('tags').value.split(',').map((x) => x.trim()).filter(Boolean), cover, cover_alt: c.cover_alt && title === c.coverTitle ? c.cover_alt : title, draft, body };
    const r = await api('save', { file: c.file, oid: c.oid, post, images });
    c.photos.forEach((p) => URL.revokeObjectURL(p.url)); S.tab = draft ? 'draft' : 'live'; await afterChange(); scrollTo({ top: 0, behavior: 'instant' });
    if (draft && !c.wasLive) toast('Draft saved. It is not on the website.'); else watchLive(r.commit, draft ? 'Moved to drafts' : 'Article', draft ? '' : `/blog/${r.slug}/`);
  }
  async function afterChange() { S.dirty = false; S.cur = null; $('editView').hidden = true; $('loading').hidden = false; $('search').value = ''; try { await load(); } catch (e) { $('loading').hidden = true; $('listView').hidden = false; throw e; } }
  $('publish').addEventListener('click', async (e) => { const b = e.currentTarget, left = leftovers(); if (left && !(await ask({ title: 'Publish with these left in?', text: left, ok: 'Publish anyway' }))) return; busy(b, 'Publishing…', () => save(false)); });
  $('saveDraft').addEventListener('click', async (e) => { const b = e.currentTarget; if (S.cur.wasLive && !(await ask({ title: 'Take this article off the website?', text: 'It moves to Drafts. You can publish it again later.', ok: 'Move to drafts' }))) return; busy(b, 'Saving…', () => save(true)); });
  $('del').addEventListener('click', async (e) => { const b = e.currentTarget, c = S.cur; if (!(await ask({ title: c.wasLive ? 'Delete this article?' : 'Delete this draft?', text: `"${$('title').value}" will be removed${c.wasLive ? ' from the website and' : ''} from this list.${c.wasLive ? ' To only hide it, use "Move to drafts".' : ''}`, ok: 'Delete' }))) return; busy(b, 'Deleting…', async () => { const r = await api('delete', { file: c.file, oid: c.oid }); await afterChange(); if (c.wasLive) watchLive(r.commit, 'Article deleted'); else toast('Draft deleted.'); }); });
  async function leaveOk() { return !S.cur || !S.dirty || ask({ title: 'Leave without saving?', text: 'Your new changes will be lost.', ok: 'Leave' }); }
  $('back').addEventListener('click', async () => { if (S.busy || !(await leaveOk())) return; S.cur.photos.forEach((p) => URL.revokeObjectURL(p.url)); S.cur = null; S.dirty = false; $('editView').hidden = true; $('listView').hidden = false; draw(); });
  addEventListener('beforeunload', (e) => { if (S.dirty || (S.posts.length && orderNow() !== S.saved)) e.preventDefault(); });

  // ---------- "is it live yet?" ----------
  async function watchLive(commit, what, link) {
    const me = ++run, box = $('live'), start = Date.now(); let first;
    const say = (cls, ...kids) => { box.className = `bm-live ${cls}`; box.replaceChildren(...kids); box.hidden = false; };
    say('', `${what}: saved. The website is updating, this takes 1 to 2 minutes…`);
    while (me === run) {
      let b = null; try { b = await (await fetch(`/admin/build.json?t=${Date.now()}`, { cache: 'no-store' })).json(); } catch { /* try again */ }
      if (me !== run) return;
      if (b) { first ??= b.at; if (b.commit ? b.commit === commit || (b.at !== first && Date.now() - start > 150e3) : b.at !== first) { say('ok', `${what}: the website is up to date. `, link ? el('a', { href: link, target: '_blank', rel: 'noopener', textContent: 'Open article' }) : ''); if (!S.cur && !document.querySelector('.bm-row.drag')) draw(); setTimeout(() => { if (me === run) box.hidden = true; }, 30000); return; } }
      if (Date.now() - start > 6 * 60e3) return say('slow', `${what}: saved, but the website has not updated yet. Check Cloudflare → vinaybi → Deployments.`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  load().catch((e) => { $('loading').hidden = true; if (e.code !== 'login') { if (e.code === 'setup') showLogin(e.message); else { $('loading').hidden = false; $('loading').textContent = e.message; $('logout').hidden = false; } } });
})();
