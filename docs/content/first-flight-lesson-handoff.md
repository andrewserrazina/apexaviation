# APEX-CONTENT-FIRST-FLIGHT-2026-12-24

Article: `site/blog-first-flight-lesson-austin-what-to-expect.html`. Draft only; merging publishes it.

## Duplicate check
No existing page answers "what to expect at a first flight lesson". Closest: the school-selection post has a short
"Take a Discovery Flight Before Committing" section (school evaluation intent); city pages mention discovery flights in
passing. No database-backed blog posts exist, and no other branch holds a first-flight article.

## Before publishing
- **Date:** the blog card shows the editorial date, December 24, 2026. Set the real publication date on the card and
  sitemap, and add `datePublished` to the Article JSON-LD (left out on purpose).
- **Author:** JSON-LD names Apex Aviation, not a person. Change it if a named instructor is the author.
- **Hero:** still the existing `private-pilot-training-austin-texas.webp`. The photo supplied for `File:172sp.jpg` was
  **not used**: it carries Bose headset branding and looks like Bose advertising photography, which does not match the
  handoff's description of a Commons contributor's photo. Do not use it without written permission or a license that
  has been traced to its owner.
- **Cockpit photo:** added from the owner's file for `File:Cessna172cockpit.jpg` (Stefan, public domain). The owner
  confirmed on 2026-12-24 that it is the image on that Commons page. It was not independently checked from the build
  environment, which Commons rate-limited.
- **Existing cockpit photo:** `private-pilot-aircraft-cockpit.webp` was not reused. Its commit (123a6201) says a
  third-party watermark was cropped off before publishing; its rights should be checked.
