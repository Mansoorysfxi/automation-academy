# AI Automation Academy

A personal learning site: 179 bite-sized (5–10 minute) modules on building AI automations with n8n and turning them into an agency. It's a static site with no build step, hosted on GitHub Pages, with optional progress sync through Supabase.

## Structure
```
index.html                 App shell
assets/css/style.css       Styles (light + dark)
assets/js/app.js           Router, views, quizzes
assets/js/progress.js      Progress tracking + Supabase sync
assets/js/config.js        Supabase URL + publishable key (empty = this device only)
content/curriculum.json    The full roadmap: phases → units → modules
content/modules/*.md       Lesson content (1-2-3.md = module 1.2.3)
content/AUTHORING.md       How modules are written
supabase/schema.sql        Database table + security rules for sync
tools/check.mjs            Validates curriculum + every module/quiz
```

## Preview locally
```
python -m http.server 8080
```
Then open http://localhost:8080. (Opening `index.html` directly won't work, because browsers block loading the lesson files from `file://`.)

## Validate content
```
node tools/check.mjs          # everything
node tools/check.mjs 1.3      # just unit 1.3
```

## Set up progress sync (Supabase)
1. Create a free project at supabase.com.
2. **SQL Editor → New query**: paste `supabase/schema.sql` and click **Run**.
3. **Project Settings → API keys**: copy the **Project URL** and the **publishable** key (or the legacy `anon` key) into `assets/js/config.js`.
   Both are safe to publish. Row Level Security means each user can only touch their own row. **Never** use the `service_role` / secret key here.
4. **Authentication → URL Configuration**: set **Site URL** to your GitHub Pages address, so email confirmation links go back to your site.
5. Open the site, go to **Account**, and click **Create account**.
6. Optional, to keep strangers out: once your account exists, turn off **Allow new users to sign up** under Authentication's sign-in settings.

## Deploy (GitHub Pages)
1. Push this folder to a GitHub repository.
2. **Settings → Pages → Build and deployment**: Source **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at `https://<username>.github.io/<repo>/` within a minute or two. Every push updates it.
