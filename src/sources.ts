import fs from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import type {
  GlossaryEntry,
  GlossaryInputEntry,
  GlossaryMap,
  GlossarySource,
} from "./types.js";

function normalizeMap(raw: Record<string, GlossaryInputEntry>): GlossaryMap {
  const out = Object.create(null) as GlossaryMap;
  for (const [term, value] of Object.entries(raw)) {
    if (term === "__proto__") continue;
    if (typeof value === "string") {
      out[term] = { term, definition: value };
    } else {
      out[term] = {
        term,
        definition: value.definition,
        url: value.url,
        aliases: value.aliases,
        caseSensitive: value.caseSensitive,
      };
    }
  }
  return out;
}

/**
 * In-memory glossary source from a plain object.
 */
export function objectSource(
  entries: Record<string, GlossaryInputEntry>,
  name = "object"
): GlossarySource {
  return {
    name,
    async load() {
      return normalizeMap(entries);
    },
  };
}

/**
 * Load glossary definitions from a local JSON or YAML file.
 */
export function fileSource(
  filePath: string,
  name = `file:${filePath}`
): GlossarySource {
  return {
    name,
    async load() {
      const resolved = path.resolve(filePath);
      const rawText = await fs.readFile(resolved, "utf-8");
      const ext = path.extname(resolved).toLowerCase();
      const parsed =
        ext === ".yaml" || ext === ".yml"
          ? (parseYaml(rawText) as Record<string, GlossaryInputEntry> | null)
          : (JSON.parse(rawText) as Record<string, GlossaryInputEntry>);
      return normalizeMap(parsed ?? {});
    },
  };
}

export interface FetchSourceOptions {
  /** Terms to resolve via the remote fetcher. */
  terms: string[];
  /** Resolver returning a GlossaryEntry or null if not found. */
  fetcher: (term: string) => Promise<GlossaryEntry | null>;
  /** Optional disk cache path. Defaults to ".cache/rehype-glossary.json". */
  cachePath?: string;
  /** Cache TTL in milliseconds. Defaults to 7 days. */
  ttlMs?: number;
  name?: string;
}

interface CachePayload {
  updatedAt: number;
  entries: GlossaryMap;
}

/**
 * Generic cached remote glossary source. Uses disk cache to keep HMR and offline CI fast.
 */
export function fetchSource(options: FetchSourceOptions): GlossarySource {
  const {
    terms,
    fetcher,
    cachePath = ".cache/rehype-glossary.json",
    ttlMs = 7 * 24 * 60 * 60 * 1000,
    name = "fetch",
  } = options;

  return {
    name,
    async load() {
      const resolvedCache = path.resolve(cachePath);
      let cached: CachePayload = {
        updatedAt: 0,
        entries: Object.create(null) as GlossaryMap,
      };
      try {
        const parsed = JSON.parse(
          await fs.readFile(resolvedCache, "utf-8")
        ) as Partial<CachePayload> | null;
        if (
          parsed &&
          typeof parsed.updatedAt === "number" &&
          Number.isFinite(parsed.updatedAt) &&
          parsed.updatedAt <= Date.now() + 60_000 &&
          parsed.entries &&
          typeof parsed.entries === "object" &&
          !Array.isArray(parsed.entries)
        ) {
          const validEntries = Object.create(null) as GlossaryMap;
          for (const [k, v] of Object.entries(parsed.entries)) {
            if (k === "__proto__") continue;
            if (
              v &&
              typeof v === "object" &&
              !Array.isArray(v) &&
              typeof v.term === "string" &&
              typeof v.definition === "string"
            ) {
              validEntries[k] = v;
            }
          }
          cached = {
            updatedAt: parsed.updatedAt,
            entries: validEntries,
          };
        }
      } catch {
        // Cache miss or invalid cache JSON is expected on first run
      }

      const fresh = Date.now() - cached.updatedAt < ttlMs;
      const missing = terms.filter((t) => !(t in cached.entries));
      if (fresh && missing.length === 0) {
        return cached.entries;
      }

      const nextEntries = Object.assign(
        Object.create(null) as GlossaryMap,
        cached.entries
      );
      for (const term of fresh ? missing : terms) {
        try {
          const entry = await fetcher(term);
          if (entry) nextEntries[term] = entry;
        } catch {
          // Keep stale cached value if offline/rate-limited
        }
      }

      try {
        await fs.mkdir(path.dirname(resolvedCache), { recursive: true });
        const tmpPath = `${resolvedCache}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(
          tmpPath,
          JSON.stringify(
            { updatedAt: Date.now(), entries: nextEntries },
            null,
            2
          )
        );
        await fs.rename(tmpPath, resolvedCache);
      } catch {
        // Non-fatal if filesystem is read-only
      }

      return nextEntries;
    },
  };
}

/**
 * Fetch concise term summaries from Wikipedia's public REST API (no API key required).
 */
export function wikipediaSource(
  terms: string[],
  options: { cachePath?: string; ttlMs?: number; fetchImpl?: typeof fetch } = {}
): GlossarySource {
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  return fetchSource({
    name: "wikipedia",
    terms,
    cachePath: options.cachePath,
    ttlMs: options.ttlMs,
    async fetcher(term) {
      const normalized = term.trim().replace(/\s+/g, "_");
      if (!normalized || normalized === "." || normalized === "..") return null;
      const slug = encodeURIComponent(normalized);
      const res = await fetchFn(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
        {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(10_000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      if (!data.extract) return null;
      const firstSentence =
        data.extract.split(/(?<=[.!?])\s+/)[0] ?? data.extract;
      return {
        term,
        definition: firstSentence,
        url: data.content_urls?.desktop?.page,
      };
    },
  });
}
