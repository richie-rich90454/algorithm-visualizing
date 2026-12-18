/**
 * flash-translation-layer.ts - Flash Translation Layer with Garbage Collection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NAND flash cannot overwrite a page in place: a rewrite writes a fresh page
 * elsewhere and marks the old copy invalid. A flash translation layer (FTL)
 * keeps the logical-to-physical map and reclaims space by garbage collecting
 * blocks full of invalid pages. When free pages run low it picks the block
 * with the most invalid pages, copies that block's few valid pages elsewhere,
 * erases the block, and returns it to the free pool. Erase counts are tracked
 * so writes prefer less-worn blocks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(writes * pagesPerBlock) amortized
 *   Space: O(blocks * pagesPerBlock) for the physical pages
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per physical page, grouped by block.
 *   - Valid pages are green, free pages gray, and the victim block red.
 *   - The final frame reports the map, erase counts, and collected pages.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BLOCKS = 8;
const PAGES = 4;
const LOGICAL = 12;
const WRITES = 60;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { writes?: number } | null) ?? {};
    const writes = Math.max(1, Math.min(200, Math.floor(task.writes ?? WRITES)));

    const pageLogical = new Array<number>(BLOCKS * PAGES).fill(-1);
    const pageInvalid = new Array<boolean>(BLOCKS * PAGES).fill(false);
    const blockErase = new Array<number>(BLOCKS).fill(0);
    const blockInvalid = new Array<number>(BLOCKS).fill(0);
    const logicalValue = new Array<number>(LOGICAL).fill(-1);
    const map = new Map<number, number>();
    let freePages = BLOCKS * PAGES;
    let gcCount = 0;

    const findFree = (exclude: number): number => {
        let best = -1;
        let bestErase = Infinity;
        for (let b = 0; b < BLOCKS; b += 1) {
            if (b === exclude) continue;
            for (let p = 0; p < PAGES; p += 1) {
                const index = b * PAGES + p;
                if (
                    pageLogical[index] === -1 &&
                    !pageInvalid[index] &&
                    blockErase[b]! < bestErase
                ) {
                    bestErase = blockErase[b]!;
                    best = index;
                }
            }
        }
        return best;
    };

    const entities = (victim = -1, highlight = new Set<number>(), written = -1): VisualEntity[] =>
        pageLogical.map((logical, index) => {
            const block = Math.floor(index / PAGES);
            const state: EntityState =
                index === written
                    ? "swapped"
                    : highlight.has(index)
                      ? "highlight"
                      : block === victim
                        ? "error"
                        : pageInvalid[index]
                          ? "visited"
                          : logical >= 0
                            ? "sorted"
                            : "idle";
            return {
                id: `page-${index}`,
                type: "cell" as const,
                label: logical >= 0 ? `L${logical}` : "-",
                value: logical,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { block, page: index % PAGES, logical, erased: blockErase[block] ?? 0 },
            };
        });

    const meta = (extra: Record<string, number | number[] | Record<string, number>> = {}) => ({
        pageLogical: [...pageLogical],
        pageInvalid: [...pageInvalid],
        map: Object.fromEntries(map) as Record<string, number>,
        erases: [...blockErase],
        gcCount,
        freePages,
        logicalValue: [...logicalValue],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Flash of ${BLOCKS} blocks by ${PAGES} pages, ${LOGICAL} logical pages, all pages free.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta({ write: -1 }),
    };
    step += 1;

    for (let w = 0; w < writes; w += 1) {
        const logical = w % LOGICAL;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Write ${w}: logical page ${logical} is updated.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta({ write: w, logical }),
        };
        step += 1;

        const old = map.get(logical);
        if (old !== undefined) {
            pageLogical[old] = -1;
            pageInvalid[old] = true;
            blockInvalid[Math.floor(old / PAGES)]! += 1;
            map.delete(logical);
        }

        let stalled = false;
        while (freePages <= PAGES && !stalled) {
            let victim = -1;
            for (let b = 0; b < BLOCKS; b += 1) {
                if (
                    blockInvalid[b]! > 0 &&
                    (victim < 0 || blockInvalid[b]! > blockInvalid[victim]!)
                ) {
                    victim = b;
                }
            }
            if (victim < 0) break;

            yield {
                stepNumber: step,
                entities: entities(victim),
                edges: [],
                description: `Only ${freePages} free page(s) left: block ${victim} has ${blockInvalid[victim]} invalid page(s) and becomes the victim.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta({ write: w, logical, victim }),
            };
            step += 1;

            const highlight = new Set<number>();
            let copiedAll = true;
            for (let p = 0; p < PAGES; p += 1) {
                const index = victim * PAGES + p;
                const logicalPage = pageLogical[index]!;
                if (logicalPage < 0) continue;
                const free = findFree(victim);
                if (free < 0) {
                    copiedAll = false;
                    break;
                }
                pageLogical[free] = logicalPage;
                pageInvalid[free] = false;
                map.set(logicalPage, free);
                highlight.add(free);
                freePages -= 1;
            }

            yield {
                stepNumber: step,
                entities: entities(victim, highlight),
                edges: [],
                description: `Copied the victim's valid pages into free pages elsewhere and updated the map.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta({ write: w, logical, victim }),
            };
            step += 1;

            if (!copiedAll) {
                stalled = true;
                continue;
            }

            for (let p = 0; p < PAGES; p += 1) {
                pageLogical[victim * PAGES + p] = -1;
                pageInvalid[victim * PAGES + p] = false;
            }
            blockErase[victim]! += 1;
            blockInvalid[victim] = 0;
            gcCount += 1;
            freePages += PAGES;

            yield {
                stepNumber: step,
                entities: entities(),
                edges: [],
                description: `Erased block ${victim}; it now has ${blockErase[victim]} erase(s) and ${freePages} page(s) are free.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta({ write: w, logical, victim }),
            };
            step += 1;
        }

        const target = findFree(-1);
        if (target >= 0) {
            pageLogical[target] = logical;
            pageInvalid[target] = false;
            map.set(logical, target);
            logicalValue[logical] = w;
            freePages -= 1;
        }

        yield {
            stepNumber: step,
            entities: entities(-1, new Set(), target),
            edges: [],
            description: `Wrote logical page ${logical} to physical page ${target} and invalidated its old copy.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta({ write: w, logical }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Map now points logical page ${logical} at physical page ${map.get(logical)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta({ write: w, logical }),
        };
        step += 1;
    }

    const collected = blockErase.reduce((sum, count) => sum + count, 0);
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Done after ${writes} write(s): ${gcCount} garbage collection(s), ${collected} total erases, ${freePages} free page(s).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta({ write: writes - 1 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Flash memory can only be written to empty pages and erased a whole block at a time. So an update goes to a new page and the old page is merely marked invalid. Over time blocks fill with dead pages. Garbage collection copies the few live pages out of a mostly dead block, erases it, and reuses it. Choosing the least-worn block for new writes spreads the wear.",
        invariants: [
            "Each logical page maps to exactly one valid physical page.",
            "A physical page is valid for at most one logical page.",
            "Invalidating a page raises its block's invalid count, and erasing a block clears it.",
            "Every valid page is copied before its block is erased.",
        ],
        correctness:
            "A write first invalidates the old copy so the map always names the newest physical page for a logical page. Garbage collection only erases a block after relocating every valid page and updating the map for each, so no live data is destroyed. Because the erase happens after relocation, the logical contents are preserved across collection, and the free-page count rises by the number of invalid pages reclaimed.",
        complexityRationale:
            "Each write touches one page, and each garbage collection copies at most one block's worth of valid pages before erasing. Over many writes every page is copied a bounded number of times on average, so the total work is amortized O(writes times pages per block) with storage proportional to the physical page count.",
        uses: [
            "Solid-state drive controllers",
            "Managed flash in mobile and embedded storage",
            "Understanding write amplification and wear leveling",
        ],
        references: [
            "Rosenblum and Ousterhout, The Design and Implementation of a Log-Structured File System, 1992",
            "Wikipedia, Flash translation layer",
        ],
        workedExample:
            "After logical page 0 is written five times, four physical copies are invalid. When free pages run low the block holding them is chosen, its one valid page is copied, and the block is erased. One erase reclaims four pages instead of one.",
    },
    id: "flash-translation-layer",
    name: "Flash Translation Layer",
    category: "production-systems",
    complexity: { time: "O(writes * pagesPerBlock) amortized", space: "O(blocks * pagesPerBlock)" },
    defaultInput: { writes: WRITES },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the physical blocks and clear the logical-to-physical map",
        "for each logical page write",
        "if free physical pages fall below two blocks, choose the block with the most invalid pages; copy the victim's valid pages into free pages elsewhere and update the map; erase the victim block and count the erase",
        "invalidate the page's old physical copy and write the new data",
        "record the logical-to-physical mapping",
        "done: report the map, erase counts, and collected pages",
    ],
};

export default module;
