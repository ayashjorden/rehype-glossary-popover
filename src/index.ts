import type { Element, Parent, Root, RootContent, Text } from "hast";
import { visit } from "unist-util-visit";
import type {
  GlossaryEntry,
  GlossaryMap,
  RehypeGlossaryOptions,
} from "./types.js";

export type {
  GlossaryClassNames,
  GlossaryEntry,
  GlossaryInputEntry,
  GlossaryMap,
  GlossarySource,
  RehypeGlossaryOptions,
} from "./types.js";
export {
  fetchSource,
  fileSource,
  objectSource,
  wikipediaSource,
} from "./sources.js";

const DEFAULT_SKIP_TAGS = new Set([
  "a",
  "code",
  "pre",
  "script",
  "style",
  "textarea",
  "title",
  "noscript",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasSkipAncestor(ancestors: Parent[], skipTags: Set<string>): boolean {
  for (const node of ancestors) {
    if ("tagName" in node) {
      const el = node as Element;
      if (skipTags.has(el.tagName)) return true;
      const props = el.properties ?? {};
      if ("dataNoGlossary" in props || "data-no-glossary" in props) {
        return true;
      }
    }
  }
  return false;
}

function buildLookup(map: GlossaryMap): {
  regex: RegExp | null;
  resolve: (matched: string) => GlossaryEntry | undefined;
} {
  const exactMap = new Map<string, GlossaryEntry>();
  const lowerMap = new Map<string, GlossaryEntry>();
  const patterns: string[] = [];

  for (const entry of Object.values(map)) {
    const forms = [entry.term, ...(entry.aliases ?? [])];
    for (const form of forms) {
      if (!form.trim()) continue;
      patterns.push(form);
      if (entry.caseSensitive) {
        exactMap.set(form, entry);
      } else {
        lowerMap.set(form.toLowerCase(), entry);
      }
    }
  }

  if (patterns.length === 0) {
    return { regex: null, resolve: () => undefined };
  }

  patterns.sort((a, b) => b.length - a.length);
  const alternation = patterns.map(escapeRegex).join("|");
  const regex = new RegExp(`(?<![\\w-])(${alternation})(?![\\w-])`, "gi");

  return {
    regex,
    resolve(matched: string) {
      return exactMap.get(matched) ?? lowerMap.get(matched.toLowerCase());
    },
  };
}

function isSafeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (/^\/[^/\\]/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function defaultRenderPopover(
  entry: GlossaryEntry,
  matchedText: string,
  options: Required<Pick<RehypeGlossaryOptions, "placement">> &
    Pick<RehypeGlossaryOptions, "classNames">
): Element {
  const termClass = options.classNames?.term ?? "glossary-term";
  const popoverClass = options.classNames?.popover ?? "glossary-popover";
  const linkClass = options.classNames?.link ?? "glossary-link";

  const popoverChildren: Element["children"] = [
    { type: "text", value: entry.definition },
  ];
  if (entry.url && isSafeUrl(entry.url)) {
    popoverChildren.push({ type: "text", value: " " });
    popoverChildren.push({
      type: "element",
      tagName: "a",
      properties: {
        href: entry.url.trim(),
        className: [linkClass],
        target: "_blank",
        rel: ["noopener", "noreferrer"],
      },
      children: [{ type: "text", value: "Learn more" }],
    });
  }

  return {
    type: "element",
    tagName: "span",
    properties: {
      className: [termClass],
      tabIndex: 0,
      "data-placement": options.placement,
      "data-glossary-term": entry.term,
    },
    children: [
      { type: "text", value: matchedText },
      {
        type: "element",
        tagName: "span",
        properties: {
          className: [popoverClass],
          role: "tooltip",
        },
        children: popoverChildren,
      },
    ],
  };
}

export default function rehypeGlossary(options: RehypeGlossaryOptions) {
  const {
    sources,
    firstOccurrenceOnly = true,
    placement = "top",
    skipTags: extraSkipTags = [],
    classNames,
    renderPopover,
  } = options;

  const skipTags = new Set([
    ...DEFAULT_SKIP_TAGS,
    ...extraSkipTags.map((t) => t.toLowerCase()),
  ]);
  let cachedMerged: GlossaryMap | null = null;

  async function getMergedMap(): Promise<GlossaryMap> {
    if (cachedMerged) return cachedMerged;
    const loaded = await Promise.all(sources.map((s) => s.load()));
    const merged = Object.create(null) as GlossaryMap;
    // Reverse order so earlier sources override later ones
    for (let i = loaded.length - 1; i >= 0; i--) {
      Object.assign(merged, loaded[i]);
    }
    cachedMerged = merged;
    return merged;
  }

  return async function transformer(tree: Root): Promise<void> {
    const map = await getMergedMap();
    const { regex, resolve } = buildLookup(map);
    if (!regex) return;

    const seenTerms = new Set<string>();
    const replacements: Array<{
      parent: Parent;
      index: number;
      nodes: RootContent[];
    }> = [];

    visit(tree, "text", (node: Text, index, parent) => {
      if (index === undefined || !parent) return;
      // Walk ancestors via a quick tree check: skip immediate or nested skipTags
      if (parent.type === "element" && skipTags.has(parent.tagName)) return;
      if (parent.type === "element") {
        const props = parent.properties ?? {};
        if ("dataNoGlossary" in props || "data-no-glossary" in props) return;
      }

      const text = node.value;
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      let lastIndex = 0;
      const newNodes: RootContent[] = [];

      while ((match = regex.exec(text)) !== null) {
        const matchedText = match[1];
        const entry = resolve(matchedText);
        if (!entry) continue;
        if (firstOccurrenceOnly && seenTerms.has(entry.term)) continue;

        if (match.index > lastIndex) {
          newNodes.push({
            type: "text",
            value: text.slice(lastIndex, match.index),
          });
        }

        const el = renderPopover
          ? renderPopover(entry, matchedText)
          : defaultRenderPopover(entry, matchedText, { placement, classNames });

        newNodes.push(el);
        seenTerms.add(entry.term);
        lastIndex = regex.lastIndex;
      }

      if (newNodes.length > 0) {
        if (lastIndex < text.length) {
          newNodes.push({ type: "text", value: text.slice(lastIndex) });
        }
        replacements.push({ parent, index, nodes: newNodes });
      }
    });

    // Check full ancestor chain for nested skipped tags (e.g. <strong> inside <a> or <h2>)
    const skippedTextNodes = new Set<Text>();
    const stack: Parent[] = [];
    function markSkipped(node: Root | RootContent): void {
      if (node.type === "text") {
        if (hasSkipAncestor(stack, skipTags)) skippedTextNodes.add(node);
        return;
      }
      if ("children" in node && Array.isArray(node.children)) {
        stack.push(node as Parent);
        for (const child of node.children) {
          markSkipped(child as RootContent);
        }
        stack.pop();
      }
    }
    markSkipped(tree);

    // Apply replacements in reverse order so sibling indices stay valid
    for (let i = replacements.length - 1; i >= 0; i--) {
      const { parent, index, nodes } = replacements[i];
      const original = parent.children[index];
      if (original?.type === "text" && skippedTextNodes.has(original)) continue;
      parent.children.splice(index, 1, ...(nodes as Parent["children"]));
    }
  };
}
