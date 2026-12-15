import type { Element } from "hast";

export interface GlossaryEntry {
  term: string;
  definition: string;
  url?: string;
  aliases?: string[];
  caseSensitive?: boolean;
}

export type GlossaryInputEntry =
  | string
  | {
      definition: string;
      url?: string;
      aliases?: string[];
      caseSensitive?: boolean;
    };

export type GlossaryMap = Record<string, GlossaryEntry>;

export interface GlossarySource {
  name: string;
  load(terms?: string[]): Promise<GlossaryMap>;
}

export interface GlossaryClassNames {
  term?: string;
  popover?: string;
  link?: string;
}

export interface RehypeGlossaryOptions {
  /** Priority-ordered glossary sources; earlier sources override later ones. */
  sources: GlossarySource[];
  /** Only wrap the first occurrence of each canonical term per document. Defaults to true. */
  firstOccurrenceOnly?: boolean;
  /** Default popover placement. Defaults to "top". */
  placement?: "top" | "bottom";
  /** Tag names whose subtrees should never be annotated. */
  skipTags?: string[];
  /** Custom CSS class names for generated elements. */
  classNames?: GlossaryClassNames;
  /** Custom HAST builder for full control over rendered markup. */
  renderPopover?: (entry: GlossaryEntry, matchedText: string) => Element;
}
