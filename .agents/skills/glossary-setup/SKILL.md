---
name: glossary-setup
description: Scan a Markdown/MDX repository for technical jargon, classify terms between local JSON/YAML and remote GlossarySource backends (such as Wikipedia), wire rehype-glossary-popover into the site build, and verify the build.
---

# `rehype-glossary-popover` Setup Skill

Use this skill when a user wants to add `rehype-glossary-popover` to a Markdown/MDX site (Astro, unified, Next.js, etc.), audit their content for glossary terms, choose between local and remote term sources, and verify the integration.

## 1. Detect Stack & Markdown Pipeline

- Inspect `package.json` and the site config (`astro.config.*`, `next.config.*`, `eleventy.config.*`, or custom `unified` pipeline).
- Identify:
  - Package manager (`pnpm`, `npm`, `yarn`, `bun`) and whether `mise` or `hk` is used.
  - Where `rehypePlugins` are configured.
  - Where global CSS is imported (e.g., `src/styles/global.css`, `src/layouts/Layout.astro`).
  - Where content files live (`src/content/`, `content/`, `posts/`, `docs/`).

## 2. Scan Content for Candidate Terms

Read all Markdown/MDX content files (excluding frontmatter, fenced code blocks, inline code, and URLs) and build an inventory:

- Extract domain-specific acronyms, technical jargon, hardware/software protocols, and specialized terms.
- Count distinct terms and note which files they appear in.
- Flag **hazards**:
  - **Cross-post homonyms/collisions** (e.g. `IR` meaning _Infrared_ in one post and _Intermediate Representation_ in another). Recommend expanding one in prose or omitting the bare acronym from the global glossary.
  - **Common-word traps** (e.g. `STEP`, `GO`, `REST`, `ID`) that may need exact-case matching or careful scoping.
  - **Wikipedia disambiguation traps** (e.g. `ASA`, `DLP`, `PEM`, `STEP`) where a generic Wikipedia lookup would return the wrong field.

## 3. Recommend `sources` Split & Confirm with User

Present the term count and proposed split before editing:

- **Local file (`fileSource("./src/data/glossary.json")` or `.yaml`):**
  - Best for domain-specific, niche, or disambiguation-prone terms (~70–85% of terms in typical technical blogs).
  - Recommend JSON for `< 25` terms and YAML when the list grows larger or needs comments.
- **Wikipedia (`wikipediaSource([...])`):**
  - Best for well-known, unambiguous standards, tools, and protocols (`HDMI`, `OpenSCAD`, `I2C`, `SPI`, `GPIO`, `SMTP`, `CNC`, `PCB`).
  - Always place `fileSource(...)` **before** `wikipediaSource(...)` in `sources: [...]` so local definitions override any awkward Wikipedia summary.
- **Custom `GlossarySource`:**
  - Recommend implementing `{ name, load(terms?) }` (wrapped with `fetchSource` for disk caching) only if the user already maintains an external CMS/API glossary.

Ask the user to confirm the split (and any collision fixes) before writing files.

## 4. Install & Wire Up

- **Install the package:**
  - From npm: `<pm> add rehype-glossary-popover`
  - From GitHub (`github:ayashjorden/rehype-glossary-popover#v0.1.0`) with `pnpm` v10+: add the GitHub tarball allowlist entry to `allowBuilds` / `onlyBuiltDependencies` in `pnpm-workspace.yaml` so `prepare` can build `dist/`.
- **Create/update the local glossary file** (e.g. `src/data/glossary.json` or `src/data/glossary.yaml`) using `{ "Term": { "definition": "...", "aliases": ["..."] } }`.
- **Wire `rehypeGlossary` into `rehypePlugins`:**

```ts
import rehypeGlossary, {
  fileSource,
  wikipediaSource,
} from "rehype-glossary-popover";

// inside rehypePlugins:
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
];
```

- **Import default styles** in global CSS or base layout:

```css
@import "rehype-glossary-popover/styles.css";
```

- Override `--glossary-*` CSS custom properties if needed to match the site's light/dark theme.

## 5. Verify

- Run the project's typecheck/build command (e.g. `pnpm build` / `astro check && astro build`).
- Confirm zero build/type errors and that generated HTML contains `.glossary-term` / `.glossary-popover` elements for both local and remote terms.
