# Contributing to `rehype-glossary-popover`

Thanks for helping out!

## Local Setup

This repo uses [`mise`](https://mise.jdx.dev/), [`hk`](https://hk.jdx.dev/), and `pnpm`:

```sh
mise install
pnpm install
mise run lint
mise run test
mise run build
```

## Adding a `GlossarySource` Adapter

Every backend adapter implements `GlossarySource` from `"rehype-glossary-popover"` (`src/types.ts`):

```ts
export interface GlossarySource {
  name: string;
  load(terms?: string[]): Promise<GlossaryMap>;
}
```

There are two ways to add one:

1. **Custom or private adapter (no fork needed):** Implement `GlossarySource` directly in your project's `astro.config.ts` (or in your own `rehype-glossary-source-*` package) and pass it into `sources: [...]`.
2. **Built-in adapter in this repo (fork + PR):** If you want to upstream a reusable adapter (such as one from the `README.md` Help Wanted list), fork `ayashjorden/rehype-glossary-popover`, add it to `src/sources.ts`, re-export it from `src/index.ts`, and open a pull request against `main`.

Guidelines for built-in adapters:

- **Zero bundled term banks:** Keep the package free of hardcoded definitions.
- **Cache remote lookups:** Wrap HTTP adapters with `fetchSource` (or an equivalent disk cache) so `astro dev` HMR and offline CI builds stay fast and deterministic.
- **Mock network calls in tests:** Add Vitest unit tests in `src/` with mocked `fetch` responses.

## Pull Requests

1. Fork the repository, create a feature branch off `main`, and open a PR against `ayashjorden/rehype-glossary-popover`.
2. Keep `mise run lint`, `mise run test`, and `mise run build` green.
3. If you edit `.github/workflows/pkl/*.pkl`, regenerate `.github/workflows/*.yml` via `mise run gen`.
