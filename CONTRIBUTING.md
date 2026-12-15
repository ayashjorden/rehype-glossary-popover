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

Every backend adapter implements `GlossarySource` from `src/types.ts`:

```ts
export interface GlossarySource {
  name: string;
  load(terms?: string[]): Promise<GlossaryMap>;
}
```

Guidelines for new adapters:

- **Zero bundled term banks:** Keep the package free of hardcoded definitions.
- **Cache remote lookups:** Wrap HTTP adapters with `fetchSource` (or an equivalent disk cache) so `astro dev` HMR and offline CI builds stay fast and deterministic.
- **Mock network calls in tests:** Add Vitest unit tests in `src/` with mocked `fetch` responses.

## Pull Requests

1. Keep `mise run lint`, `mise run test`, and `mise run build` green.
2. If you edit `.github/workflows/pkl/*.pkl`, regenerate `.github/workflows/*.yml` via `mise run gen`.
