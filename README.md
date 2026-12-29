# vinaybi.in — website + blog

Vinay Kumar ki website: purani website ka saara content, naya logo, photo se judi patli purple line, blog, service pages aur poora SEO.

## Folder kya hai

| Folder / file | Kya hai |
|---|---|
| `src/index.html` | Homepage (aapki original website, saare sections ke saath) |
| `content/blog/` | Har blog post ek `.md` file |
| `content/services/` | 5 service pages (Custom ERP, ERP implementation, CRM, Power BI, Sheets) |
| `content/faq.json` | Homepage ke FAQ sawaal-jawaab |
| `public/images/blog/` | Blog ki photos |
| `content/blog-order.json` | Articles ka order (Blog Manager banata hai) |
| `public/admin/` | Blog Manager ki screen (`vinaybi.in/admin/`) |
| `worker/index.js` | Blog Manager ka backend |
| `public/assets/`, `certificates/`, `linkedin-cards/`, `brand/` | Purani images, PDFs, logo |
| `build.mjs` | Website banane wala code (pages, sitemap, RSS, photos chhoti karna) |
| `wrangler.jsonc` | Cloudflare settings |

## Blog Manager (`vinaybi.in/admin/`)
1. Password se login karo.
2. Naya article 3 tareeke se: **Write with AI** (idea likho, prompt copy karo, AI ka jawab paste karo), **Upload an article file** (`.txt` / `.html`), ya **Blank post**.
3. Preview dekho, phir **Publish** ya **Save draft**. 1-2 minute mein live.
4. **Published** aur **Drafts** alag tab hain. Published mein kheench kar order badlo, phir **Save order**. Upar ke 3 articles homepage par dikhte hain.
5. **Add link or tag** se contact, WhatsApp, service, dusre blog ya apna link jodo.

### Link tags
| Tag | Kya banta hai |
|---|---|
| `[[contact]]`, `[[whatsapp]]`, `[[call]]`, `[[email]]`, `[[linkedin]]` | us page ka link |
| `[[contact\|Talk to me]]` | wahi link, apne text ke saath |
| `[[blog:custom-erp-vs-ready-made-erp]]`, `[[service:sap-implementation]]`, `[[category:erp]]` | blog, service ya category ka link |
| `[[https://example.com\|Text]]` | koi bhi link |

Line ke beech mein tag text link banta hai. Akeli line par button banta hai (blog aur service ka card). Code: `tags.mjs`.
Yeh repo public hai, isliye draft website par nahi dikhta par GitHub par padha ja sakta hai.

Har badlav is repo mein ek commit hota hai, isliye purana version GitHub ki history se wapas mil sakta hai.

**Setup (ek baar):** Cloudflare → Workers & Pages → `vinaybi` → Settings → Variables and Secrets → Add, type **Secret**:
- `ADMIN_PASSWORD`: 12 ya zyada akshar
- `GITHUB_TOKEN`: GitHub fine-grained token, sirf `VinayBI` repo, sirf **Contents: Read and write**

Password ya token kabhi is repo mein mat likhna. Password badalne par sab jagah se logout ho jata hai.
Code: `worker/index.js` (login aur GitHub par save), `public/admin/` (screen). Yeh sirf `content/blog/`, `content/blog-order.json` aur `public/images/blog/` mein likh sakta hai.

### Haath se `.md` file
`content/blog/` mein file ka naam hi link hota hai. Upar `title`, `description`, `date`, `category`, `tags`, `cover`, `cover_alt` likho. `draft: true` ya aage ki date wali post live nahi hoti.

## Apne aap kya banta hai
- `/blog/` list (12 post per page), `/blog/category/erp/` jaise category pages
- Har post: table of contents, author box, share buttons, "Keep reading", ERP/CRM contact box
- Photos WebP mein chhoti (1600px tak), tez load
- `sitemap.xml`, `rss.xml`, `robots.txt`, Google structured data (BlogPosting, Breadcrumb, FAQ, Service, ProfessionalService)

## Website update karna (seedha zip upload)
1. GitHub repo → **Add file → Upload files** → zip file daalo → **Commit changes**. Extract karne ki zaroorat nahi.
2. `.github/workflows/unzip-upload.yml` zip kholta hai, site build karke check karta hai, files sahi jagah rakhta hai aur zip hata deta hai.
3. Cloudflare naya version bana deta hai.
Status: repo ka **Actions** tab. Laal nishaan aaye to live site par koi asar nahi hota.
Yeh automation sirf isi repo ki files badalta hai. Naya repo ya naya Worker nahi banata.

## Cloudflare par deploy (sirf ek baar)
1. GitHub par ek hi repo: `Vinay8728/VinayBI`.
2. Cloudflare → Workers & Pages → Create application → GitHub → **pehle se bana hua** `VinayBI` repo chuno. Naya repo mat banwana.
   - Project name: `vinaybi` (yeh `wrangler.jsonc` ke `name` se match hona zaroori hai)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
3. Test link: `https://vinaybi.vinay-xlup.workers.dev`

## Local par chalana
```
npm install
npm run build     # dist/ banta hai
npm run dev       # http://localhost:4321
```
