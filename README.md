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
| `public/admin/` | Blog editor (`vinaybi.in/admin/`) |
| `public/assets/`, `certificates/`, `linkedin-cards/`, `brand/` | Purani images, PDFs, logo |
| `build.mjs` | Website banane wala code (pages, sitemap, RSS, photos chhoti karna) |
| `wrangler.jsonc` | Cloudflare settings |

## Blog likhne ke 2 tareeke

### Tareeka 1: Browser editor (sabse aasaan)
1. `https://vinaybi.in/admin/` kholo.
2. **Sign In with Token** dabao aur GitHub token paste karo (ek hi baar).
   Token banane ka tareeka: GitHub → Settings → Developer settings → Personal access tokens → Fine-grained token → sirf is repo ke liye **Contents: Read and write**.
3. **Blog posts → New** dabao. Title, description, date, category, cover photo bharo, article likho, photos beech mein daalo.
4. **Publish** dabao. 1–2 minute mein post `vinaybi.in/blog/post-ka-naam/` par live.

### Tareeka 2: GitHub par file upload
1. `content/blog/` mein nayi `.md` file banao (naam = link, jaise `erp-for-pharma.md` → `/blog/erp-for-pharma/`).
2. Upar yeh likho:
   ```
   ---
   title: "Post ka title"
   description: Google mein dikhne wali 1–2 line
   date: 2027-01-05
   category: ERP
   tags: [custom ERP, small business]
   cover: /images/blog/meri-photo.png
   cover_alt: Photo kis cheez ki hai
   ---
   Yahan se article…  ## Heading  … ![photo ki line](/images/blog/doosri-photo.png)
   ```
3. Photos `public/images/blog/` mein upload karo. Commit karo, 1–2 minute mein live.

Future date wali ya `draft: true` wali post live nahi hoti.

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
