// vinaybi.in — backend of the Blog Manager (/admin/api/*). Everything else is a plain static file.
//
// Secrets (Cloudflare → Workers & Pages → vinaybi → Settings → Variables and secrets). Never in the repo:
//   ADMIN_PASSWORD   password of the Blog Manager, 12 or more characters
//   GITHUB_TOKEN     fine-grained GitHub token: only this repo, only "Contents: Read and write"
//
// It can only write to content/blog/, content/blog-order.json and public/images/blog/.
import yaml from 'js-yaml';

const OWNER = 'Vinay8728', REPO = 'VinayBI', BRANCH = 'main';
const BLOG = 'content/blog', ORDER = 'content/blog-order.json', IMAGES = 'public/images/blog';
const COOKIE = '__Secure-vb_admin', HOURS = 12, MIN_PASSWORD = 12;
const MAX_REQUEST = 8 * 1024 * 1024;
const enc = new TextEncoder();

class Fail extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', ...headers },
});

// ---------- login ----------
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
async function sign(env, text) {
  // the key depends on both secrets, so changing the password logs out every device
  const key = await crypto.subtle.importKey('raw', enc.encode(`${env.ADMIN_PASSWORD}\n${env.GITHUB_TOKEN}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
const cookie = (value, age) => `${COOKIE}=${value}; Path=/admin; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;
function checkSetup(env) {
  const missing = ['ADMIN_PASSWORD', 'GITHUB_TOKEN'].filter((k) => !env[k]);
  if (missing.length) throw new Fail(503, 'setup', `This secret is missing in Cloudflare: ${missing.join(', ')}`);
  if (env.ADMIN_PASSWORD.length < MIN_PASSWORD) throw new Fail(503, 'setup', `ADMIN_PASSWORD must have at least ${MIN_PASSWORD} characters.`);
}
async function login(request, env) {
  checkSetup(env);
  if (env.LOGIN_LIMIT) {
    const { success } = await env.LOGIN_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
    if (!success) throw new Fail(429, 'limit', 'Too many tries. Wait 1 minute, then try again.');
  }
  const { password } = await readJson(request);
  if (typeof password !== 'string' || !(await same(password, env.ADMIN_PASSWORD))) throw new Fail(401, 'password', 'Wrong password.');
  const until = String(Date.now() + HOURS * 3600e3);
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(`${until}.${await sign(env, until)}`, HOURS * 3600) });
}
async function loggedIn(request, env) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([\\w-]+)`));
  return !!m && Number(m[1]) > Date.now() && same(m[2], await sign(env, m[1]));
}

// ---------- GitHub ----------
async function github(env, query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'vinaybi-blog-manager' },
    body: JSON.stringify({ query, variables }),
  });
  if (r.status === 401) throw new Fail(502, 'token', 'The GitHub token is wrong or has expired. Create a new token and update GITHUB_TOKEN in Cloudflare.');
  const out = await r.json().catch(() => null);
  if (!r.ok || !out) throw new Fail(502, 'github', `GitHub did not answer (${r.status}). Try again in a few minutes.`);
  if (out.errors?.length) {
    const e = out.errors[0];
    console.error('github', JSON.stringify(out.errors));
    if (e.type === 'STALE_DATA' || /expected.*(head|branch)|but expected/i.test(e.message)) throw new Fail(409, 'stale', 'Something else changed in the repo at the same moment. Save once more.');
    if (e.type === 'FORBIDDEN' || /not accessible by personal access token/i.test(e.message)) throw new Fail(502, 'token', 'The GitHub token cannot write to this repo. It needs Contents: Read and write.');
    throw new Fail(502, 'github', `GitHub: ${e.message}`);
  }
  return out.data;
}
const isoDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? '').slice(0, 10));
function parsePost(name, oid, text) {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  let data = {}, broken = false;
  if (m) { try { data = yaml.load(m[1]) || {}; } catch { broken = true; } }
  const file = name.replace(/\.md$/, '');
  return {
    file, oid, broken, data,
    slug: data.slug ? slugify(data.slug) : file.replace(/^\d{4}-\d{2}-\d{2}-/, ''),
    title: String(data.title ?? file), description: String(data.description ?? ''), date: isoDate(data.date), updated: isoDate(data.updated),
    category: String(data.category ?? 'General'), tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    cover: String(data.cover ?? ''), cover_alt: String(data.cover_alt ?? ''), draft: data.draft === true, body: (m ? m[2] : text).replace(/^\s*\n/, ''),
  };
}
async function readBlog(env) {
  const { repository: repo } = await github(env, `query($o:String!,$n:String!,$ref:String!,$dir:String!,$ord:String!){repository(owner:$o,name:$n){
    ref(qualifiedName:$ref){target{oid}}
    dir:object(expression:$dir){... on Tree{entries{name oid object{... on Blob{text}}}}}
    ord:object(expression:$ord){... on Blob{text}}}}`,
  { o: OWNER, n: REPO, ref: `refs/heads/${BRANCH}`, dir: `${BRANCH}:${BLOG}`, ord: `${BRANCH}:${ORDER}` });
  if (!repo?.ref) throw new Fail(502, 'token', 'The GitHub token cannot open the VinayBI repo.');
  let order = [];
  try { const o = JSON.parse(repo.ord?.text || '[]'); if (Array.isArray(o)) order = o.map(String); } catch { /* broken file: use dates */ }
  const posts = (repo.dir?.entries || []).filter((e) => e.name.endsWith('.md')).map((e) => parsePost(e.name, e.oid, e.object?.text || ''));
  // same rule as build.mjs: posts not in the order file come first (newest first), then the saved order
  const at = (p) => order.indexOf(p.slug);
  posts.sort((a, b) => at(a) - at(b) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { head: repo.ref.target.oid, posts, order };
}
async function commit(env, head, headline, additions, deletions = []) {
  const d = await github(env, 'mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){commit{oid}}}', { i: {
    branch: { repositoryNameWithOwner: `${OWNER}/${REPO}`, branchName: BRANCH }, message: { headline: headline.slice(0, 120) }, expectedHeadOid: head,
    fileChanges: { additions, deletions: deletions.map((path) => ({ path })) },
  } });
  return d.createCommitOnBranch.commit.oid;
}

// ---------- requests ----------
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India date
const b64 = (text) => { const u = enc.encode(text); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
async function readJson(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_REQUEST) throw new Fail(413, 'size', 'The photos are too large. Use fewer or smaller photos.');
  const text = await request.text();
  if (text.length > MAX_REQUEST) throw new Fail(413, 'size', 'The photos are too large. Use fewer or smaller photos.');
  try { const o = JSON.parse(text); if (o && typeof o === 'object') return o; } catch { /* below */ }
  throw new Fail(400, 'bad', 'The request is not valid.');
}
const MAGIC = { webp: /^UklGR/, png: /^iVBORw0KGgo/, jpg: /^\/9j\//, gif: /^R0lGOD/ };
function find(blog, file, oid) {
  const p = blog.posts.find((x) => x.file === file);
  if (!p) throw new Fail(404, 'gone', 'This post is no longer in the repo. Refresh the page.');
  if (oid && p.oid !== oid) throw new Fail(409, 'changed', 'This post was changed somewhere else. Copy your text, refresh the page and edit again.');
  return p;
}
async function save(request, env) {
  const { file = null, oid = null, post = {}, images = [] } = await readJson(request);
  const title = line(post.title, 200), body = String(post.body ?? '').replace(/\r\n/g, '\n').trim();
  if (!title) throw new Fail(400, 'title', 'The title is empty.');
  if (!body) throw new Fail(400, 'body', 'The article is empty.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(post.date) && !Number.isNaN(Date.parse(post.date)) ? post.date : today();
  const cover = String(post.cover ?? '');
  if (cover && !/^\/[\w./-]+$/.test(cover)) throw new Fail(400, 'cover', 'The cover photo path is not valid.');

  const blog = await readBlog(env);
  const old = file === null ? null : find(blog, file, oid);
  const slug = old ? old.slug : slugify(post.slug || title).slice(0, 80).replace(/-+$/, '');
  if (!slug) throw new Fail(400, 'slug', 'Write the link in English letters.');
  if (!old && ['page', 'category'].includes(slug)) throw new Fail(400, 'slug', 'The website already uses this link. Choose another one.');
  if (!old && blog.posts.some((p) => p.slug === slug || p.file === slug)) throw new Fail(409, 'slug', `A post with the link /blog/${slug}/ already exists. Change the link.`);

  const data = { ...(old?.data || {}), title, description: line(post.description, 400), date, category: line(post.category, 40) || 'General',
    tags: (Array.isArray(post.tags) ? post.tags : []).map((t) => line(t, 50)).filter(Boolean).slice(0, 12) };
  delete data.cover; delete data.cover_alt; delete data.draft; delete data.updated;
  if (cover) { data.cover = cover; data.cover_alt = line(post.cover_alt, 200) || title; }
  if (post.draft === true) data.draft = true;
  if (old && !old.draft && date < today() && body !== old.body.trim()) data.updated = today();
  else if (old?.updated && old.updated > date) data.updated = old.updated;

  const additions = [{ path: `${BLOG}/${old ? old.file : slug}.md`, contents: b64(`---\n${yaml.dump(data, { lineWidth: -1 })}---\n${body}\n`) }];
  if (!Array.isArray(images) || images.length > 20) throw new Fail(400, 'images', 'You can add up to 20 photos at a time.');
  for (const i of images) {
    const ext = String(i?.name).match(/^[a-z0-9][a-z0-9-]{0,100}\.(webp|png|jpg|gif)$/)?.[1];
    if (!ext || typeof i.data !== 'string' || !MAGIC[ext].test(i.data)) throw new Fail(400, 'images', 'One photo is not valid. Use JPG, PNG or WebP.');
    additions.push({ path: `${IMAGES}/${i.name}`, contents: i.data });
  }
  const commitId = await commit(env, blog.head, `Blog: ${old ? 'update' : 'new post'} ${slug}`, additions);
  return json({ ok: true, commit: commitId, slug, file: old ? old.file : slug });
}
async function saveOrder(request, env) {
  const { order } = await readJson(request);
  const blog = await readBlog(env);
  const have = new Set(blog.posts.map((p) => p.slug));
  const clean = [...new Set((Array.isArray(order) ? order : []).map(String))].filter((s) => have.has(s));
  if (!clean.length) throw new Fail(400, 'order', 'The order is empty.');
  return json({ ok: true, commit: await commit(env, blog.head, 'Blog: change order of posts', [{ path: ORDER, contents: b64(`${JSON.stringify(clean, null, 2)}\n`) }]) });
}
async function remove(request, env) {
  const { file, oid } = await readJson(request);
  const blog = await readBlog(env);
  const p = find(blog, file, oid);
  const additions = blog.order.includes(p.slug) ? [{ path: ORDER, contents: b64(`${JSON.stringify(blog.order.filter((s) => s !== p.slug), null, 2)}\n`) }] : [];
  return json({ ok: true, commit: await commit(env, blog.head, `Blog: delete ${p.slug}`, additions, [`${BLOG}/${p.file}.md`]) });
}

async function api(request, env, url) {
  const route = `${request.method} ${url.pathname.slice('/admin/api/'.length)}`;
  if (request.method !== 'GET' && (request.headers.get('Origin') !== url.origin || request.headers.get('X-Blog-Manager') !== '1')) throw new Fail(403, 'origin', 'This request did not come from the website.');
  if (route === 'POST login') return login(request, env);
  if (route === 'POST logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  checkSetup(env);
  if (!(await loggedIn(request, env))) throw new Fail(401, 'login', 'Please log in.');
  if (route === 'GET posts') { const { posts } = await readBlog(env); return json({ posts: posts.map(({ data, ...p }) => p), today: today() }); }
  if (route === 'POST save') return save(request, env);
  if (route === 'POST order') return saveOrder(request, env);
  if (route === 'POST delete') return remove(request, env);
  throw new Fail(404, 'route', 'Not found');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/admin/api/')) return env.ASSETS.fetch(request);
    try { return await api(request, env, url); } catch (e) {
      if (e instanceof Fail) return json({ error: e.message, code: e.code }, e.status);
      console.error(e?.stack || e);
      return json({ error: 'Something went wrong. Please try again.', code: 'server' }, 500);
    }
  },
};
