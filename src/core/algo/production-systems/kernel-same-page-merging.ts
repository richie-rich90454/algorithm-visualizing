/**
 * kernel-same-page-merging.ts - KSM Page Deduplication
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kernel same-page merging (KSM) scans anonymous pages for identical content.
 * A stable hash of each page is looked up in a shared table; on a hit the page
 * is mapped onto the existing canonical copy and that copy's reference count
 * grows. Only one physical page now backs several virtual pages, saving memory.
 * A later write cannot change the shared copy, so the kernel performs
 * copy-on-write: it makes a private copy, drops the shared reference, and lets
 * the writer modify only its own page.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) hashing and expected O(1) table work per page
 *   Space: O(n) for the table plus O(1) per page of metadata
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are virtual pages; columns are content, canonical page, and
 *     reference count.
 *   - ACTIVE marks a page sharing another page's content.
 *   - SORTED marks the canonical copy; SWAPPED marks a page broken by a write.
 *   - meta reports the hashes, reference counts, merged count, and memory saved.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PAGE_KIB = 4;

/** FNV-1a over the page bytes, used as the KSM content hash. */
function stableHash(content: string): number {
    let hash = 0x811c9dc5;
    for (let index = 0; index < content.length; index += 1) {
        hash ^= content.charCodeAt(index) & 0xff;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

interface Page {
    id: number;
    content: string;
    canonical: number;
    refCount: number;
    written: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { contents?: string[]; writes?: number[] } | null) ?? {};
    const contents =
        Array.isArray(task.contents) && task.contents.length > 0
            ? task.contents.map((content) => String(content))
            : ["alpha", "beta", "alpha", "gamma", "alpha", "beta"];
    const writes = Array.isArray(task.writes)
        ? task.writes.filter(
              (index): index is number =>
                  Number.isInteger(index) && index >= 0 && index < contents.length,
          )
        : [4];

    const pages: Page[] = contents.map((content, id) => ({
        id,
        content,
        canonical: id,
        refCount: 0,
        written: false,
    }));
    const table = new Map<number, number>();
    let merged = 0;
    let broken = 0;
    let active = -1;
    let currentHash = 0;
    let step = 0;

    const savedKiB = (): number => (merged - broken) * PAGE_KIB;

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        pages.forEach((page, row) => {
            let state: EntityState = "idle";
            if (page.written) state = "swapped";
            else if (page.canonical !== page.id) state = "active";
            else if (page.refCount > 0) state = "sorted";
            if (row === active) state = "comparing";
            const values: Array<[string, string, number]> = [
                ["content", page.content, page.content.length],
                [
                    "canonical",
                    page.canonical === page.id ? "self" : String(page.canonical),
                    page.canonical,
                ],
                ["refs", String(page.refCount), page.refCount],
            ];
            values.forEach(([role, label, value], col) => {
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label,
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, role, page: row },
                });
            });
        });
        return entities;
    };

    const meta = (line: number) => ({
        rows: pages.length,
        cols: 3,
        pageKiB: PAGE_KIB,
        hashes: pages.map((page) => stableHash(page.content)),
        canonical: pages.map((page) => page.canonical),
        refCounts: pages.map((page) => page.refCount),
        contents: pages.map((page) => page.content),
        merged,
        broken,
        savedKiB: savedKiB(),
        shared: pages.filter((page) => page.canonical !== page.id).length,
        active,
        currentHash,
        line,
    });

    const emit = (description: string, codeLineNumber: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(codeLineNumber),
        };
        step += 1;
        return frame;
    };

    yield emit(`Scan ${pages.length} anonymous pages for identical content.`, 0);

    for (let index = 0; index < pages.length; index += 1) {
        active = index;
        const page = pages[index]!;
        yield emit(`Page ${index}: consider "${page.content}" as a merge candidate.`, 1);
        currentHash = stableHash(page.content);
        yield emit(`Page ${index}: hash "${page.content}" to ${currentHash.toString(16)}.`, 2);

        const existing = table.get(currentHash);
        if (existing !== undefined && pages[existing]!.content === page.content) {
            yield emit(
                `Page ${index}: hash ${currentHash.toString(16)} is already in the table.`,
                3,
            );
            page.canonical = existing;
            pages[existing]!.refCount += 1;
            merged += 1;
            yield emit(
                `Page ${index} merges into canonical page ${existing}; its reference count is now ${pages[existing]!.refCount}.`,
                4,
            );
        } else {
            table.set(currentHash, index);
            page.canonical = index;
            page.refCount = 1;
            yield emit(
                `Page ${index}: new content, so it becomes a canonical copy with reference count 1.`,
                5,
            );
        }
    }

    for (const index of writes) {
        active = index;
        const page = pages[index]!;
        const canonical = page.canonical;
        if (canonical !== index) {
            pages[canonical]!.refCount -= 1;
            page.canonical = index;
            page.refCount = 1;
            page.content = `${page.content}!`;
            page.written = true;
            broken += 1;
            yield emit(
                `Write to shared page ${index}: copy it, drop one reference from page ${canonical}, and keep the new copy private.`,
                6,
            );
        } else if (page.refCount > 1) {
            // The canonical copy is shared, so the writer gets a private copy and
            // one of the remaining sharers becomes the canonical copy for the rest.
            const heir = pages.find((other) => other.id !== index && other.canonical === index);
            if (heir) {
                const remaining = page.refCount - 1;
                for (const other of pages) {
                    if (other.id !== index && other.canonical === index) {
                        other.canonical = heir.id;
                    }
                }
                heir.refCount = remaining;
                page.refCount = 1;
                page.content = `${page.content}!`;
                page.written = true;
                broken += 1;
                yield emit(
                    `Write to shared canonical page ${index}: copy it privately and leave ${remaining} reference(s) on page ${heir.id}.`,
                    6,
                );
            } else {
                yield emit(
                    `Write to page ${index}: it is not shared, so the write happens in place.`,
                    6,
                );
            }
        } else {
            yield emit(
                `Write to page ${index}: it is not shared, so the write happens in place.`,
                6,
            );
        }
    }

    active = -1;
    yield emit(
        `Done: ${merged - broken} page(s) still shared, ${savedKiB()} KiB saved, ${broken} sharing relation(s) broken by writes.`,
        7,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Virtual machines often hold many copies of the same page, for example identical zero pages or duplicate libraries. KSM hashes each page, keeps one canonical copy per distinct content, and points every duplicate at it. Memory drops because only one physical page remains. Writing to a shared page is safe because the kernel copies it first, so the writer never disturbs the other owners.",
        invariants: [
            "All pages with the same canonical index have identical content.",
            "The reference count of a canonical page equals the number of pages mapped onto it.",
            "A written page is always its own canonical copy.",
            "The saved memory is the number of live shared pages times the page size.",
        ],
        correctness:
            "The hash table maps content fingerprints to canonical pages, and a hit is accepted only after comparing the actual content, so collisions cannot merge different pages. Every merge increments the canonical reference count, and every copy-on-write decrements it before creating a private page. Thus the count always matches the number of mappings, and a writer always owns its page.",
        complexityRationale:
            "Each page is hashed once in O(page size), and each table lookup, insert, merge, or copy-on-write is expected O(1). Over n pages the scan is O(n) expected time. The table stores one entry per distinct content and each page stores constant metadata, for O(n) space.",
        uses: [
            "Reducing memory in virtualized and containerized hosts",
            "Deduplicating identical zero pages after allocation",
            "Sharing read-only library pages across processes",
        ],
        references: [
            "Arcangeli, Eidus, and Wright, Increasing Memory Density by Using KSM, Linux Symposium 2009",
            "Linux kernel documentation, Kernel Samepage Merging",
        ],
        workedExample:
            "Six pages hold alpha, beta, alpha, gamma, alpha, beta. Scanning merges pages 2 and 4 into page 0, so page 0 has reference count 3, and page 5 into page 1 with count 2. That saves 12 KiB. A write to page 4 copies it and drops page 0 to count 2, so two pages stay shared and 8 KiB stays saved.",
    },
    id: "kernel-same-page-merging",
    name: "Kernel Same-Page Merging",
    category: "production-systems",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { contents: ["alpha", "beta", "alpha", "gamma", "alpha", "beta"], writes: [4] },
    visualType: "grid",
    run,
    pseudocode: [
        "start with every page private and an empty content-hash table",
        "for each candidate page in scan order",
        "compute a stable hash of the page contents",
        "if the hash is already in the table and the content matches",
        "merge the page into the canonical copy and bump its reference count",
        "otherwise insert the page as a new canonical copy",
        "on a write to a shared page, copy it first (copy-on-write)",
        "done: report the shared pages and the memory saved",
    ],
};

export default module;
