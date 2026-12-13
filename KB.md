# Maintainer notes

- Register SAX text and CDATA handlers separately. The parser's event registration returns no parser instance. Chaining handlers broke the sitemap index fixture.
- Keep image descriptions when filtering URL parameters. Removing the image source alone caused an image-only page with meaningful alternative text to produce an empty document.
