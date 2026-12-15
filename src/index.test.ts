import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import { describe, expect, it, vi } from "vitest";
import rehypeGlossary, {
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
});
