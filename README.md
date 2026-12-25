# Code Babies — codebabies.com

Source for the official [Code Babies](https://codebabies.com) website, the coding board-book and kids' book line by John C. Vanden-Heuvel Sr.

Code Babies introduces HTML, CSS, JavaScript, web design, web colors, C++, Excel, and Bitcoin to babies and kids with real terms, markup, and concepts. Follow along on X at [@CodeBabies](https://x.com/CodeBabies) and on Instagram at [@codebabies](https://www.instagram.com/codebabies).

## What's in this repo

This is a static site deployed on **Cloudflare Pages**, with a small forms backend for the email signup and contact form.

```
.
├── index.html                 Home page: catalog, FAQ, Code Babies Club signup
├── 404.html                   Not-found page
├── books/                     One page per title
│   ├── html-for-babies/
│   ├── css-for-babies/
│   ├── javascript-for-babies/
│   ├── web-design-for-babies-2-0/
│   ├── abcs-of-the-web/
│   ├── web-colors/
│   ├── cpp-for-kids/
│   ├── excel-for-kids/
│   ├── bitcoin-for-babies/
│   └── code-mazes-and-color-by-hex/
├── contact/                   Contact page
├── assets/
│   ├── styles.css             Site styles
│   ├── forms.js               Client-side handling for the signup and contact forms
│   ├── covers/                Book cover images
│   ├── og-codebabies.png      Social share image
│   └── code-babies-activity-sampler.pdf   Free 2-page printable sampler
├── catalog.json               Machine-readable catalog
├── llms.txt                   Site summary for AI assistants and crawlers
├── sitemap.xml, robots.txt    Search and AI crawler directives
├── favicon.ico, apple-touch-icon.png, assets/favicon.svg
├── _headers                   Security and cache headers
├── _redirects                 301s from legacy Squarespace/WordPress URLs
├── _routes.json               Sends /api/* through the Pages worker
├── _worker.js                 Pages worker: serves static assets, handles /api/*
└── workers/
    └── codebabies-forms.js    Companion Worker behind /api/* on codebabies.com
```

## How the forms work

- The Code Babies Club signup posts to `/api/subscribe`; the contact form posts to `/api/contact`.
- Both forms are protected by [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) plus a honeypot field.
- `_worker.js` forwards `/api/*` to the `codebabies-forms` Worker when that service binding exists, and otherwise handles the request itself.
- Signups and messages are stored in a Cloudflare database (`DB` binding). Contact messages are also emailed to the brand inbox through a Cloudflare Email binding (`EMAIL`).
- Secrets and bindings (`TURNSTILE_SECRET`, `DB`, `EMAIL`, `FORMS`) are configured in the Cloudflare dashboard. None of them are stored in this repo.

## Deploying

The site is plain HTML, CSS, and JavaScript with no build step. Deploy the repository root as a Cloudflare Pages project (advanced mode, because of `_worker.js`), for example:

```bash
npx wrangler pages deploy . --project-name <your-pages-project>
```

To preview locally:

```bash
python3 -m http.server 8080
```

The forms need the Cloudflare bindings above, so they only work on a deployment that has them configured.

## Contact

Questions, bulk, or classroom orders: use the [contact page](https://codebabies.com/contact/).
