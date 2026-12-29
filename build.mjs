// =====================================================================
// vinaybi.in — builds the whole website into dist/
//
//   src/index.html          the original homepage (kept as it was, with a
//                           few markers where new parts are filled in)
//   content/blog/*.md       one file per blog post
//   content/blog-order.json order of the posts (saved by the Blog Manager)
//   content/services/*.md  one file per service page
//   public/                 images, PDFs, logo, editor (/admin) — copied as is
//
// Run:  npm run build      (Cloudflare runs this on every push)
// =====================================================================
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import sharp from 'sharp';
import { icon, iconNames } from './icons.mjs';
import { expandTags } from './tags.mjs';
import { createHash } from 'node:crypto';

const SITE = 'https://vinaybi.in';
const ME = {
  name: 'Vinay Kumar', brand: 'vinaybi', email: 'Vinay.xlup@gmail.com', phone: '+91-7357349484',
  phoneShow: '+91 735-734-9484', wa: '917357349484', linkedin: 'https://www.linkedin.com/in/vinay001',
  photo: '/assets/avatar.webp', city: 'Ambala', region: 'Haryana', country: 'IN',
};
const POSTS_PER_PAGE = 12;
const OUT = 'dist';
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // date in India

// ---------- small helpers ----------
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = (s = '') => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const write = (file, data) => { const f = path.join(OUT, file); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const fmtDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const isoDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d || '').slice(0, 10));
const jsonld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const readingTime = (text) => Math.max(1, Math.round(text.split(/\s+/).length / 200));

// ---------- 1. fresh dist/, copy public/ ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync('public', OUT, { recursive: true });
fs.rmSync(`${OUT}/admin/config.yml`, { force: true }); // settings of the old editor, no longer used

// ---------- 2. images: make light WebP copies (max 1600px wide) ----------
const IMG_DIR = 'public/images/blog';
const imgInfo = new Map(); // '/images/blog/x.png' -> { webp, w, h }
async function optimiseImages() {
  if (!fs.existsSync(IMG_DIR)) return;
  for (const f of fs.readdirSync(IMG_DIR)) {
    if (!/\.(png|jpe?g|webp)$/i.test(f)) continue;
    const src = path.join(IMG_DIR, f);
    const base = f.replace(/\.[^.]+$/, '');
    const outRel = `/images/blog/${base}.webp`;
    try {
      const img = sharp(src).rotate().resize({ width: 1600, withoutEnlargement: true });
      const { width, height } = await img.webp({ quality: 80 }).toFile(path.join(OUT, outRel));
      imgInfo.set(`/images/blog/${f}`, { webp: outRel, w: width, h: height });
      imgInfo.set(outRel, { webp: outRel, w: width, h: height });
    } catch (e) { console.warn('image skipped:', f, e.message); }
  }
}
const picture = (src, alt, { eager = false, cls = '' } = {}) => {
  const i = imgInfo.get(src);
  const s = i ? i.webp : src;
  const wh = i ? ` width="${i.w}" height="${i.h}"` : '';
  return `<img src="${esc(s)}" alt="${esc(alt || '')}"${wh}${cls ? ` class="${cls}"` : ''} ${eager ? 'fetchpriority="high" decoding="async"' : 'loading="lazy" decoding="async"'}>`;
};

// ---------- 2b. heavy homepage images → light WebP copies (originals are kept) ----------
const HEAVY = [['assets/hero.png', 900], ['assets/logo-sql.png', 240]];
const heavyMap = {};
for (const [rel, w] of HEAVY) {
  if (!fs.existsSync(`public/${rel}`)) continue;
  const out = rel.replace(/\.png$/, '.webp');
  const info = await sharp(`public/${rel}`).resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(OUT, out));
  heavyMap[rel] = { out, w: info.width, h: info.height };
}
await sharp('public/assets/hero.png').resize(112, 112, { position: 'top' }).webp({ quality: 80 }).toFile(path.join(OUT, 'assets/avatar.webp'));

// ---------- 3. the homepage's own CSS, shared with every other page ----------
let home = fs.readFileSync('src/index.html', 'utf8');
const siteCss = home.match(/<style>([\s\S]*?)<\/style>/)[1];
write('assets/css/site.css', siteCss);
// ?v=… changes when the file changes, so browsers never keep an old design
const ver = (rel) => `/${rel}?v=${createHash('sha256').update(fs.readFileSync(`${OUT}/${rel}`)).digest('hex').slice(0, 8)}`;
home = home.replace(/\/(assets\/(?:css|js)\/[\w.-]+\.(?:css|js))(?=")/g, (_, f) => ver(f));
const CSS_SITE = ver('assets/css/site.css'), CSS_EXTRA = ver('assets/css/extra.css');

// ---------- 4. read posts + service pages ----------
const CATS = new Map(); // slug -> name
// Order: posts in content/blog-order.json keep that order. A post that is not in it yet (a new one) comes first, newest on top.
let order = [];
try { order = JSON.parse(fs.readFileSync('content/blog-order.json', 'utf8')); } catch { /* no saved order: newest first */ }
if (!Array.isArray(order)) order = [];
const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const byOrder = (a, b) => order.indexOf(a.slug) - order.indexOf(b.slug) || byDate(a, b);
function loadPosts() {
  const dir = 'content/blog';
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    const slug = data.slug ? slugify(data.slug) : f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    const date = isoDate(data.date) || today;
    const category = data.category || 'General';
    return {
      slug, date, updated: isoDate(data.updated) || date, title: data.title || slug, description: data.description || '',
      category, catSlug: slugify(category), tags: data.tags || [], cover: data.cover || '', coverAlt: data.cover_alt || data.title || '',
      draft: data.draft === true, body: content, minutes: readingTime(content), url: `/blog/${slug}/`,
    };
  }).filter((p) => !p.draft && p.date <= today).sort(byOrder);
}
function loadServices() {
  const dir = 'content/services';
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => {
    const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { ...data, slug: f.replace(/\.md$/, ''), body: content, url: `/services/${f.replace(/\.md$/, '')}/` };
  }).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

// ---------- 5. markdown → HTML (heading ids, table of contents, light images) ----------
function renderMd(md) {
  const toc = [];
  const used = new Set();
  const renderer = new marked.Renderer();
  renderer.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    let id = slugify(text.replace(/<[^>]+>/g, '')) || 'section';
    while (used.has(id)) id += '-2';
    used.add(id);
    if (depth === 2 || depth === 3) toc.push({ id, depth, text: text.replace(/<[^>]+>/g, '') });
    return `<h${depth} id="${id}">${text}</h${depth}>`;
  };
  renderer.image = ({ href, title, text }) => {
    const img = picture(href, text);
    return title ? `<figure>${img}<figcaption>${esc(title)}</figcaption></figure>` : img;
  };
  renderer.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const ext = /^https?:\/\//.test(href) && !href.startsWith(SITE);
    return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${ext ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
  };
  // raw HTML in a post: no scripts, frames, forms or event handlers
  renderer.html = ({ text }) => text.replace(/<\/?(?:script|style|iframe|object|embed|form|link|meta|base)\b[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const html = marked.parse(md, { renderer, gfm: true });
  return { html, toc };
}

// ---------- 6. shared page parts ----------
const NAV = [['/#services', 'Services'], ['/#projects', 'Projects'], ['/#skills', 'Skills'], ['/#certifications', 'Certifications'], ['/#testimonials', 'Testimonials'], ['/blog/', 'Blog']];
const waIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3.7.3 1.2.5 1.7.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z"/></svg>';
const floatCta = `<a class="float-cta" href="https://wa.me/${ME.wa}?text=${encodeURIComponent('Hi Vinay, I need help with SAP/ERP/custom software.')}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp about your SAP / ERP project">${waIcon}<span>Need SAP / ERP? Chat now</span></a>`;
const fontLink = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">';
const gtag = home.match(/<!-- Google tag \(gtag\.js\) -->[\s\S]*?<\/script>\s*<script>[\s\S]*?<\/script>/)?.[0] ?? '';
const verify = home.match(/<meta name="google-site-verification"[^>]*>/)?.[0] ?? '';

function head({ title, description, url, image = '/assets/og-card.png', type = 'website', extra = '', noindex = false }) {
  const full = `${SITE}${url}`;
  const img = image.startsWith('http') ? image : `${SITE}${image}`;
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
${gtag}
<meta charset="UTF-8">
${verify}
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#4f46e5">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="${ME.name}">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1'}">
<link rel="canonical" href="${full}">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/svg+xml" href="/brand/vinaybi-icon.svg"><link rel="apple-touch-icon" href="/brand/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="application/rss+xml" title="vinaybi blog" href="/rss.xml">
<meta property="og:type" content="${type}"><meta property="og:url" content="${full}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${img}"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:locale" content="en_IN"><meta property="og:site_name" content="vinaybi">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${img}">
${extra}
${fontLink}
<link rel="stylesheet" href="${CSS_SITE}"><link rel="stylesheet" href="${CSS_EXTRA}">
</head>`;
}
const header = (active = '') => `<div class="scroll-progress" id="scrollProgress"></div>
<header id="header"><div class="wrap"><nav>
<a href="/" class="brand" aria-label="vinaybi — Vinay Kumar, home"><img src="/brand/vinaybi-mark.svg" alt="" width="30" height="30" class="brand-mark"><span class="brand-word">vinay<b>bi</b></span></a>
<div class="nav-links" id="navLinks">${NAV.map(([h, t]) => `<a href="${h}"${active === t ? ' class="active" aria-current="page"' : ''}>${t}</a>`).join('')}<a href="/#contact" class="nav-cta">Get in touch</a></div>
<button class="nav-toggle" id="navToggle" aria-label="Toggle menu"><span></span><span></span><span></span></button>
</nav></div></header>`;
const footer = (services) => `<footer><div class="wrap">
<div class="foot-grid">
<div class="foot-brand"><img src="/brand/vinaybi-mark.svg" alt="" width="28" height="28"><span class="brand-word">vinay<b>bi</b></span><p>SAP &amp; ERP implementation, custom ERP, CRM, integration and Power BI dashboards by Vinay Kumar, Ambala, India.</p></div>
<nav class="foot-links" aria-label="Footer">${services.map((s) => `<a href="${s.url}">${esc(s.short || s.title)}</a>`).join('')}<a href="/blog/">Blog</a><a href="/#contact">Contact</a></nav>
</div>
<div class="f">© 2026 Vinay Kumar — crafted with precision and data-driven passion.</div>
</div></footer>
${floatCta}
<script>
(function(){
var p=document.getElementById('scrollProgress'),h=document.getElementById('header');
addEventListener('scroll',function(){var t=document.documentElement,m=t.scrollHeight-t.clientHeight;p.style.width=(m>0?t.scrollTop/m*100:0)+'%';h.classList.toggle('scrolled',scrollY>20)},{passive:true});
document.getElementById('navToggle').addEventListener('click',function(){document.getElementById('navLinks').classList.toggle('open')});
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});
document.querySelectorAll('.reveal').forEach(function(el){io.observe(el)});
var c=document.getElementById('copyLink');if(c)c.addEventListener('click',function(){navigator.clipboard&&navigator.clipboard.writeText(location.href).then(function(){c.textContent='Link copied'})});
document.body.classList.add('loaded');
})();
</script>
</body></html>`;
const crumbs = (items) => `<nav class="crumbs" aria-label="Breadcrumb">${items.map(([u, t], i) => (i < items.length - 1 ? `<a href="${u}">${esc(t)}</a><span>›</span>` : `<span aria-current="page" style="margin:0;color:inherit">${esc(t)}</span>`)).join('')}</nav>`;
const crumbLd = (items) => jsonld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([u, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, item: SITE + u })) });
const card = (p) => `<a class="pcard" href="${p.url}">
<div class="pcard-img">${p.cover ? picture(p.cover, p.coverAlt) : ''}</div>
<div class="pcard-body"><span class="pcard-cat">${esc(p.category)}</span><h2 class="pcard-title">${esc(p.title)}</h2><p>${esc(p.description)}</p><span class="pcard-meta">${fmtDate(p.date)} · ${p.minutes} min read</span></div></a>`;
const ctaBox = `<div class="box cta"><p class="box-title">${icon('rocket')}Need SAP, ERP or custom software?</p><p>Contact me anytime. Free first call, remote across India.</p>
<a class="btn btn-primary" href="https://wa.me/${ME.wa}?text=${encodeURIComponent('Hi Vinay, I read your blog and need help with an ERP/CRM project.')}" target="_blank" rel="noopener">WhatsApp me</a>
<a class="btn" href="/#contact">Send project details</a></div>`;

const SVC_ICON = { 'sap-implementation': 'factory', 'erp-implementation': 'layers', 'custom-erp-development': 'modules', 'sap-tally-busy-integration': 'link', 'crm-development': 'users', 'power-bi-dashboards': 'chart', 'google-sheets-automation': 'sheet' };

// ---------- 7. build ----------
await optimiseImages();
const posts = loadPosts();
for (const p of posts) CATS.set(p.catSlug, p.category);
const services = loadServices();

// --- everything a link tag can point to (see tags.mjs) ---
const bySlug = (list, f) => Object.fromEntries(list.map(f));
const siteLinks = {
  links: {
    contact: { url: '/#contact', text: 'Contact me' },
    whatsapp: { url: `https://wa.me/${ME.wa}?text=${encodeURIComponent('Hi Vinay, I read your blog and need help with an ERP/CRM project.')}`, text: 'WhatsApp me' },
    call: { url: `tel:+${ME.wa}`, text: 'Call me' },
    email: { url: `mailto:${ME.email}`, text: 'Email me' },
    linkedin: { url: ME.linkedin, text: 'My LinkedIn profile' },
    home: { url: '/', text: 'vinaybi.in' },
    services: { url: '/#services', text: 'All services' },
    projects: { url: '/#projects', text: 'My projects' },
    skills: { url: '/#skills', text: 'My skills' },
    certifications: { url: '/#certifications', text: 'My certifications' },
    testimonials: { url: '/#testimonials', text: 'What clients say' },
    blog: { url: '/blog/', text: 'All blog posts' },
  },
  service: bySlug(services, (x) => [x.slug, { url: x.url, title: x.short || x.title, description: (x.description || '').replace(/\s*Contact me anytime\.?$/, '') }]),
  category: bySlug([...CATS], ([c, n]) => [c, { url: `/blog/category/${c}/`, title: `${n} articles` }]),
  blog: bySlug(posts, (p) => [p.slug, { url: p.url, title: p.title, description: p.description, cover: p.cover ? (imgInfo.get(p.cover)?.webp || p.cover) : '' }]),
};
const postMd = (p) => { const { md, missing } = expandTags(p.body, siteLinks); if (missing.length) console.warn(`${p.slug}: tag not found: ${missing.join(', ')}`); return md; };
const personRef = { '@type': 'Person', '@id': `${SITE}/#person`, name: ME.name, url: `${SITE}/` };

// --- skills panel on the homepage (content/skills.json) ---
function skillsHtml() {
  const groups = JSON.parse(fs.readFileSync('content/skills.json', 'utf8'));
  return `<div class="sk reveal">${groups.map((g) => `
        <div class="sk-row">
          <div class="sk-head"><span class="sk-ic">${icon(g.icon)}</span><div><h3>${esc(g.title)}</h3><p>${esc(g.note || '')}</p></div></div>
          <ul>${g.skills.map((k, i) => { const [n, l] = Array.isArray(k) ? k : [k]; return `<li${i < (g.top || 0) ? ' class="top"' : ''}>${esc(n)}${l ? ` <small>${esc(l)}</small>` : ''}</li>`; }).join('')}</ul>
        </div>`).join('')}
      </div>`;
}

// --- homepage ---
const FAQ = JSON.parse(fs.readFileSync('content/faq.json', 'utf8'));
const business = {
  '@context': 'https://schema.org', '@type': 'ProfessionalService', '@id': `${SITE}/#business`, name: 'vinaybi — Vinay Kumar', url: `${SITE}/`,
  image: `${SITE}/assets/og-card.png`, logo: `${SITE}/brand/icon-512.png`, email: ME.email, telephone: ME.phone, priceRange: '₹₹',
  description: 'SAP PP/SD, Odoo and Infor LN implementation, UAT, custom ERP and CRM development, SAP, Tally and Busy integration, Power BI dashboards and Google Sheets automation for businesses in India and abroad.',
  address: { '@type': 'PostalAddress', addressLocality: ME.city, addressRegion: ME.region, addressCountry: ME.country },
  areaServed: [{ '@type': 'Country', name: 'India' }, { '@type': 'Place', name: 'Worldwide (remote)' }],
  founder: personRef, sameAs: [ME.linkedin],
  hasOfferCatalog: { '@type': 'OfferCatalog', name: 'Services', itemListElement: services.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.title, url: SITE + s.url, description: s.description } })) },
};
const website = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'vinaybi', alternateName: 'Vinay Kumar', inLanguage: 'en-IN', publisher: personRef };
const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) };
home = home
  .replace('"@type": "Person",', `"@type": "Person",\n  "@id": "${SITE}/#person",`)
  .replace('<!--EXTRA_SCHEMA-->', [business, website, faqLd].map(jsonld).join('\n'))
  .replace('<!--FAQ_ITEMS-->', FAQ.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n'))
  .replace('<!--LATEST_POSTS-->', posts.length ? `  <!-- ══════ LATEST BLOG POSTS ══════ -->
  <section id="latest"><div class="wrap">
    <div class="sec-head reveal"><span class="sec-tag"><span class="sec-ic">${icon('pen')}</span>// from the blog</span><div><h2 class="sec-title">Latest articles</h2><div class="sec-sub">Practical guides on ERP, CRM, Power BI and automation.</div></div></div>
    <div class="posts reveal">${posts.slice(0, 3).map(card).join('')}</div>
    <a class="more-link" href="/blog/">See all articles →</a>
  </div></section>` : '')
  .replace('<!--FLOAT_CTA-->', floatCta)
  .replace('<!--SKILLS-->', skillsHtml())
  .replace(/<!--i:([a-z]+)-->/g, (_, n) => icon(n));
for (const [rel, v] of Object.entries(heavyMap)) home = home.split(`src="${rel}"`).join(`src="/${v.out}" width="${v.w}" height="${v.h}"`);
write('index.html', home);

// --- blog list (with pages) + category pages ---
function listPage({ list, url, title, h1, intro, active, crumbItems, pageNo, pages, basePath }) {
  const prev = pageNo > 1 ? (pageNo === 2 ? basePath : `${basePath}page/${pageNo - 1}/`) : '';
  const next = pageNo < pages ? `${basePath}page/${pageNo + 1}/` : '';
  const extra = crumbLd(crumbItems) + jsonld({ '@context': 'https://schema.org', '@type': 'Blog', name: title, url: SITE + url, publisher: personRef,
    blogPost: list.map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: SITE + p.url, datePublished: p.date })) })
    + (prev ? `<link rel="prev" href="${SITE}${prev}">` : '') + (next ? `<link rel="next" href="${SITE}${next}">` : '');
  return head({ title, description: intro, url, extra }) + `<body>${header(active)}
<main class="page"><div class="wrap">
${crumbs(crumbItems)}
<div class="page-head fade-up"><h1>${esc(h1)}</h1><p>${esc(intro)}</p></div>
<div class="chips"><a href="/blog/"${!basePath.includes('/category/') ? ' class="on"' : ''}>All</a>${[...CATS].map(([s, n]) => `<a href="/blog/category/${s}/"${basePath === `/blog/category/${s}/` ? ' class="on"' : ''}>${esc(n)}</a>`).join('')}</div>
${list.length ? `<div class="posts">${list.map(card).join('')}</div>` : '<p>No articles yet.</p>'}
${pages > 1 ? `<nav class="chips" aria-label="Pages">${prev ? `<a href="${prev}">← Previous</a>` : ''}<a class="on">Page ${pageNo} of ${pages}</a>${next ? `<a href="${next}">Next →</a>` : ''}</nav>` : ''}
<div class="post-cta">${ctaBox}</div>
</div></main>
${footer(services)}`;
}
function paged(all, basePath, meta) {
  const pages = Math.max(1, Math.ceil(all.length / POSTS_PER_PAGE));
  for (let n = 1; n <= pages; n++) {
    const url = n === 1 ? basePath : `${basePath}page/${n}/`;
    const t = n === 1 ? meta.title : `${meta.title} — page ${n}`;
    write(`${url}index.html`, listPage({ ...meta, title: t, list: all.slice((n - 1) * POSTS_PER_PAGE, n * POSTS_PER_PAGE), url, pageNo: n, pages, basePath }));
  }
}
paged(posts, '/blog/', { title: 'Blog — ERP, CRM, Power BI & Automation Guides | vinaybi', h1: 'Blog', active: 'Blog',
  intro: 'Practical guides on custom ERP, CRM, Power BI dashboards, Google Sheets automation and data analysis for growing businesses.',
  crumbItems: [['/', 'Home'], ['/blog/', 'Blog']] });
for (const [cs, cn] of CATS) {
  const list = posts.filter((p) => p.catSlug === cs);
  paged(list, `/blog/category/${cs}/`, { title: `${cn} articles | vinaybi blog`, h1: `${cn}`, active: 'Blog',
    intro: `All articles about ${cn} by Vinay Kumar: guides, tips and real project lessons.`,
    crumbItems: [['/', 'Home'], ['/blog/', 'Blog'], [`/blog/category/${cs}/`, cn]] });
}

// --- each post ---
for (const p of posts) {
  const { html, toc } = renderMd(postMd(p));
  const related = posts.filter((q) => q !== p).sort((a, b) => (b.catSlug === p.catSlug) - (a.catSlug === p.catSlug)).slice(0, 3);
  const items = [['/', 'Home'], ['/blog/', 'Blog'], [`/blog/category/${p.catSlug}/`, p.category], [p.url, p.title]];
  const coverAbs = p.cover ? (imgInfo.get(p.cover)?.webp || p.cover) : '/assets/og-card.png';
  const ld = jsonld({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.description, image: SITE + coverAbs,
    datePublished: p.date, dateModified: p.updated, author: { ...personRef, jobTitle: 'SAP & ERP Implementation Specialist' }, publisher: { '@type': 'Person', name: ME.name, logo: { '@type': 'ImageObject', url: `${SITE}/brand/icon-512.png` } },
    mainEntityOfPage: SITE + p.url, articleSection: p.category, keywords: p.tags.join(', '), wordCount: p.body.split(/\s+/).length, inLanguage: 'en-IN' }) + crumbLd(items)
    + `<meta property="article:published_time" content="${p.date}"><meta property="article:modified_time" content="${p.updated}"><meta property="article:section" content="${esc(p.category)}">${p.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`).join('')}`;
  const shareText = encodeURIComponent(`${p.title} ${SITE}${p.url}`);
  write(`blog/${p.slug}/index.html`, head({ title: `${p.title} | vinaybi`, description: p.description, url: p.url, image: coverAbs, type: 'article', extra: ld }) + `<body>${header('Blog')}
<main class="page"><div class="wrap">
${crumbs(items)}
<div class="post-wrap"><article>
<div class="page-head fade-up"><h1>${esc(p.title)}</h1><p>${esc(p.description)}</p>
<div class="post-meta"><span>${icon('user')}By <a href="/" rel="author">${ME.name}</a></span><span>${icon('calendar')}${fmtDate(p.date)}</span>${p.updated !== p.date ? `<span>Updated ${fmtDate(p.updated)}</span>` : ''}<span>${icon('clock')}${p.minutes} min read</span><a href="/blog/category/${p.catSlug}/">${icon('tag')}${esc(p.category)}</a></div></div>
${p.cover ? `<div class="post-cover">${picture(p.cover, p.coverAlt, { eager: true })}</div>` : ''}
<div class="prose">${html}</div>
<div class="share"><a href="https://wa.me/?text=${shareText}" target="_blank" rel="noopener">Share on WhatsApp</a><a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SITE + p.url)}" target="_blank" rel="noopener">Share on LinkedIn</a><button id="copyLink" type="button">Copy link</button></div>
<div class="author"><img src="${ME.photo}" alt="${ME.name}" width="56" height="56" loading="lazy"><div><strong>${ME.name}</strong><p>SAP, ERP and Power BI consultant in Ambala, India. MBA (Finance &amp; Operations), 6+ years implementing ERP and building dashboards and business systems. <a href="/#contact" style="color:var(--accent)">Work with me →</a></p></div></div>
<div class="post-cta">${ctaBox}</div>
</article>
<aside class="aside">${toc.length > 1 ? `<div class="box toc"><p class="box-title">${icon('list')}In this article</p>${toc.map((t) => `<a href="#${t.id}"${t.depth === 3 ? ' class="sub"' : ''}>${esc(t.text)}</a>`).join('')}</div>` : ''}${ctaBox}</aside></div>
${related.length ? `<section class="related"><h2>Keep reading</h2><div class="posts">${related.map(card).join('')}</div></section>` : ''}
</div></main>
${footer(services)}`);
}

// --- service pages ---
for (const s of services) {
  const { html } = renderMd(s.body);
  const items = [['/', 'Home'], ['/#services', 'Services'], [s.url, s.short || s.title]];
  const rel = posts.filter((p) => (s.categories || []).includes(p.category)).slice(0, 3);
  const ld = jsonld({ '@context': 'https://schema.org', '@type': 'Service', name: s.title, serviceType: s.short || s.title, description: s.description, url: SITE + s.url,
    provider: { '@id': `${SITE}/#business` }, areaServed: [{ '@type': 'Country', name: 'India' }, 'Worldwide'] }) + crumbLd(items)
    + (s.faq?.length ? jsonld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: s.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }) : '');
  write(`services/${s.slug}/index.html`, head({ title: s.seo_title || `${s.title} | Vinay Kumar`, description: s.description, url: s.url, extra: ld }) + `<body>${header('Services')}
<main class="page"><div class="wrap">
${crumbs(items)}
<div class="svc-hero fade-up"><div class="page-head"><span class="svc-icon">${icon(SVC_ICON[s.slug] || 'layers')}</span><h1>${esc(s.h1 || s.title)}</h1><p>${esc(s.intro || s.description)}</p>
<div class="hero-cta" style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px"><a class="btn btn-primary" href="https://wa.me/${ME.wa}?text=${encodeURIComponent(`Hi Vinay, I am interested in ${s.short || s.title}.`)}" target="_blank" rel="noopener">Discuss my project</a><a class="btn btn-ghost" href="/#contact">Send details</a></div></div>
<div class="svc-points">${(s.points || []).map((x) => `<div>${icon('tick')}<span>${esc(x)}</span></div>`).join('')}</div></div>
<div class="post-wrap" style="margin-top:40px"><div><div class="prose">${html}</div>
${s.faq?.length ? `<h2 class="sec-title" style="margin:40px 0 16px">Questions</h2><div class="faq">${s.faq.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>` : ''}
</div><aside class="aside">${ctaBox}<div class="box"><p class="box-title">${icon('modules')}Other services</p>${services.filter((o) => o !== s).map((o) => `<a href="${o.url}" style="display:block;padding:4px 0;color:var(--ink-soft)">${icon(SVC_ICON[o.slug] || 'layers')}${esc(o.short || o.title)}</a>`).join('')}</div></aside></div>
${rel.length ? `<section class="related"><h2>Related articles</h2><div class="posts">${rel.map(card).join('')}</div></section>` : ''}
</div></main>
${footer(services)}`);
}

// --- 404 ---
write('404.html', head({ title: 'Page not found | vinaybi', description: 'This page does not exist.', url: '/404.html', noindex: true }) + `<body>${header()}
<main class="page"><div class="wrap"><div class="page-head"><h1>Page not found</h1><p>This page may have moved. Try the homepage or the blog.</p></div>
<p style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn btn-primary" href="/">Go to homepage</a><a class="btn btn-ghost" href="/blog/">Read the blog</a></p></div></main>
${footer(services)}`);

// ---------- 8. sitemap, RSS, robots, manifest, headers ----------
const urls = [
  { loc: '/', lastmod: [...posts].sort(byDate)[0]?.date || today, pri: '1.0', img: '/assets/og-card.png' },
  ...services.map((s) => ({ loc: s.url, lastmod: today, pri: '0.9' })),
  { loc: '/blog/', lastmod: [...posts].sort(byDate)[0]?.date || today, pri: '0.8' },
  ...posts.map((p) => ({ loc: p.url, lastmod: p.updated, pri: '0.7', img: p.cover ? (imgInfo.get(p.cover)?.webp || p.cover) : '' })),
  ...[...CATS.keys()].map((c) => ({ loc: `/blog/category/${c}/`, lastmod: [...posts].sort(byDate).find((p) => p.catSlug === c)?.date || today, pri: '0.5' })),
];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map((u) => `  <url><loc>${SITE}${u.loc}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.pri}</priority>${u.img ? `<image:image><image:loc>${SITE}${u.img}</image:loc></image:image>` : ''}</url>`).join('\n')}
</urlset>
`);
write('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>vinaybi — Vinay Kumar's blog</title><link>${SITE}/blog/</link><description>ERP, CRM, Power BI and automation guides.</description><language>en-in</language>
<atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>
${[...posts].sort(byDate).slice(0, 30).map((p) => `<item><title>${esc(p.title)}</title><link>${SITE}${p.url}</link><guid>${SITE}${p.url}</guid><pubDate>${new Date(`${p.date}T09:00:00+05:30`).toUTCString()}</pubDate><category>${esc(p.category)}</category><description>${esc(p.description)}</description></item>`).join('\n')}
</channel></rss>
`);
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${SITE}/sitemap.xml\n`);
write('site.webmanifest', JSON.stringify({ name: 'vinaybi — Vinay Kumar', short_name: 'vinaybi', start_url: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#4f46e5',
  icons: [{ src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' }] }));
write('_headers', `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/assets/*
  Cache-Control: public, max-age=2592000
/brand/*
  Cache-Control: public, max-age=2592000
/images/*
  Cache-Control: public, max-age=2592000
/admin/*
  X-Robots-Tag: noindex
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
`);

// --- llms.txt: a plain list of the site for AI assistants (the Blog Manager's AI prompt asks them to read it) ---
write('llms.txt', `# vinaybi: Vinay Kumar

> SAP & ERP implementation, custom ERP, CRM, integration and Power BI dashboards by Vinay Kumar, Ambala, India.

## Services
${services.map((x) => `- [${x.title}](${SITE}${x.url}): ${x.description || ''}`).join('\n')}

## Blog posts
${posts.map((p) => `- [${p.title}](${SITE}${p.url}): ${p.description} (category: ${p.category}, tag: [[blog:${p.slug}]])`).join('\n')}

## Other pages
- [Homepage](${SITE}/): experience, projects, skills, certifications, contact
- [Blog](${SITE}/blog/): all articles
`);

// --- Blog Manager (/admin/): icons, helper libraries, and which commit is live ---
const adminHtml = `${OUT}/admin/index.html`;
fs.writeFileSync(adminHtml, fs.readFileSync(adminHtml, 'utf8').replace(/<!--i:([a-z]+)-->/g, (_, n) => icon(n))
  .replace('/assets/css/site.css', CSS_SITE).replace('/assets/css/extra.css', CSS_EXTRA));
write('admin/icons.js', `window.VI=${JSON.stringify(Object.fromEntries(iconNames.map((n) => [n, icon(n)])))};\n`);
for (const [from, to] of [['turndown/dist/turndown.js', 'turndown.js'], ['turndown-plugin-gfm/dist/turndown-plugin-gfm.js', 'turndown-gfm.js'],
  ['dompurify/dist/purify.min.js', 'purify.js'], ['marked/marked.min.js', 'marked.js']]) {
  fs.mkdirSync(`${OUT}/admin/lib`, { recursive: true });
  fs.copyFileSync(`node_modules/${from}`, `${OUT}/admin/lib/${to}`);
}
write('admin/lib/tags.js', `${fs.readFileSync('tags.mjs', 'utf8')}\nwindow.SiteTags = { expandTags, findTag };\n`);
write('admin/links.json', JSON.stringify(siteLinks));
write('admin/build.json', JSON.stringify({ commit: process.env.WORKERS_CI_COMMIT_SHA || '', at: new Date().toISOString() }));

console.log(`Built ${posts.length} posts, ${CATS.size} categories, ${services.length} service pages, ${urls.length} URLs in the sitemap.`);
