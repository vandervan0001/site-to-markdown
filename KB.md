# Maintainer notes

- Register SAX text and CDATA handlers separately. The parser's event registration returns no parser instance. Chaining handlers broke the sitemap index fixture.
- Separate format detection from export eligibility. A public Cloudflare page set a cookie and the Node adapter uses private, no-store. Inspect only headers in these cases and keep restrictive body export checks in place.
- Keep image descriptions when filtering URL parameters. Removing the image source alone caused an image-only page with meaningful alternative text to produce an empty document.
