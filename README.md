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
import rehypeGlossary, { fileSource } from "rehype-glossary-popover";

export default defineConfig({
  markdown: {
    rehypePlugins: [
      [
        rehypeGlossary,
        {
          sources: [fileSource("./src/data/glossary.json")],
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
