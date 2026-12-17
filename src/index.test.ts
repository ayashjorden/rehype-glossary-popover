import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import { describe, expect, it, vi } from "vitest";
import rehypeGlossary, {
  fetchSource,
  fileSource,
  objectSource,
  wikipediaSource,
} from "./index.js";

async function render(
  html: string,
  options: Parameters<typeof rehypeGlossary>[0]
) {
  const file = await unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeGlossary, options)
    .use(rehypeStringify)
    .process(html);
  return String(file);
}

describe("rehypeGlossary", () => {
  it("wraps first occurrence only by default and skips code/links/headings", async () => {
    const out = await render(
      "<h2>B-Rep</h2><p>Uses B-Rep and B-Rep again, plus <code>B-Rep</code> and <a href='#'>B-Rep</a>.</p>",
      {
        sources: [
          objectSource({ "B-Rep": "Boundary representation solid modeling." }),
        ],
      }
    );

    const matches = out.match(/class="glossary-term"/g) ?? [];
    expect(matches).toHaveLength(1);
    expect(out).toContain("<h2>B-Rep</h2>");
    expect(out).toContain("<code>B-Rep</code>");
    expect(out).toContain('<a href="#">B-Rep</a>');
    expect(out).toContain("Boundary representation solid modeling.");
  });

  it("does not count nested skipped text as the first occurrence", async () => {
    const sources = [objectSource({ HDMI: "Video interface." })];
    for (const skipped of [
      '<p><a href="/x"><strong>HDMI</strong></a></p>',
      "<h2><em>HDMI</em></h2>",
      "<div data-no-glossary><p>HDMI</p></div>",
    ]) {
      const out = await render(`${skipped}<p>Later HDMI here.</p>`, {
        sources,
      });
      expect(out.match(/class="glossary-term"/g) ?? []).toHaveLength(1);
      expect(out).toContain('<p>Later <span class="glossary-term"');
    }
  });

  it("supports priority-ordered sources where earlier sources override later ones", async () => {
    const out = await render("<p>FDM printing.</p>", {
      sources: [
        objectSource({ FDM: "Local override definition." }),
        objectSource({ FDM: "Fallback definition." }),
      ],
    });
    expect(out).toContain("Local override definition.");
    expect(out).not.toContain("Fallback definition.");
  });

  it("matches longest term first and supports aliases and data-no-glossary", async () => {
    const out = await render(
      "<p>Uses B-rep solid and B-Rep.</p><p data-no-glossary>Skip B-Rep here.</p>",
      {
        firstOccurrenceOnly: false,
        sources: [
          objectSource({
            "B-Rep": { definition: "Short term", aliases: ["B-rep"] },
            "B-Rep solid": {
              definition: "Longer term",
              aliases: ["B-rep solid"],
            },
          }),
        ],
      }
    );
    expect(out).toContain("Longer term");
    expect(out).toContain("Short term");
    expect(out).toContain('data-no-glossary="">Skip B-Rep here.</p>');
  });

  it("loads YAML/JSON from fileSource and caches wikipediaSource", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "glossary-test-"));
    const yamlPath = path.join(tmpDir, "terms.yaml");
    const cachePath = path.join(tmpDir, "cache.json");
    await fs.writeFile(yamlPath, 'CSG: "Constructive solid geometry."\n');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        extract: "STEP is an ISO standard for CAD exchange. More details here.",
        content_urls: {
          desktop: { page: "https://en.wikipedia.org/wiki/ISO_10303" },
        },
      }),
    });

    const sources = [
      fileSource(yamlPath),
      wikipediaSource(["STEP"], {
        cachePath,
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    ];

    const first = await render("<p>CSG and STEP</p>", { sources });
    expect(first).toContain("Constructive solid geometry.");
    expect(first).toContain("STEP is an ISO standard for CAD exchange.");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second run should hit disk cache without calling fetch again
    const second = await render("<p>STEP</p>", {
      sources: [
        wikipediaSource(["STEP"], {
          cachePath,
          fetchImpl: mockFetch as unknown as typeof fetch,
        }),
      ],
    });
    expect(second).toContain("STEP is an ISO standard for CAD exchange.");
    expect(mockFetch).toHaveBeenCalledTimes(1);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("escapes HTML in definitions and strips unsafe URLs", async () => {
    const html = await render("<p>XSS and SafeLink</p>", {
      sources: [
        objectSource({
          XSS: {
            definition: "<script>alert(1)</script> definition",
            url: "javascript:alert(1)",
          },
          SafeLink: {
            definition: "Safe definition",
            url: "https://example.com/term",
          },
        }),
      ],
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&#x3C;script>alert(1)&#x3C;/script>");
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).toContain('href="https://example.com/term"');
  });

  it("handles Object.prototype key names like constructor and toString safely", async () => {
    const html = await render("<p>constructor and toString</p>", {
      sources: [
        objectSource({
          constructor: "Class initializer method.",
          toString: "String conversion method.",
        }),
      ],
    });

    expect(html).toContain("Class initializer method.");
    expect(html).toContain("String conversion method.");
  });

  it("rejects backslash protocol-relative URLs like /\\\\evil.com and trims safe URLs", async () => {
    const html = await render("<p>BackslashUrl and RelUrl</p>", {
      sources: [
        objectSource({
          BackslashUrl: {
            definition: "Should strip backslash URL.",
            url: "/\\evil.com",
          },
          RelUrl: {
            definition: "Should keep relative URL.",
            url: "  /docs/term  ",
          },
        }),
      ],
    });

    expect(html).not.toContain("evil.com");
    expect(html).toContain('href="/docs/term"');
  });

  it("skips textarea, title, and noscript elements", async () => {
    const html = await render(
      "<title>B-Rep</title><textarea>B-Rep</textarea><noscript>B-Rep</noscript><p>B-Rep</p>",
      {
        sources: [objectSource({ "B-Rep": "Boundary representation." })],
      }
    );

    const matches = html.match(/class="glossary-term"/g) ?? [];
    expect(matches).toHaveLength(1);
    expect(html).toContain("<title>B-Rep</title>");
    expect(html).toContain("<textarea>B-Rep</textarea>");
    expect(html).toContain("<noscript>B-Rep</noscript>");
  });

  it("ignores malformed and future-dated cache entries in fetchSource", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "glossary-sec-"));
    const malformedCache = path.join(tmpDir, "malformed.json");
    const futureCache = path.join(tmpDir, "future.json");

    await fs.writeFile(
      malformedCache,
      JSON.stringify({
        updatedAt: Date.now(),
        entries: {
          BadTerm: { term: 123, definition: null },
          GoodTerm: { term: "GoodTerm", definition: "Cached valid def." },
        },
      })
    );

    const fetcherMalformed = vi.fn(async (term: string) => ({
      term,
      definition: `Fetched ${term}`,
    }));

    const outMalformed = await fetchSource({
      terms: ["BadTerm", "GoodTerm"],
      cachePath: malformedCache,
      fetcher: fetcherMalformed,
    }).load();

    expect(fetcherMalformed).toHaveBeenCalledTimes(1);
    expect(fetcherMalformed).toHaveBeenCalledWith("BadTerm");
    expect(outMalformed.BadTerm.definition).toBe("Fetched BadTerm");
    expect(outMalformed.GoodTerm.definition).toBe("Cached valid def.");

    await fs.writeFile(
      futureCache,
      JSON.stringify({
        updatedAt: Date.now() + 120_000,
        entries: {
          FutureTerm: { term: "FutureTerm", definition: "Poisoned future" },
        },
      })
    );

    const fetcherFuture = vi.fn(async (term: string) => ({
      term,
      definition: `Fresh ${term}`,
    }));

    const outFuture = await fetchSource({
      terms: ["FutureTerm"],
      cachePath: futureCache,
      fetcher: fetcherFuture,
    }).load();

    expect(fetcherFuture).toHaveBeenCalledTimes(1);
    expect(outFuture.FutureTerm.definition).toBe("Fresh FutureTerm");

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("rejects dot-segment terms and passes timeout signal in wikipediaSource", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "glossary-wiki-"));
    const cachePath = path.join(tmpDir, "wiki.json");
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ extract: "Valid term summary." }),
    });

    const entries = await wikipediaSource([".", "..", "CAD"], {
      cachePath,
      fetchImpl: mockFetch as unknown as typeof fetch,
    }).load();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0]?.[0]).toContain("/CAD");
    expect(mockFetch.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    expect(entries["."]).toBeUndefined();
    expect(entries[".."]).toBeUndefined();
    expect(entries.CAD?.definition).toBe("Valid term summary.");

    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});
