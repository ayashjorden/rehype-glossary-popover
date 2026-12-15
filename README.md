# rehype-glossary-popover

Zero-JS build-time Rehype plugin for central glossary popovers with pluggable source adapters (JSON/YAML files, in-memory maps, or cached remote term banks).

![Glossary popover demo](docs/demo.gif)

Live demo on [unborked.lol](https://unborked.lol/posts/custom-soldering-microscope-station/) (hover `HDMI`, `C-mount`, `PETG`, `OpenSCAD`, `STL`).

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

## AI Agent Skill

This repo ships an AI agent skill at [`.agents/skills/glossary-setup/SKILL.md`](.agents/skills/glossary-setup/SKILL.md) (also included in `node_modules/rehype-glossary-popover/.agents/skills/glossary-setup/SKILL.md`).

Point your coding agent (Antigravity, Claude Code, Codex, Cursor, etc.) at the skill file or copy `.agents/skills/glossary-setup` into your project's `.agents/skills/` directory, then ask it to:

> "Use `glossary-setup` to scan this repo for technical terms, recommend local vs. remote sources, and wire `rehype-glossary-popover` into the build."

## Security

- **Escaped output & safe URLs:** `term` and `definition` strings are inserted as escaped HAST text nodes, and `entry.url` is restricted to `http:`, `https:`, or relative `/` paths.
- **Keep `.cache/` gitignored:** `fetchSource` and `wikipediaSource` cache remote lookups in `.cache/rehype-glossary.json` by default—keep `.cache/` out of version control so untrusted PRs cannot inject cached entries.
- **Custom `renderPopover`:** If you supply a custom `renderPopover` function, build HAST `text` nodes (not raw HTML) for untrusted glossary strings.

## Help Wanted (Backend Adapters)

`rehype-glossary-popover` ships with `objectSource`, `fileSource` (JSON/YAML), `fetchSource` (disk-cached), and `wikipediaSource`. Contributions for additional `GlossarySource` adapters are very welcome:

- **Wiktionary (`wiktionarySource`):** Plain-English dictionary and etymology definitions (no API key).
- **MDN Web Docs (`mdnSource`):** Web/JS/CSS/HTML API summaries for developer blogs.
- **Merriam-Webster / Wordnik / Oxford:** Formal dictionary adapters (keyed).
- **Remote URL (`urlSource`):** Fetch and cache a shared JSON/YAML glossary from a team URL.
- **Notion / Airtable / Google Sheets:** Pull living glossaries maintained by non-technical editors.

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.
