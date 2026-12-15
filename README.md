# rehype-glossary-popover

Zero-JS build-time Rehype plugin for central glossary popovers with pluggable source adapters (JSON/YAML files, in-memory maps, or cached remote term banks).

## Install

```sh
pnpm add rehype-glossary-popover
# or directly from GitHub:
pnpm add github:ayashjorden/rehype-glossary-popover
```

## Astro Usage

```ts
// astro.config.ts
import rehypeGlossary, {
  fileSource,
  wikipediaSource,
} from "rehype-glossary-popover";

export default defineConfig({
  markdown: {
    rehypePlugins: [
      [
        rehypeGlossary,
        {
          sources: [
            fileSource("./src/data/glossary.json"),
            wikipediaSource(["HDMI", "OpenSCAD"]),
          ],
          placement: "top",
          firstOccurrenceOnly: true,
        },
      ],
    ],
  },
});
```

Import the optional stylesheet in your global CSS and customize with CSS variables:

```css
@import "rehype-glossary-popover/styles.css";

:root {
  --glossary-bg: var(--background);
  --glossary-fg: var(--foreground);
  --glossary-border: var(--border);
  --glossary-accent: var(--accent);
}
```

## Help Wanted (Backend Adapters)

`rehype-glossary-popover` ships with `objectSource`, `fileSource` (JSON/YAML), `fetchSource` (disk-cached), and `wikipediaSource`. Contributions for additional `GlossarySource` adapters are very welcome:

- **Wiktionary (`wiktionarySource`):** Plain-English dictionary and etymology definitions (no API key).
- **MDN Web Docs (`mdnSource`):** Web/JS/CSS/HTML API summaries for developer blogs.
- **Merriam-Webster / Wordnik / Oxford:** Formal dictionary adapters (keyed).
- **Remote URL (`urlSource`):** Fetch and cache a shared JSON/YAML glossary from a team URL.
- **Notion / Airtable / Google Sheets:** Pull living glossaries maintained by non-technical editors.

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.
