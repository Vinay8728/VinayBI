// Blog Manager screen. Talks only to /admin/api/* (worker/index.js); the GitHub token never reaches the browser.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const ic = (name) => { const t = document.createElement('template'); t.innerHTML = window.VI[name]; return t.content.firstChild; };
  const S = { posts: [], saved: '', today: '', cur: null, dirty: false, busy: false, resume: null };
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
    try { r = await fetch(`/admin/api/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Blog-Manager': '1' }, body: JSON.stringify(body) } : { cache: 'no-store' }); } catch { throw new Error('Internet nahi mila. Connection check karke dobara try karo.'); }
    const d = await r.json().catch(() => ({ error: `Server se jawab nahi aaya (${r.status}).` }));
    if (r.status === 401 && path !== 'login') showLogin();
    if (!r.ok) throw Object.assign(new Error(d.code === 'login' && S.cur ? 'Login ka time khatam ho gaya. Login karo, aapka article yahin hai.' : d.error), { code: d.code });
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
  const orderNow = () => S.posts.map((p) => p.slug).join('\n');
  async function load() {
    const d = await api('posts'); S.posts = d.posts; S.today = d.today; S.saved = orderNow();
    $('loading').hidden = true; $('logout').hidden = false; $('login').hidden = true; $('listView').hidden = false; $('editView').hidden = true; S.cur = null; S.dirty = false; draw();
  }
  const thumb = (cover) => { const b = el('div', { className: 'bm-thumb' }); if (cover) { const i = el('img', { alt: '', loading: 'lazy', src: cover.replace(/\.(png|jpe?g)$/i, '.webp') }); i.onerror = () => i.remove(); b.append(i); } return b; };
  const nice = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date nahi hai');
  function draw(focus) {
    const q = $('search').value.trim().toLowerCase(), list = $('list'); list.replaceChildren();
    const home = new Set(S.posts.filter(isLive).slice(0, 3).map((p) => p.slug));
    const show = S.posts.filter((p) => !q || `${p.title} ${p.category} ${p.tags.join(' ')}`.toLowerCase().includes(q));
    show.forEach((p) => {
      const n = S.posts.indexOf(p), row = el('li', { className: 'bm-row' }); row.dataset.slug = p.slug;
      const grip = el('button', { className: 'bm-grip', type: 'button', title: 'Pakad kar kheencho', disabled: !!q, ariaLabel: `${p.title}: order badlo` }, ic('grip')); grip.addEventListener('pointerdown', (e) => startDrag(e, row));
      const open = el('button', { type: 'button', textContent: p.title }); open.addEventListener('click', () => edit(p));
      const meta = el('div', { className: 'bm-meta' }, el('span', { className: `bm-pill${isLive(p) ? '' : ' draft'}`, textContent: isLive(p) ? 'Live' : p.draft ? 'Draft' : 'Aage ki date' }));
      if (home.has(p.slug)) meta.append(el('span', { className: 'bm-pill home', textContent: 'Homepage par' }));
      meta.append(el('span', { textContent: p.category }), el('span', { textContent: nice(p.date) }));
      const mv = (dir, name, label) => { const b = el('button', { className: 'bm-ic', type: 'button', title: label, ariaLabel: `${p.title}: ${label}`, disabled: !!q || !S.posts[n + dir] }, ic(name)); b.dataset.k = `${p.slug} ${name}`; b.addEventListener('click', () => { S.posts.splice(n, 1); S.posts.splice(n + dir, 0, p); draw(b.dataset.k); }); return b; };
      row.append(grip, thumb(p.cover), el('div', { className: 'bm-info' }, open, meta), el('div', { className: 'bm-move' }, mv(-1, 'up', 'Upar karo'), mv(1, 'down', 'Neeche karo')));
      list.append(row);
    });
    if (!show.length) list.append(el('li', { className: 'bm-empty', textContent: q ? 'Is naam ka koi article nahi mila.' : 'Abhi koi article nahi hai. Upar file daal kar pehla article banao.' }));
    $('orderBar').hidden = orderNow() === S.saved;
    if (focus) [...list.querySelectorAll('[data-k]')].find((b) => b.dataset.k === focus)?.focus();
  }
  function startDrag(e, row) {
    if (e.button) return; e.preventDefault(); const list = $('list'), grip = e.currentTarget; grip.setPointerCapture(e.pointerId); row.classList.add('drag'); let y = e.clientY, raf;
    const place = () => { const others = [...list.children].filter((r) => r !== row); const after = others.find((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (after ? after !== row.nextElementSibling : row !== list.lastElementChild) { list.insertBefore(row, after || null); } };
    const tick = () => { const edge = 90, v = y < edge + 64 ? -(edge + 64 - y) / 6 : y > innerHeight - edge ? (y - innerHeight + edge) / 6 : 0; if (v) { scrollBy({ top: v, behavior: 'instant' }); place(); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick);
    const move = (ev) => { y = ev.clientY; place(); };
    const end = () => { cancelAnimationFrame(raf); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); const s = [...list.children].map((r) => r.dataset.slug); S.posts.sort((a, b) => s.indexOf(a.slug) - s.indexOf(b.slug)); draw(); };
    // on document: moving the row in the page can drop the pointer capture
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  }
  $('search').addEventListener('input', () => draw());
  $('orderUndo').addEventListener('click', () => { const s = S.saved.split('\n'); S.posts.sort((a, b) => s.indexOf(a.slug) - s.indexOf(b.slug)); draw(); });
  $('orderSave').addEventListener('click', (e) => busy(e.currentTarget, 'Save ho raha hai…', async () => { const r = await api('order', { order: S.posts.map((p) => p.slug) }); S.saved = orderNow(); draw(); watchLive(r.commit, 'Naya order'); }));

  // ---------- upload ----------
  async function take(file) {
    if (!file) return;
    if (orderNow() !== S.saved) return toast('Pehle naya order save karo ya wapas karo.', true);
    try { const p = await Importer.fromFile(file); await openEditor({ ...p, isNew: true, date: S.today }); } catch (e) { toast(e.message, true); }
  }
  $('file').addEventListener('change', (e) => { take(e.target.files[0]); e.target.value = ''; });
  for (const t of ['dragenter', 'dragover']) $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.add('over'); });
  for (const t of ['dragleave', 'drop']) $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.remove('over'); });
  $('drop').addEventListener('drop', (e) => take(e.dataTransfer.files[0]));
  for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => e.preventDefault()); // a file dropped beside the box must not leave the page
  const blankPost = () => ({ title: '', slug: '', description: '', category: 'ERP', tags: [], body: '', date: S.today, warnings: [], images: [], isNew: true });
  $('blank').addEventListener('click', () => { if (orderNow() !== S.saved) return toast('Pehle naya order save karo ya wapas karo.', true); openEditor(blankPost()); });
  const edit = (p) => { if (orderNow() !== S.saved) return toast('Pehle naya order save karo ya wapas karo.', true); if (p.broken) return toast('Is post ki file ka upar wala hissa kharab hai. GitHub par theek karo.', true); openEditor({ ...p, warnings: [], images: [], isNew: false }); };

  // ---------- photos ----------
  const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Yeh photo nahi khuli. JPG, PNG ya WebP daalo.')); i.src = src; });
  const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Photo nahi bani.'))), type, q));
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
    for (; ; size -= 4) { g.font = `700 ${size}px "Space Grotesk",sans-serif`; rows = ['']; for (const word of (title || 'Naya article').split(/\s+/)) { const t = rows.at(-1) ? `${rows.at(-1)} ${word}` : word; if (g.measureText(t).width > width && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = t; } if (rows.length * size * 1.05 <= 300 || size <= 32) break; }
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
    for (const im of p.images) { try { const path = await addPhoto(im.src, im.alt || p.slug); body = body.split(im.key).join(path); } catch { body = body.replace(new RegExp(`!\\[[^\\]]*\\]\\(${im.key}\\)`), ''); p.warnings.push('File ki ek photo nahi khuli, woh hata di gayi.'); } }
    F.forEach((k) => { $(k).value = { ...p, category: cat, body }[k] || ''; }); $('tags').value = p.tags.join(', '); $('date').max = S.today;
    $('slug').disabled = !p.isNew; $('editTitle').textContent = p.isNew ? 'Naya article' : 'Article badlo'; $('del').hidden = p.isNew; $('warn').hidden = !p.warnings.length; $('warn').textContent = p.warnings.join(' ');
    $('publish').querySelector('span').textContent = S.cur.wasLive ? 'Badlav publish karo' : 'Publish karo'; $('saveDraft').textContent = S.cur.wasLive ? 'Website se hatao (draft)' : 'Draft rakho';
    $('listView').hidden = true; $('editView').hidden = false; tab('write'); scrollTo({ top: 0, behavior: 'instant' });
    S.dirty = p.isNew && !!p.body; help(); showCover(); render(); if (!S.cur.cover) autoCover();
  }
  function help() {
    const t = $('title').value.trim().length, d = $('description').value.trim().length, words = Importer.plain($('body').value).split(/\s+/).filter(Boolean).length;
    const set = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle('bad', !!bad); };
    set('titleHelp', `${t} akshar. ${t > 65 ? 'Google mein aakhri hissa kat sakta hai, 65 tak behtar hai.' : 'Google ke liye 40 se 65 theek hai.'}`, t > 65);
    set('descHelp', `${d} akshar. Google mein title ke neeche yahi dikhta hai, 120 se 160 theek hai.`, d > 160 || (d > 0 && d < 70));
    set('slugHelp', S.cur?.isNew ? 'Publish ke baad link nahi badalta. Chhota aur English mein rakho.' : 'Publish ho chuke article ka link nahi badalta, taaki Google ke purane link chalte rahein.');
    set('bodyHelp', `${words} words, lagbhag ${Math.max(1, Math.round(words / 200))} min read. Word ya ChatGPT se copy kiya text seedha paste kar sakte ho.`);
  }
  const clean = (html) => DOMPurify.sanitize(html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe'], ADD_ATTR: ['target'], ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|tel:|blob:|\/|#)/i });
  let renderTimer;
  function render() {
    if (!S.cur) return; const v = $('preview'), top = v.scrollTop, date = $('date').value || S.today; const words = $('body').value.split(/\s+/).length;
    const cover = S.cur.auto?.url || localUrl(S.cur.cover), prose = el('div', { className: 'prose' }); prose.innerHTML = clean(marked.parse($('body').value, { gfm: true }));
    prose.querySelectorAll('img').forEach((i) => { i.src = localUrl(i.getAttribute('src')); }); prose.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener'; });
    const m = el('div', { className: 'post-meta' }, el('span', {}, ic('calendar'), nice(date)), el('span', {}, ic('clock'), `${Math.max(1, Math.round(words / 200))} min read`), el('span', {}, ic('tag'), $('category').value || 'General'));
    v.replaceChildren(el('div', { className: 'page-head' }, el('h1', { textContent: $('title').value || 'Title yahan aayega' }), el('p', { textContent: $('description').value }), m));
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
    const k = e.target.closest('button')?.dataset.t, t = $('body'); if (!k) return; const s = t.selectionStart, en = t.selectionEnd, sel = t.value.slice(s, en);
    if (k === 'h2' || k === 'h3') { const h = k === 'h2' ? '## ' : '### '; lines((a) => a.map((l) => (l.startsWith(h) ? bare(l) : l.trim() || a.length === 1 ? h + (bare(l) || 'Heading') : l))); }
    if (k === 'ul') lines((a) => a.map((l) => (/^- /.test(l) ? bare(l) : l.trim() || a.length === 1 ? `- ${bare(l)}` : l)));
    if (k === 'ol') { let n = 0; lines((a) => a.map((l) => (l.trim() || a.length === 1 ? `${++n}. ${bare(l)}` : l))); }
    if (k === 'b') put(/^\*\*[\s\S]+\*\*$/.test(sel) ? sel.slice(2, -2) : `**${sel || 'bold text'}**`);
    if (k === 'a') { const u = await ask({ title: 'Kaunsa link lagana hai?', ok: 'Lagao', input: 'https://' }); if (u && u !== 'https://') { const url = /^(https?:|mailto:|tel:|\/|#)/i.test(u) ? u : `https://${u}`; put(`[${sel || 'yahan dekho'}](${url.replace(/[()\s]/g, encodeURIComponent)})`, s, en); } }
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

  // cover buttons
  $('coverPick').addEventListener('click', () => $('coverFile').click());
  $('coverAuto').addEventListener('click', () => { S.dirty = true; autoCover(); });
  $('coverFile').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f); try { const p = await addPhoto(url, `${$('slug').value || 'cover'}-cover`); S.cur.coverRun = (S.cur.coverRun || 0) + 1; S.cur.auto = null; S.cur.cover = p; S.cur.cover_alt = ''; S.dirty = true; showCover(); render(); } catch (err) { toast(err.message, true); } finally { URL.revokeObjectURL(url); } });

  // ---------- save ----------
  async function save(draft) {
    const c = S.cur, title = $('title').value.trim(), slug = c.isNew ? Importer.slugify($('slug').value) : $('slug').value, body = $('body').value.trim();
    if (!title) { tab('write'); $('title').focus(); throw new Error('Title likho.'); }
    if (!slug) { tab('write'); $('slug').focus(); throw new Error('Link English akshar mein likho, jaise sap-go-live-checklist.'); }
    if (!body) { tab('write'); $('body').focus(); throw new Error('Article khaali hai.'); }
    let cover = c.cover; const images = [];
    if (c.auto) { clearTimeout(coverTimer); const blob = await drawCover(title, $('category').value.trim()); const name = `${slug.slice(0, 80)}-cover-${rid()}.${blob.type === 'image/webp' ? 'webp' : 'png'}`; cover = `/images/blog/${name}`; images.push({ name, data: await readB64(blob) }); }
    for (const [path, p] of c.photos) if (path === cover || body.includes(path)) images.push({ name: p.name, data: await readB64(p.blob) }); // photos you removed again are not uploaded
    if (images.reduce((n, i) => n + i.data.length, 0) > 7.5e6) throw new Error('Photos kul milakar bahut badi hain. Kuch photos hata do ya do baar mein daalo.');
    let date = $('date').value || S.today; if (date > S.today) date = S.today;
    const post = { title, slug, description: $('description').value.trim() || Importer.fromText(`${title}\n\n${body}`).description, category: $('category').value.trim(), date, tags: $('tags').value.split(',').map((x) => x.trim()).filter(Boolean), cover, cover_alt: c.cover_alt && title === c.coverTitle ? c.cover_alt : title, draft, body };
    const r = await api('save', { file: c.file, oid: c.oid, post, images });
    c.photos.forEach((p) => URL.revokeObjectURL(p.url)); await afterChange(); scrollTo({ top: 0, behavior: 'instant' });
    if (draft && !c.wasLive) toast('Draft save ho gaya. Website par nahi dikhega.'); else watchLive(r.commit, draft ? 'Article hatana' : 'Article', draft ? '' : `/blog/${r.slug}/`);
  }
  async function afterChange() { S.dirty = false; S.cur = null; $('editView').hidden = true; $('loading').hidden = false; $('search').value = ''; try { await load(); } catch (e) { $('loading').hidden = true; $('listView').hidden = false; throw e; } }
  $('publish').addEventListener('click', (e) => busy(e.currentTarget, 'Publish ho raha hai…', () => save(false)));
  $('saveDraft').addEventListener('click', async (e) => { const b = e.currentTarget; if (S.cur.wasLive && !(await ask({ title: 'Article website se hatana hai?', text: 'Yeh draft ban jayega. Baad mein phir publish kar sakte ho.', ok: 'Haan, hatao' }))) return; busy(b, 'Save ho raha hai…', () => save(true)); });
  $('del').addEventListener('click', async (e) => { const b = e.currentTarget, c = S.cur; if (!(await ask({ title: 'Article delete karna hai?', text: `"${$('title').value}" website aur is list dono se hat jayega. Sirf chhupana hai to draft rakho.`, ok: 'Haan, delete karo' }))) return; busy(b, 'Delete ho raha hai…', async () => { const r = await api('delete', { file: c.file, oid: c.oid }); await afterChange(); if (c.wasLive) watchLive(r.commit, 'Delete'); else toast('Draft delete ho gaya.'); }); });
  async function leaveOk() { return !S.cur || !S.dirty || ask({ title: 'Bina save kiye wapas jana hai?', text: 'Aapke naye badlav chale jayenge.', ok: 'Haan, wapas jao' }); }
  $('back').addEventListener('click', async () => { if (S.busy || !(await leaveOk())) return; S.cur.photos.forEach((p) => URL.revokeObjectURL(p.url)); S.cur = null; S.dirty = false; $('editView').hidden = true; $('listView').hidden = false; draw(); });
  addEventListener('beforeunload', (e) => { if (S.dirty || (S.posts.length && orderNow() !== S.saved)) e.preventDefault(); });

  // ---------- "is it live yet?" ----------
  async function watchLive(commit, what, link) {
    const me = ++run, box = $('live'), start = Date.now(); let first;
    const say = (cls, ...kids) => { box.className = `bm-live ${cls}`; box.replaceChildren(...kids); box.hidden = false; };
    say('', `${what}: save ho gaya. Website update ho rahi hai, 1 se 2 minute lagte hain…`);
    while (me === run) {
      let b = null; try { b = await (await fetch(`/admin/build.json?t=${Date.now()}`, { cache: 'no-store' })).json(); } catch { /* try again */ }
      if (me !== run) return;
      if (b) { first ??= b.at; if (b.commit ? b.commit === commit || (b.at !== first && Date.now() - start > 150e3) : b.at !== first) { say('ok', `${what}: website par live ho gaya. `, link ? el('a', { href: link, target: '_blank', rel: 'noopener', textContent: 'Article kholo' }) : ''); if (!S.cur && !document.querySelector('.bm-row.drag')) draw(); setTimeout(() => { if (me === run) box.hidden = true; }, 30000); return; } }
      if (Date.now() - start > 6 * 60e3) return say('slow', `${what}: save ho gaya, par website abhi tak update nahi hui. Cloudflare → vinaybi → Deployments mein dekho.`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  load().catch((e) => { $('loading').hidden = true; if (e.code !== 'login') { if (e.code === 'setup') showLogin(e.message); else { $('loading').hidden = false; $('loading').textContent = e.message; $('logout').hidden = false; } } });
})();
