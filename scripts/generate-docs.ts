/**
 * generate-docs.ts - Generate the VitePress source site from the registry.
 *
 * Run with: bun scripts/generate-docs.ts
 *
 * Source of truth is src/core/manifest.ts: every page, count, link, and sidebar
 * entry is derived from MANIFEST. Category labels come from the shared map in
 * src/composables/categories.ts. The only static data here is presentation
 * (copy, config shape, and CSS).
 */

import { copyFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import { LOADERS, MANIFEST, type AlgorithmMeta } from "../src/core/manifest.ts";
import { CATEGORY_LABELS } from "../src/composables/categories.ts";
import type { AlgorithmEducation } from "../src/types/algo.ts";
import { renderRssFeed } from "./content/rss.ts";

const SITE_NAME = "Algorithm Visualizer";
const SITE_ORIGIN = "https://richie-rich90454.github.io";
const REPO_BASE = "/algorithm-visualizing";
const DOCS_BASE = `${REPO_BASE}/docs/`;
const DOCS_BASE_URL = `${SITE_ORIGIN}${DOCS_BASE}`;
const VISUALIZER_URL = `${SITE_ORIGIN}${REPO_BASE}/`;
const GITHUB_URL = "https://github.com/richie-rich90454/algorithm-visualizing";
const OG_IMAGE_URL = `${DOCS_BASE_URL}og-image.png`;
const DEEP_LINK_PARAM = "algo";

const ROOT = path.resolve(import.meta.dir, "..");
const DOCS_DIR = path.join(ROOT, "docs");
const LOAD_CONCURRENCY = 32;

/** Canonical category order comes from the app's shared label map. */
const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS);

type HeadTag = [string, Record<string, string>, string?];

interface EducationSection {
    title: string;
    key: keyof AlgorithmEducation;
    kind: "text" | "list";
}

const EDUCATION_SECTIONS: EducationSection[] = [
    { title: "Intuition", key: "intuition", kind: "text" },
    { title: "Invariants", key: "invariants", kind: "list" },
    { title: "Correctness", key: "correctness", kind: "text" },
    { title: "Complexity Rationale", key: "complexityRationale", kind: "text" },
    { title: "Uses", key: "uses", kind: "list" },
    { title: "References", key: "references", kind: "list" },
    { title: "Worked Example", key: "workedExample", kind: "text" },
];

/* ------------------------------------------------------------------ */
/* Presentation assets                                                 */
/* ------------------------------------------------------------------ */

const THEME_INDEX = `import DefaultTheme from "vitepress/theme";

import "./fonts.css";
import "./style.css";

export default {
    extends: DefaultTheme,
};
`;

const FONTS_CSS = `@font-face {
    font-family: "Noto Sans";
    font-style: normal;
    font-weight: 400;
    font-display: swap;
    src: url("/fonts/notosans-regular.woff2") format("woff2");
}

@font-face {
    font-family: "Noto Sans";
    font-style: normal;
    font-weight: 500;
    font-display: swap;
    src: url("/fonts/notosans-500.woff2") format("woff2");
}

@font-face {
    font-family: "Noto Sans";
    font-style: normal;
    font-weight: 600;
    font-display: swap;
    src: url("/fonts/notosans-600.woff2") format("woff2");
}
`;

/**
 * Design tokens mirror src/styles/global.css. They are defined locally rather
 * than imported because the app stylesheet sets `overflow: hidden` and a
 * full-viewport #app layout that would break VitePress.
 */
const STYLE_CSS = `/* App design tokens (flat, no gradients or shadows). */
:root {
    --color-bg-canvas: #ffffff;
    --color-bg-sidebar: #f9fafb;
    --color-bg-controls: #ffffff;
    --color-bg-description: #f9fafb;
    --color-border-panel: #e5e7eb;
    --color-text-primary: #111827;
    --color-text-secondary: #6b7280;

    --state-idle-bg: #f3f4f6;
    --state-idle-border: #d1d5db;
    --state-active-bg: #3b82f6;
    --state-active-border: #2563eb;
    --state-active-text: #ffffff;
    --state-sorted-bg: #10b981;
    --state-comparing-bg: #fcd34d;
}

.dark {
    --color-bg-canvas: #0f172a;
    --color-bg-sidebar: #111827;
    --color-bg-controls: #1f2937;
    --color-bg-description: #111827;
    --color-border-panel: #374151;
    --color-text-primary: #f3f4f6;
    --color-text-secondary: #9ca3af;

    --state-idle-bg: #374151;
    --state-idle-border: #6b7280;
    --state-active-bg: #60a5fa;
    --state-active-border: #93c5fd;
    --state-active-text: #0f172a;
    --state-sorted-bg: #10b981;
    --state-comparing-bg: #f59e0b;
}

/* Map VitePress functional variables onto the app tokens. */
:root {
    --vp-c-bg: var(--color-bg-canvas);
    --vp-c-bg-alt: var(--color-bg-sidebar);
    --vp-c-bg-elv: var(--color-bg-controls);
    --vp-c-bg-soft: var(--color-bg-description);

    --vp-c-border: var(--color-border-panel);
    --vp-c-divider: var(--color-border-panel);
    --vp-c-gutter: var(--color-border-panel);

    --vp-c-text-1: var(--color-text-primary);
    --vp-c-text-2: var(--color-text-secondary);
    --vp-c-text-3: var(--color-text-secondary);

    --vp-c-brand-1: var(--state-active-border);
    --vp-c-brand-2: var(--state-active-bg);
    --vp-c-brand-3: var(--state-active-border);
    --vp-c-brand: var(--state-active-border);
    --vp-c-brand-soft: var(--state-idle-bg);

    --vp-c-tip-1: var(--state-sorted-bg);
    --vp-c-tip-soft: var(--state-idle-bg);
    --vp-c-warning-1: var(--state-comparing-bg);
    --vp-c-warning-soft: var(--state-idle-bg);

    --vp-font-family-base: "Noto Sans", sans-serif;
    --vp-font-family-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

    --vp-code-bg: var(--state-idle-bg);
    --vp-code-color: var(--state-active-border);
    --vp-code-link-color: var(--state-active-border);
    --vp-code-block-color: var(--color-text-primary);
    --vp-code-block-bg: var(--color-bg-description);
    --vp-code-block-divider-color: var(--color-border-panel);
    --vp-code-line-number-color: var(--color-text-secondary);
    --vp-code-copy-code-bg: var(--color-bg-sidebar);
    --vp-code-copy-code-hover-bg: var(--color-bg-canvas);

    --vp-sidebar-bg-color: var(--color-bg-sidebar);
    --vp-nav-bg-color: var(--color-bg-canvas);
    --vp-local-search-bg: var(--color-bg-canvas);
    --vp-local-search-result-bg: var(--color-bg-canvas);
    --vp-local-search-result-selected-bg: var(--color-bg-sidebar);
    --vp-local-search-result-selected-border: var(--state-active-border);

    --vp-shadow-1: none;
    --vp-shadow-2: none;
    --vp-shadow-3: none;
    --vp-shadow-4: none;
    --vp-shadow-5: none;

    --vp-layout-max-width: 1280px;

    --vp-c-default-soft: var(--state-idle-bg);
    --vp-c-note-soft: var(--state-idle-bg);
    --vp-c-success-soft: var(--state-idle-bg);
    --vp-c-important-soft: var(--state-idle-bg);
    --vp-c-danger-soft: var(--state-idle-bg);
    --vp-c-caution-soft: var(--state-idle-bg);
}

html {
    font-size: 14px;
}

/* Flat surfaces: 1px borders, 4px radii, no shadows or gradients. */
.vp-doc pre,
.vp-doc code,
.vp-doc table,
.custom-block,
.VPButton,
.VPSidebarItem,
.search-dialog,
.VPBadge,
.vp-doc a.cta {
    border-radius: 4px;
}

.vp-doc {
    line-height: 1.6;
}

.vp-doc table {
    border: 1px solid var(--color-border-panel);
    border-collapse: collapse;
}

.vp-doc th,
.vp-doc td {
    border: 1px solid var(--color-border-panel);
    padding: 8px 12px;
}

.vp-doc th {
    background: var(--color-bg-sidebar);
    color: var(--color-text-primary);
    font-weight: 600;
}

.vp-doc a {
    color: var(--state-active-border);
    text-decoration: none;
}

.vp-doc a:hover {
    text-decoration: underline;
}

.vp-doc a.cta {
    display: inline-block;
    padding: 8px 16px;
    border: 1px solid var(--state-active-border);
    font-weight: 500;
}

.vp-doc a.cta:hover {
    background: var(--color-bg-sidebar);
    text-decoration: none;
}

.vp-doc blockquote {
    border-left: 3px solid var(--state-active-border);
    background: var(--color-bg-description);
    padding: 8px 16px;
}
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Escape markdown syntax in prose and link labels. */
function mdText(value: string): string {
    return value
        .replace(/\\/g, "\\\\")
        .replace(/`/g, "\\`")
        .replace(/\*/g, "\\*")
        .replace(/_/g, "\\_")
        .replace(/\[/g, "\\[")
        .replace(/\]/g, "\\]")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

/** Escape JSON-LD for a raw-text <script> block without breaking the JSON. */
function jsonLd(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026");
}

function truncate(text: string, max: number): string {
    return text.length <= max ? text : `${text.slice(0, max - 3).trimEnd()}...`;
}

function categoryLabel(id: string): string {
    return (
        CATEGORY_LABELS[id as keyof typeof CATEGORY_LABELS] ??
        id.replace(/-/g, " ").replace(/\b\w/g, (character) => character.toUpperCase())
    );
}

function groupByCategory(items: AlgorithmMeta[]): Map<string, AlgorithmMeta[]> {
    const groups = new Map<string, AlgorithmMeta[]>();
    for (const item of items) {
        const list = groups.get(item.category) ?? [];
        list.push(item);
        groups.set(item.category, list);
    }
    for (const list of groups.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return groups;
}

function orderedCategories(groups: Map<string, AlgorithmMeta[]>): [string, AlgorithmMeta[]][] {
    const ids = [...groups.keys()];
    ids.sort((a, b) => {
        const ia = CATEGORY_ORDER.indexOf(a);
        const ib = CATEGORY_ORDER.indexOf(b);
        if (ia === -1 && ib === -1) return a.localeCompare(b);
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
    });
    return ids.map((id) => [id, groups.get(id) as AlgorithmMeta[]]);
}

function sectionHasContent(education: AlgorithmEducation, section: EducationSection): boolean {
    const value = education[section.key];
    return Array.isArray(value) ? value.length > 0 : typeof value === "string" && value.length > 0;
}

/** Keep only typed, non-empty values so partial education objects render cleanly. */
function normalizeEducation(value: unknown): AlgorithmEducation | null {
    if (!value || typeof value !== "object") return null;
    const raw = value as Record<string, unknown>;
    const text = (key: string): string => {
        const candidate = raw[key];
        return typeof candidate === "string" ? candidate.trim() : "";
    };
    const list = (key: string): string[] => {
        const candidate = raw[key];
        return Array.isArray(candidate)
            ? candidate.filter(
                  (item): item is string => typeof item === "string" && item.trim().length > 0,
              )
            : [];
    };
    const education: AlgorithmEducation = {
        intuition: text("intuition"),
        invariants: list("invariants"),
        correctness: text("correctness"),
        complexityRationale: text("complexityRationale"),
        uses: list("uses"),
        references: list("references"),
        workedExample: text("workedExample"),
    };
    return EDUCATION_SECTIONS.some((section) => sectionHasContent(education, section))
        ? education
        : null;
}

function fence(lang: string, lines: string[]): string {
    return `~~~~${lang}\n${lines.join("\n")}\n~~~~`;
}

function frontmatter(title: string, description: string, head: HeadTag[]): string {
    return (
        `---\n` +
        `title: ${JSON.stringify(title)}\n` +
        `description: ${JSON.stringify(description)}\n` +
        `head: ${JSON.stringify(head)}\n` +
        `---\n\n`
    );
}

function educationArticleBody(education: AlgorithmEducation): string {
    const parts: string[] = [];
    for (const section of EDUCATION_SECTIONS) {
        if (!sectionHasContent(education, section)) continue;
        const value = education[section.key];
        parts.push(`${section.title}: ${Array.isArray(value) ? value.join("; ") : value}`);
    }
    return parts.join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Page renderers                                                      */
/* ------------------------------------------------------------------ */

function pageHead(
    title: string,
    description: string,
    ogType: string,
    structuredData: unknown,
    image?: string,
): HeadTag[] {
    return [
        ["meta", { name: "description", content: description }],
        ["meta", { property: "og:type", content: ogType }],
        ["meta", { property: "og:site_name", content: SITE_NAME }],
        ["meta", { property: "og:locale", content: "en_US" }],
        ["meta", { property: "og:title", content: title }],
        ["meta", { property: "og:description", content: description }],
        ["meta", { property: "og:url", content: DOCS_BASE_URL }],
        ...(image
            ? ([
                  ["meta", { property: "og:image", content: image }],
                  ["meta", { name: "twitter:image", content: image }],
              ] satisfies HeadTag[])
            : []),
        ["meta", { name: "twitter:card", content: "summary_large_image" }],
        ["meta", { name: "twitter:title", content: title }],
        ["meta", { name: "twitter:description", content: description }],
        ["meta", { name: "twitter:url", content: DOCS_BASE_URL }],
        ["script", { type: "application/ld+json" }, jsonLd(structuredData)],
    ];
}

function renderLanding(categories: [string, AlgorithmMeta[]][], total: number): string {
    const title = `${SITE_NAME} - Interactive Algorithms Reference`;
    const description = truncate(
        `A free reference of ${total} algorithms across ${categories.length} categories, with pseudocode, complexity analysis, and interactive visualizations.`,
        160,
    );
    const structuredData = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: SITE_NAME,
        url: DOCS_BASE_URL,
        description,
        inLanguage: "en-US",
    };
    const categoryLinks = categories
        .map(
            ([id, items]) =>
                `- [${mdText(categoryLabel(id))}](/categories/${id}/) - ${items.length} ${items.length === 1 ? "algorithm" : "algorithms"}`,
        )
        .join("\n");
    const index = categories
        .map(([id, items]) => {
            const links = items
                .map((item) => `- [${mdText(item.name)}](/algorithms/${item.id}/)`)
                .join("\n");
            return `### ${mdText(categoryLabel(id))}\n\n${links}`;
        })
        .join("\n\n");
    const body =
        `# ${SITE_NAME}\n\n` +
        `A free, offline-capable reference of ${total} algorithms across ${categories.length} categories. ` +
        `Read the pseudocode and complexity, then open any algorithm in the interactive visualizer.\n\n` +
        `<a class="cta" href="${VISUALIZER_URL}">Open the interactive visualizer</a>\n\n` +
        `## Categories\n\n${categoryLinks}\n\n` +
        `## Algorithm index\n\n${index}\n`;
    return (
        frontmatter(title, description, pageHead(title, description, "website", structuredData)) +
        body
    );
}

function renderCategoryPage(id: string, items: AlgorithmMeta[]): string {
    const label = categoryLabel(id);
    const title = `${label} Algorithms - ${SITE_NAME}`;
    const description = truncate(
        `${label} algorithms: ${items.length} visualizable algorithms with pseudocode, complexity analysis, and interactive step-by-step demonstrations.`,
        160,
    );
    const structuredData = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `${label} Algorithms`,
        description,
        url: `${DOCS_BASE_URL}categories/${id}/`,
        inLanguage: "en-US",
        numberOfItems: items.length,
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: DOCS_BASE_URL },
    };
    const list = items
        .map(
            (item) =>
                `- [${mdText(item.name)}](/algorithms/${item.id}/) - Time \`${item.complexity.time}\`, Space \`${item.complexity.space}\``,
        )
        .join("\n");
    const body =
        `# ${mdText(label)}\n\n` +
        `${items.length} ${items.length === 1 ? "algorithm" : "algorithms"} in this category, each with pseudocode, ` +
        `complexity, and a replayable visualization. See [all categories](/).\n\n` +
        `## Algorithms\n\n${list}\n`;
    return (
        frontmatter(
            title,
            description,
            pageHead(
                title,
                description,
                "website",
                structuredData,
                `${DOCS_BASE_URL}media/og-categories/${id}.png`,
            ),
        ) + body
    );
}

function renderPseudocode(lines: string[] | undefined): string {
    if (!lines || lines.length === 0) {
        return "_Pseudocode is not yet available for this algorithm._\n";
    }
    const width = String(lines.length).length;
    return (
        fence(
            "text",
            lines.map((line, index) => `${String(index + 1).padStart(width, " ")}  ${line}`),
        ) + "\n"
    );
}

function renderDefaultInput(input: unknown): string {
    let text: string;
    try {
        text = JSON.stringify(input, null, 2) ?? "(none)";
    } catch {
        text = String(input);
    }
    return `${fence("json", text.split("\n"))}\n`;
}

function renderEducation(education: AlgorithmEducation | undefined): string {
    if (!education) return "";
    const blocks: string[] = [];
    for (const section of EDUCATION_SECTIONS) {
        if (!sectionHasContent(education, section)) continue;
        const value = education[section.key];
        let content: string;
        if (section.kind === "list") {
            content = (value as string[]).map((item) => `- ${mdText(item)}`).join("\n");
        } else if (section.key === "workedExample") {
            content = fence("text", String(value).split("\n"));
        } else {
            content = String(value)
                .split(/\n\s*\n/)
                .map((paragraph) => mdText(paragraph.trim()))
                .join("\n\n");
        }
        blocks.push(`## ${section.title}\n\n${content}`);
    }
    return blocks.length > 0 ? `${blocks.join("\n\n")}\n` : "";
}

function renderAlgorithmPage(
    meta: AlgorithmMeta,
    pseudocode: string[] | undefined,
    education: AlgorithmEducation | undefined,
    defaultInput: unknown,
): string {
    const label = categoryLabel(meta.category);
    const title = `${meta.name} - ${SITE_NAME}`;
    const description = truncate(
        `${meta.name} - ${label}: pseudocode, ${meta.complexity.time} time and ${meta.complexity.space} space complexity, with an interactive step-by-step visualization.`,
        160,
    );
    const url = `${DOCS_BASE_URL}algorithms/${meta.id}/`;
    const structuredData: Record<string, unknown> = {
        "@context": "https://schema.org",
        "@type": "TechArticle",
        name: meta.name,
        headline: meta.name,
        description,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        inLanguage: "en-US",
        about: { "@type": "Thing", name: label },
        isPartOf: { "@type": "WebSite", name: SITE_NAME, url: DOCS_BASE_URL },
        additionalProperty: [
            { "@type": "PropertyValue", name: "Time complexity", value: meta.complexity.time },
            { "@type": "PropertyValue", name: "Space complexity", value: meta.complexity.space },
        ],
    };
    if (education) {
        if (education.intuition) structuredData.abstract = education.intuition;
        structuredData.articleBody = educationArticleBody(education);
        if (education.uses.length > 0) structuredData.keywords = education.uses.join(", ");
        if (education.references.length > 0) {
            structuredData.citation = education.references.map((reference) => ({
                "@type": "CreativeWork",
                name: reference,
            }));
        }
    }
    const visualizerHref = `${VISUALIZER_URL}?${DEEP_LINK_PARAM}=${encodeURIComponent(meta.id)}`;
    const body =
        `# ${mdText(meta.name)}\n\n` +
        `Category: [${mdText(label)}](/categories/${meta.category}/)\n\n` +
        `| Metric | Complexity |\n| --- | --- |\n` +
        `| Time complexity | \`${meta.complexity.time}\` |\n` +
        `| Space complexity | \`${meta.complexity.space}\` |\n\n` +
        `<a class="cta" href="${visualizerHref}">Open in the interactive visualizer</a>\n\n` +
        `## Pseudocode\n\n${renderPseudocode(pseudocode)}\n` +
        `## Default input\n\n${renderDefaultInput(defaultInput)}\n` +
        renderEducation(education);
    return (
        frontmatter(title, description, pageHead(title, description, "article", structuredData)) +
        body
    );
}

/* ------------------------------------------------------------------ */
/* Config generation                                                   */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Curated learning paths and articles                                 */
/* ------------------------------------------------------------------ */

interface LearningPath {
    slug: string;
    title: string;
    summary: string;
    intro: string;
    steps: { heading: string; text: string; algorithms: string[] }[];
}

const LEARNING_PATHS: LearningPath[] = [
    {
        slug: "sorting",
        title: "Sorting in 10 minutes",
        summary:
            "From bubble sort to radix sort: what each one does differently and when it matters.",
        intro: "Sorting is the best first stop in this catalog: every algorithm solves the same problem, so the differences you see on screen are purely about strategy. Open each one, step through it, and watch where the work goes.",
        steps: [
            {
                heading: "Start with the simple comparisons",
                text: "Bubble, insertion, and selection sort are all quadratic, but they move data in very different ways. Bubble sort swaps neighbors, insertion sort shifts a growing sorted prefix, and selection sort finds the minimum and places it once.",
                algorithms: ["bubble-sort", "insertion-sort", "selection-sort"],
            },
            {
                heading: "Meet divide and conquer",
                text: "Merge sort splits until the pieces are trivial, then merges sorted runs. Quick sort partitions first and recurses. Watch how the frame captions change from splitting to combining.",
                algorithms: ["merge-sort-top-down", "quick-sort-lomuto", "quick-sort-hoare"],
            },
            {
                heading: "Use a heap",
                text: "Heap sort turns the array into a binary heap and repeatedly extracts the maximum. It is the first algorithm here whose interesting work happens in a tree-shaped structure.",
                algorithms: ["heap-sort", "binary-heap"],
            },
            {
                heading: "Break the comparison barrier",
                text: "Counting sort and radix sort do not compare elements at all. They exploit the structure of the keys, which is why they can beat the n log n comparison bound.",
                algorithms: ["counting-sort", "radix-sort-lsd"],
            },
        ],
    },
    {
        slug: "graphs",
        title: "Graph algorithms from zero",
        summary: "Traversal, shortest paths, minimum spanning trees, and topological order.",
        intro: "Graphs show up everywhere: maps, dependencies, networks, and state spaces. These algorithms build on each other, so follow the order and keep a graph on screen while you read.",
        steps: [
            {
                heading: "Traverse first",
                text: "Breadth-first search explores in rings; depth-first search dives and backtracks. Every later algorithm is a variation on one of these two shapes.",
                algorithms: ["bfs", "dfs-recursive", "dfs-iterative"],
            },
            {
                heading: "Order the work",
                text: "Topological sort only makes sense on a DAG. Kahn's algorithm peels off zero-degree nodes; the DFS version finishes nodes in reverse postorder.",
                algorithms: ["topological-sort-kahn", "topological-sort-dfs"],
            },
            {
                heading: "Find the cheapest routes",
                text: "Dijkstra assumes non-negative weights, Bellman-Ford tolerates negative edges and detects cycles, Floyd-Warshall gives all pairs, and A* adds a heuristic.",
                algorithms: ["dijkstra-heap", "bellman-ford", "floyd-warshall", "a-star"],
            },
            {
                heading: "Connect everything",
                text: "Kruskal sorts edges and grows a forest with union-find, while Prim grows one tree from a start node with a priority queue.",
                algorithms: ["kruskal", "prim-heap"],
            },
        ],
    },
    {
        slug: "dynamic-programming",
        title: "Dynamic programming intuition",
        summary: "Memoization, tabulation, and the classic problems that teach both.",
        intro: "Dynamic programming is recursion plus memory. The catalog has hundreds of DP modules; these six teach the pattern that the rest reuse.",
        steps: [
            {
                heading: "Overlapping subproblems",
                text: "Fibonacci is the smallest example: naive recursion recomputes the same values. Watch the frame buffer grow, then compare with fast doubling.",
                algorithms: ["fibonacci-fast-doubling"],
            },
            {
                heading: "Two strings, one table",
                text: "Longest common subsequence and edit distance both fill a grid where each cell depends on its neighbors. The difference is the recurrence, not the shape.",
                algorithms: ["lcs", "edit-distance"],
            },
            {
                heading: "Sequences and choices",
                text: "Longest increasing subsequence and knapsack show the two common state designs: a state per position, and a state per budget.",
                algorithms: ["lis", "knapsack-01", "coin-change-min-coins"],
            },
            {
                heading: "When the table needs structure",
                text: "Segment trees answer range queries over DP values. Once the plain table is clear, this is the next step.",
                algorithms: ["segment-tree-iterative"],
            },
        ],
    },
];

const BLOG_POSTS: { slug: string; title: string; date: string; summary: string; body: string }[] = [
    {
        slug: "testing-3000-algorithms",
        title: "How thousands of tests keep a 3,151-algorithm catalog honest",
        date: "2026-12-08",
        summary: "Every module ships with its own test. Here is what those tests actually check.",
        body: [
            "A catalog this large has one obvious failure mode: a module that looks right, renders something, and is quietly wrong. The defense is a companion test beside every module, and the tests check three things.",
            "First, frame shape. Each yielded frame must use a layout that matches its entity types, with finite coordinates and no NaN or Infinity positions. A renderer should never have to defend against a broken frame.",
            "Second, termination. Generators are drained with a cap. An algorithm that loops forever fails the test instead of hanging the suite.",
            "Third, correctness against a brute-force or property check where one exists. Sorting outputs are compared with a reference sort, graph results with a small exhaustive search, and numeric routines with known identities.",
            "On top of the per-module tests, a generated manifest test compares every metadata entry with the live module. That catches the drift that happens when a module is renamed or edited without regenerating the manifest.",
            "The lesson is not that tests make the catalog perfect. It is that the cost of adding a wrong algorithm stays high, which is what keeps a large catalog worth trusting.",
        ].join("\n\n"),
    },
    {
        slug: "generators-not-animations",
        title: "Why every algorithm is a generator, not an animation",
        date: "2026-12-08",
        summary: "Deterministic frames make playback, sharing, and comparison fall out for free.",
        body: [
            "Most visualizers animate directly: a timer mutates the canvas. That design makes stepping backward, sharing a specific moment, and comparing two runs hard, because the only state that exists is the current pixel.",
            "Here each algorithm is a generator that yields a VisualFrame. A StepEngine drains the generator into a buffer once, then playback is just a pointer moving over that buffer. Stepping back is decrementing an index.",
            "Once frames are data, three features become cheap. Deep links encode the algorithm and step. Compare mode pairs two buffers and advances both pointers. Code export reads the same metadata the canvas uses.",
            "The tradeoff is memory: the whole run is materialized. In practice a frame is small, and the cap enforced by the engine keeps pathological runs from exhausting it.",
            "The design rule generalizes: if the interesting output is data, make the algorithm produce data, and let every consumer (canvas, URL, tests, export) read it.",
        ].join("\n\n"),
    },
    {
        slug: "seven-renderers-one-canvas",
        title: "Designing seven renderers for one canvas",
        date: "2026-12-08",
        summary:
            "Arrays, grids, trees, graphs, text, matrices, and point clouds share one frame contract.",
        body: [
            "A single canvas has to draw a bubble sort, a quadtree, a finite automaton, and a point cloud. The frame contract is what makes that tractable: each frame declares a layout, entities, edges, labels, and overlays in plain data.",
            "Layout engines are the first half. They turn a logical structure into positions: an array into a row, a tree into levels, a graph into a force-directed or layered arrangement. Renderers are the second half, and they only know how to paint primitives.",
            "The split pays off in tests. A layout can be tested without a browser by asserting positions and bounds, and a renderer can be tested against a synthetic frame. The tree layout and label fitting have unit tests for exactly this reason.",
            "The cost is an extra indirection. When a new algorithm needs a new shape, you extend the contract instead of hacking a renderer. That is the right trade for a catalog this broad.",
        ].join("\n\n"),
    },
];

/* ------------------------------------------------------------------ */
/* Guides                                                              */
/* ------------------------------------------------------------------ */

/** Source lines for the minimal hand-written frame shown in the guide. */
const VISUAL_FRAME_EXAMPLE = [
    'import type { VisualEntity, VisualFrame } from "./types/visual";',
    "",
    "const entities: VisualEntity[] = [5, 2, 8].map((value, index) => ({",
    "    id: `bar-${index}`,   // stable id: never changes between frames",
    '    type: "bar",          // one of node | edge | cell | bar | character',
    "    label: String(value), // text drawn on the shape",
    "    value,                // kept for tooltips and hit-testing",
    '    state: "idle",        // resolves to a color in the palette',
    "    x: 24 + index * 64,   // logical CSS pixels; top-left for bars",
    "    y: 40,",
    "    width: 48,",
    "    height: value * 10,",
    "    metadata: { index },  // algorithm-specific flags",
    "}));",
    "",
    "const frame: VisualFrame = {",
    "    stepNumber: 0,",
    "    entities,",
    "    edges: [], // array layouts draw no edges",
    '    description: "Initial array; nothing has been compared yet.",',
    "    codeLineNumber: 0, // optional: pseudocode line to highlight",
    '    layout: "array",',
    "    meta: { comparisons: 0, swaps: 0 }, // MetaValues: scalars, arrays, or objects",
    "};",
];

const visualFrameGuideBody = [
    "Every algorithm in this catalog is a generator that yields `VisualFrame` objects. One frame is a complete description of a single moment: every drawable shape, every connection between shapes, a caption, and any statistics worth reporting. The step engine drains the generator once into a buffer, and playback is just a pointer moving over that buffer, which is why stepping backward is instant and deterministic.",
    "Each frame declares a `layout`: one of `array`, `grid`, `tree`, `graph`, `text`, `matrix`, or `point`. The layout engine reads that field and positions the frame's entities before anything is drawn - an array becomes a row, a tree becomes levels, a graph gets a force-directed or layered arrangement. Renderers stay dumb on purpose: they paint shapes at the coordinates they are given, which is what lets one canvas serve sorting, DP tables, and graphs alike.",
    "`entities` is the list of drawable objects. Every entity carries a stable `id` (it must not change between frames, so the renderer can follow a shape as it moves), a `type` from the set `node`, `edge`, `cell`, `bar`, `character`, a short `label`, the underlying `value` for tooltips, an `EntityState` such as `comparing`, `swapped`, or `sorted` that resolves to a palette color, and its geometry: `x`, `y`, `width`, and `height` in logical CSS pixels. Coordinates are the top-left corner for bars and cells, and the circle center for nodes.",
    "`edges` connects entities. An edge has a `sourceId` and a `targetId` that must match two entity `id` values present in the same frame; the renderer silently skips an edge whose endpoints are missing. Set `directed` to draw an arrowhead at the target end, and `label` to print a weight near the midpoint.",
    "Two metadata fields carry the rest. Per entity, `metadata` holds algorithm-specific flags such as `row`, `col`, `parentId`, or `depth`. Per frame, `meta` holds the statistics the side panels read: comparison and swap counters, distances, or whole matrices. Values are `MetaValue`s - a `MetaValue` is a number, string, boolean, or null, an array of `MetaValue`s, or an object mapping string keys to `MetaValue`s - so nested structures such as a DP table fit without extra types.",
    "Here is a minimal hand-written frame: the first step of a three-element bubble sort.",
    fence("ts", VISUAL_FRAME_EXAMPLE),
    "The full contract lives in [`src/types/visual.ts`](https://github.com/richie-rich90454/algorithm-visualizing/blob/main/src/types/visual.ts), including the complete `EntityState` list. To see frames being produced in practice, read any module under `src/core/algo/`, for example [`sort/bubble-sort.ts`](https://github.com/richie-rich90454/algorithm-visualizing/blob/main/src/core/algo/sort/bubble-sort.ts).",
].join("\n\n");

const GUIDES: { slug: string; title: string; summary: string; body: string }[] = [
    {
        slug: "visual-frame",
        title: "The VisualFrame contract",
        summary:
            "The data shape every algorithm yields and every renderer draws: layouts, entities, edges, and metadata.",
        body: visualFrameGuideBody,
    },
];

/** @returns Links to algorithm pages for a learning step. */
function algorithmList(ids: string[]): string {
    const byId = new Map(MANIFEST.map((meta) => [meta.id, meta]));
    return ids
        .map((id) => {
            const meta = byId.get(id);
            return meta
                ? `- [${mdText(meta.name)}](/algorithms/${id}/) - ${meta.complexity.time} time`
                : "";
        })
        .filter(Boolean)
        .join("\n");
}

/** @returns Every algorithm id referenced by the curated content. */
function curatedAlgorithmIds(): string[] {
    return [...LEARNING_PATHS.flatMap((path) => path.steps.flatMap((step) => step.algorithms))];
}

function renderLearningIndex(): string {
    const cards = LEARNING_PATHS.map(
        (path) => `## [${path.title}](/learn/${path.slug}/)\n\n${path.summary}\n`,
    ).join("\n");
    return (
        frontmatter("Learning paths", "Guided routes through the algorithm catalog.", []) +
        `# Learning paths\n\n${cards}`
    );
}

function renderLearningPath(path: LearningPath): string {
    const steps = path.steps
        .map((step) => `## ${step.heading}\n\n${step.text}\n\n${algorithmList(step.algorithms)}\n`)
        .join("\n");
    return (
        frontmatter(path.title, path.summary, []) +
        `# ${path.title}\n\n${path.intro}\n\n${steps}\n` +
        `Back to [all learning paths](/learn/), or open the [live visualizer](${VISUALIZER_URL}).\n`
    );
}

function renderBlogIndex(): string {
    const posts = BLOG_POSTS.map(
        (post) => `## [${post.title}](/blog/${post.slug}/)\n\n${post.date} - ${post.summary}\n`,
    ).join("\n");
    return (
        frontmatter("Articles", "Design and engineering notes from the project.", []) +
        `# Articles\n\n${posts}`
    );
}

function renderBlogPost(post: (typeof BLOG_POSTS)[number]): string {
    return (
        frontmatter(post.title, post.summary, []) +
        `# ${post.title}\n\n${post.date}\n\n${post.body}\n\n` +
        `[Back to all articles](/blog/)\n`
    );
}

function renderGuideIndex(): string {
    const cards = GUIDES.map(
        (guide) => `## [${guide.title}](/guides/${guide.slug}/)\n\n${guide.summary}\n`,
    ).join("\n");
    return (
        frontmatter("Guides", "Reference pages about the engine's data model.", []) +
        `# Guides\n\n${cards}`
    );
}

function renderGuide(guide: (typeof GUIDES)[number]): string {
    return (
        frontmatter(guide.title, guide.summary, []) +
        `# ${guide.title}\n\n${guide.body}\n\n` +
        `[Back to all guides](/guides/)\n`
    );
}

/** @returns A plain-text map of the site for AI assistants (the llms.txt convention). */
function renderLlmsTxt(categories: [string, AlgorithmMeta[]][]): string {
    const learning = LEARNING_PATHS.map(
        (path) => `- [${path.title}](${DOCS_BASE_URL}learn/${path.slug}/): ${path.summary}`,
    ).join("\n");
    const articles = BLOG_POSTS.map(
        (post) => `- [${post.title}](${DOCS_BASE_URL}blog/${post.slug}/): ${post.summary}`,
    ).join("\n");
    const guides = GUIDES.map(
        (guide) => `- [${guide.title}](${DOCS_BASE_URL}guides/${guide.slug}/): ${guide.summary}`,
    ).join("\n");
    const categoryLines = categories
        .map(
            ([id, items]) =>
                `- [${categoryLabel(id)}](${DOCS_BASE_URL}categories/${id}/): ${items.length} algorithms`,
        )
        .join("\n");
    return `# Algorithm Visualization Engine

> A free, offline-capable interactive visualizer for ${MANIFEST.length} algorithms across ${categories.length} computer science categories, with step-by-step frames, pseudocode, and structured writeups.

The live app is at ${VISUALIZER_URL} and the source is at ${GITHUB_URL}.
Every algorithm has a documentation page at ${DOCS_BASE_URL}algorithms/<id>/ with its
complexity, pseudocode, description, education writeup, and default input.

## Learning paths

${learning}

## Articles

${articles}

## Guides

${guides}

## Categories

${categoryLines}
`;
}

/** Escape the five XML entities so generated feed content is always valid. */
function escapeXml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function renderSitemap(routes: Set<string>, files: Map<string, string>): string {
    // Keep the live app entry from the former sitemap alongside every docs page.
    const urls = [VISUALIZER_URL];
    for (const route of [...routes].sort()) {
        const relative = route.slice(1);
        if (!files.has(`${relative}index.md`)) {
            throw new Error(`Sitemap route has no generated page: ${route}`);
        }
        urls.push(new URL(relative, DOCS_BASE_URL).href);
    }

    const entries = urls.map((url) => `    <url><loc>${escapeXml(url)}</loc></url>`).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

/**
 * Minimal well-formedness check for the generated RSS: every tag closes in
 * order and no raw ampersand survives. A full XML parser is overkill for a
 * document this codebase produces itself.
 *
 * @returns A list of problems, empty when the feed is well formed.
 */
function validateFeed(xml: string): string[] {
    const problems: string[] = [];
    const stack: string[] = [];
    for (const match of xml.matchAll(/<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g)) {
        const [, closing, name, , selfClosing] = match;
        if (selfClosing) {
            continue;
        }
        if (closing) {
            const open = stack.pop();
            if (open !== name) {
                problems.push(`mismatched </${name}> after <${open ?? "nothing"}>`);
            }
        } else {
            stack.push(name!);
        }
    }
    if (stack.length > 0) {
        problems.push(`unclosed tags: ${stack.join(", ")}`);
    }
    const rawAmpersand = xml.match(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/);
    if (rawAmpersand) {
        problems.push(`unescaped ampersand at offset ${rawAmpersand.index}`);
    }
    const items = [...xml.matchAll(/<item>/g)].length;
    const expected = LEARNING_PATHS.length + BLOG_POSTS.length;
    if (items !== expected) {
        problems.push(`feed has ${items} items, expected ${expected}`);
    }
    return problems;
}

/** @returns An RSS 2.0 feed of the curated learning paths and articles. */
function renderFeed(): string {
    const items = [
        ...BLOG_POSTS.map((post) => ({
            title: post.title,
            link: `${DOCS_BASE_URL}blog/${post.slug}/`,
            description: post.summary,
            date: post.date,
        })),
        ...LEARNING_PATHS.map((path) => ({
            title: path.title,
            link: `${DOCS_BASE_URL}learn/${path.slug}/`,
            description: path.summary,
            date: "2026-12-08",
        })),
    ];
    return renderRssFeed(SITE_NAME, DOCS_BASE_URL, items);
}

function generateConfig(
    categories: [string, AlgorithmMeta[]][],
    nav: unknown[],
    sidebar: unknown[],
): string {
    const siteDescription = truncate(
        `A free reference of ${MANIFEST.length} algorithms across ${categories.length} categories, with pseudocode, complexity analysis, and interactive visualizations.`,
        160,
    );
    const globalHead: HeadTag[] = [
        ["meta", { property: "og:type", content: "website" }],
        ["meta", { property: "og:site_name", content: SITE_NAME }],
        ["meta", { property: "og:locale", content: "en_US" }],
        ["meta", { property: "og:image", content: OG_IMAGE_URL }],
        ["meta", { property: "og:url", content: DOCS_BASE_URL }],
        ["meta", { name: "twitter:card", content: "summary_large_image" }],
        ["meta", { name: "twitter:image", content: OG_IMAGE_URL }],
        ["meta", { name: "twitter:url", content: DOCS_BASE_URL }],
        [
            "script",
            { type: "application/ld+json" },
            jsonLd({
                "@context": "https://schema.org",
                "@type": "SoftwareApplication",
                name: SITE_NAME,
                applicationCategory: "EducationalApplication",
                operatingSystem: "Web",
                url: VISUALIZER_URL,
                description: siteDescription,
                inLanguage: "en-US",
            }),
        ],
        [
            "script",
            { type: "application/ld+json" },
            jsonLd({
                "@context": "https://schema.org",
                "@type": "LearningResource",
                name: SITE_NAME,
                url: DOCS_BASE_URL,
                description: siteDescription,
                inLanguage: "en-US",
                learningResourceType: "Interactive visualization and reference",
                isPartOf: { "@type": "WebSite", name: SITE_NAME, url: DOCS_BASE_URL },
            }),
        ],
    ];
    const j = (value: unknown): string => JSON.stringify(value, null, 2);

    return `import { defineConfig } from "vitepress";

const CANONICAL_BASE = ${j(DOCS_BASE_URL)};

export default defineConfig({
    base: ${j(DOCS_BASE)},
    lang: "en-US",
    title: ${j(SITE_NAME)},
    description: ${j(siteDescription)},
    appearance: true,
    head: ${j(globalHead)},
    transformHead({ pageData }) {
        const route = pageData.relativePath
            .replace(/(^|\\/)index\\.md$/, "$1")
            .replace(/\\.md$/, "")
            .replace(/\\/+$/, "");
        const url = CANONICAL_BASE + (route ? route + "/" : "");
        return [["link", { rel: "canonical", href: url }]];
    },
    themeConfig: {
        nav: ${j(nav)},
        sidebar: ${j(sidebar)},
        search: { provider: "local" },
        outline: [2, 3],
        lastUpdated: true,
        editLink: {
            pattern: ${j(`${GITHUB_URL}/issues/new?labels=documentation&title=Docs%20feedback:%20:path`)},
            text: "Suggest an edit",
        },
        footer: {
            message: "Free and open source, released under the MIT license.",
            copyright: "Copyright 2026 Richard Jiang",
        },
        socialLinks: [{ icon: "github", link: ${j(GITHUB_URL)} }],
    },
    vite: {
        build: {
            chunkSizeWarningLimit: 5000,
            // Gzipping every asset just for the size table costs time on a
            // site with thousands of pages; nothing depends on the report.
            reportCompressedSize: false,
        },
    },
});
`;
}

/* ------------------------------------------------------------------ */
/* Loading and verification                                            */
/* ------------------------------------------------------------------ */

interface LoadFailure {
    id: string;
    message: string;
}

async function loadModuleContent(): Promise<{
    pseudocode: Map<string, string[]>;
    education: Map<string, AlgorithmEducation>;
    defaultInputs: Map<string, unknown>;
    failures: LoadFailure[];
}> {
    const pseudocode = new Map<string, string[]>();
    const education = new Map<string, AlgorithmEducation>();
    const defaultInputs = new Map<string, unknown>();
    const failures: LoadFailure[] = [];
    for (let offset = 0; offset < MANIFEST.length; offset += LOAD_CONCURRENCY) {
        const batch = MANIFEST.slice(offset, offset + LOAD_CONCURRENCY);
        await Promise.all(
            batch.map(async (meta) => {
                try {
                    const loader = LOADERS[meta.id];
                    if (!loader) {
                        failures.push({ id: meta.id, message: "no loader registered" });
                        return;
                    }
                    const module = (await loader()).default;
                    if (module && "defaultInput" in module) {
                        defaultInputs.set(
                            meta.id,
                            (module as { defaultInput: unknown }).defaultInput,
                        );
                    }
                    if (Array.isArray(module?.pseudocode)) {
                        pseudocode.set(meta.id, module.pseudocode.map(String));
                    }
                    const normalized = normalizeEducation(module?.education);
                    if (normalized) {
                        education.set(meta.id, normalized);
                    }
                } catch (error) {
                    failures.push({
                        id: meta.id,
                        message: error instanceof Error ? error.message : String(error),
                    });
                }
            }),
        );
    }
    return { pseudocode, education, defaultInputs, failures };
}

function verify(
    files: Map<string, string>,
    routes: Set<string>,
    categories: [string, AlgorithmMeta[]][],
    sidebarLinks: string[],
): string[] {
    const problems: string[] = [];
    const manifestIds = new Set(MANIFEST.map((meta) => meta.id));
    for (const id of curatedAlgorithmIds()) {
        if (!manifestIds.has(id))
            problems.push(`curated content references unknown algorithm: ${id}`);
    }

    const algorithmIds = new Set(
        [...files.keys()]
            .filter((file) => file.startsWith("algorithms/") && file.endsWith("/index.md"))
            .map((file) => file.slice("algorithms/".length, -"/index.md".length)),
    );
    for (const id of manifestIds) {
        if (!algorithmIds.has(id)) problems.push(`missing algorithm page: ${id}`);
    }
    for (const id of algorithmIds) {
        if (!manifestIds.has(id)) problems.push(`orphan algorithm page: ${id}`);
    }

    const categoryIds = new Set(
        [...files.keys()]
            .filter((file) => file.startsWith("categories/") && file.endsWith("/index.md"))
            .map((file) => file.slice("categories/".length, -"/index.md".length)),
    );
    const manifestCategories = new Set(MANIFEST.map((meta) => meta.category));
    for (const id of manifestCategories) {
        if (!categoryIds.has(id)) problems.push(`missing category page: ${id}`);
    }
    for (const id of categoryIds) {
        if (!manifestCategories.has(id)) problems.push(`orphan category page: ${id}`);
    }

    for (const [file, markdown] of files) {
        for (const match of markdown.matchAll(/\]\((\/[^)\s]*)\)/g)) {
            const ref = match[1].split(/[?#]/)[0];
            if (ref && !routes.has(ref)) {
                problems.push(`broken internal link in ${file}: ${ref}`);
            }
        }
    }
    for (const link of sidebarLinks) {
        if (link.startsWith("/") && !routes.has(link)) {
            problems.push(`broken sidebar link: ${link}`);
        }
    }

    // The landing page plus one index page per curated section (learn, blog,
    // guides) on top of the algorithm and category pages.
    const expectedPages =
        1 +
        categories.length +
        MANIFEST.length +
        LEARNING_PATHS.length +
        BLOG_POSTS.length +
        GUIDES.length +
        3;
    if (routes.size !== expectedPages) {
        problems.push(`generated ${routes.size} routes, expected ${expectedPages}`);
    }
    return problems;
}

async function main(): Promise<void> {
    await rm(DOCS_DIR, { recursive: true, force: true });

    const { pseudocode, education, defaultInputs, failures } = await loadModuleContent();
    const groups = groupByCategory(MANIFEST);
    const categories = orderedCategories(groups);
    const files = new Map<string, string>();
    const routes = new Set<string>(["/"]);

    files.set("index.md", renderLanding(categories, MANIFEST.length));
    for (const [id, items] of categories) {
        files.set(`categories/${id}/index.md`, renderCategoryPage(id, items));
        routes.add(`/categories/${id}/`);
    }
    for (const meta of MANIFEST) {
        files.set(
            `algorithms/${meta.id}/index.md`,
            renderAlgorithmPage(
                meta,
                pseudocode.get(meta.id),
                education.get(meta.id),
                defaultInputs.get(meta.id),
            ),
        );
        routes.add(`/algorithms/${meta.id}/`);
    }

    // Curated pages: learning paths, articles, and guides. They are additive
    // to the generated catalog and are counted in the route verification below.
    files.set("learn/index.md", renderLearningIndex());
    routes.add("/learn/");
    for (const path of LEARNING_PATHS) {
        files.set(`learn/${path.slug}/index.md`, renderLearningPath(path));
        routes.add(`/learn/${path.slug}/`);
    }
    files.set("blog/index.md", renderBlogIndex());
    routes.add("/blog/");
    for (const post of BLOG_POSTS) {
        files.set(`blog/${post.slug}/index.md`, renderBlogPost(post));
        routes.add(`/blog/${post.slug}/`);
    }
    files.set("guides/index.md", renderGuideIndex());
    routes.add("/guides/");
    for (const guide of GUIDES) {
        files.set(`guides/${guide.slug}/index.md`, renderGuide(guide));
        routes.add(`/guides/${guide.slug}/`);
    }
    files.set(
        "404.md",
        frontmatter("Page not found", "The page you requested does not exist.", []) +
            `# Page not found\n\nThat page does not exist. Try the [home page](/) or [browse a category](/categories/sorting/).\n`,
    );

    const nav = [
        { text: "Home", link: "/" },
        {
            text: "Learn",
            items: [
                { text: "All learning paths", link: "/learn/" },
                ...LEARNING_PATHS.map((path) => ({
                    text: path.title,
                    link: `/learn/${path.slug}/`,
                })),
            ],
        },
        { text: "Articles", link: "/blog/" },
        { text: "Guides", link: "/guides/" },
        { text: "Live visualizer", link: VISUALIZER_URL },
        { text: "GitHub", link: GITHUB_URL },
    ];
    const learnSidebar = {
        text: "Learn",
        items: [
            { text: "Learning paths", link: "/learn/" },
            ...LEARNING_PATHS.map((path) => ({
                text: path.title,
                link: `/learn/${path.slug}/`,
            })),
        ],
    };
    const articleSidebar = {
        text: "Articles",
        items: [
            { text: "All articles", link: "/blog/" },
            ...BLOG_POSTS.map((post) => ({
                text: post.title,
                link: `/blog/${post.slug}/`,
            })),
        ],
    };
    const guideSidebar = {
        text: "Guides",
        items: [
            { text: "All guides", link: "/guides/" },
            ...GUIDES.map((guide) => ({
                text: guide.title,
                link: `/guides/${guide.slug}/`,
            })),
        ],
    };
    // A compact sidebar is deliberate: VitePress serializes the sidebar into
    // every page, so listing all 3,151 algorithms per page would add hundreds
    // of megabytes to the deploy. Category pages list every algorithm, and
    // local search covers the whole catalog.
    const sidebar = [
        { text: "Home", link: "/" },
        learnSidebar,
        articleSidebar,
        guideSidebar,
        ...categories.map(([id, items]) => ({
            text: `${categoryLabel(id)} (${items.length})`,
            link: `/categories/${id}/`,
        })),
    ];
    const sidebarLinks = sidebar.flatMap((entry) => {
        const group = entry as { link?: string; items?: { link: string }[] };
        return [group.link ?? "", ...(group.items ?? []).map((item) => item.link)];
    });

    files.set(".vitepress/config.ts", generateConfig(categories, nav, sidebar));
    files.set(".vitepress/theme/index.ts", THEME_INDEX);
    files.set(".vitepress/theme/fonts.css", FONTS_CSS);
    files.set(".vitepress/theme/style.css", STYLE_CSS);

    for (const [relativePath, content] of files) {
        const absolutePath = path.join(DOCS_DIR, relativePath);
        await mkdir(path.dirname(absolutePath), { recursive: true });
        await writeFile(absolutePath, content, "utf8");
    }

    const fontDir = path.join(DOCS_DIR, "public/fonts");
    await mkdir(fontDir, { recursive: true });
    for (const font of ["notosans-regular.woff2", "notosans-500.woff2", "notosans-600.woff2"]) {
        await copyFile(path.join(ROOT, "public/fonts", font), path.join(fontDir, font));
    }
    try {
        await copyFile(
            path.join(ROOT, "public/media/og-image.png"),
            path.join(DOCS_DIR, "public/og-image.png"),
        );
    } catch {
        // The OG image is optional; VitePress still builds without it.
    }

    // Machine-readable pointers for AI assistants and feed readers.
    const publicDir = path.join(DOCS_DIR, "public");
    await mkdir(publicDir, { recursive: true });
    await writeFile(path.join(publicDir, "llms.txt"), renderLlmsTxt(categories), "utf8");
    await writeFile(
        path.join(DOCS_DIR, ".vitepress", "sitemap.xml"),
        renderSitemap(routes, files),
        "utf8",
    );
    const feed = renderFeed();
    const feedProblems = validateFeed(feed);
    if (feedProblems.length > 0) {
        console.error("Generated RSS feed is not well formed:");
        for (const problem of feedProblems) console.error(`  - ${problem}`);
        process.exitCode = 1;
    }
    await writeFile(path.join(publicDir, "feed.xml"), feed, "utf8");

    // Per-category social cards, generated by scripts/gen-og-images.ts.
    const categoryMediaDir = path.join(publicDir, "media/og-categories");
    await mkdir(categoryMediaDir, { recursive: true });
    for (const id of new Set(MANIFEST.map((meta) => meta.category))) {
        try {
            await copyFile(
                path.join(ROOT, "public/media/og-categories", `${id}.png`),
                path.join(categoryMediaDir, `${id}.png`),
            );
        } catch {
            // The verification below reports every missing category card.
        }
    }

    const problems = verify(files, routes, categories, sidebarLinks);
    for (const output of [
        "llms.txt",
        "feed.xml",
        ...categories.map(([id]) => `media/og-categories/${id}.png`),
    ]) {
        const info = await stat(path.join(publicDir, output)).catch(() => null);
        if (!info?.isFile() || info.size === 0) {
            problems.push(`missing or empty generated file: public/${output}`);
        }
    }
    if (problems.length > 0) {
        console.error("Verification FAILED:");
        for (const problem of problems.slice(0, 50)) console.error(`  - ${problem}`);
        if (problems.length > 50) console.error(`  ... and ${problems.length - 50} more`);
        process.exitCode = 1;
    } else {
        console.log("Verification: all checks passed.");
    }

    console.log("Docs generation complete.");
    console.log(`  Algorithms: ${MANIFEST.length}`);
    console.log(`  Categories: ${categories.length}`);
    console.log(`  Markdown pages: ${routes.size}`);
    console.log(`  Education writeups: ${education.size}/${MANIFEST.length}`);
    console.log(
        `  Pseudocode: ${pseudocode.size}/${MANIFEST.length} modules loaded${
            failures.length > 0 ? ` (${failures.length} failed)` : ""
        }`,
    );
    if (failures.length > 0) {
        process.exitCode = 1;
        for (const failure of failures.slice(0, 20)) {
            console.error(`    - ${failure.id}: ${failure.message}`);
        }
        if (failures.length > 20) console.error(`    ... and ${failures.length - 20} more`);
    }
}

await main();
