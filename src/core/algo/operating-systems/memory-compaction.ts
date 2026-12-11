/**
 * memory-compaction.ts - Memory Compaction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * External fragmentation leaves small holes between allocated pages, so a
 * large allocation can fail even when the free total is enough. Compaction
 * slides every allocated page toward the low addresses, preserving their
 * order, until all free space forms one contiguous tail. This module scans a
 * memory layout with a read pointer and a write pointer, migrates each page,
 * and clears the vacated cell behind it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a layout of n cells
 *   Space: O(n) for the layout copy and the frame log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per memory unit shows a page label or a dash for free space.
 *   - The compacted prefix is green, the current read cell is highlighted.
 *   - Metadata records the write pointer, moved pages, and the layout.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type MemoryCell = string | null;

interface MemoryInput {
    layout?: Array<string | number | null>;
}

const DEFAULT_LAYOUT: MemoryCell[] = ["A", null, null, "B", "C", null, "D", null, "E", null];

/** Read and copy the memory layout. */
function normalize(input: unknown): MemoryCell[] {
    const task = (input as MemoryInput | null) ?? {};
    if (!Array.isArray(task.layout)) {
        return [...DEFAULT_LAYOUT];
    }
    return task.layout
        .slice(0, 64)
        .map((entry) => (entry === null || entry === undefined ? null : String(entry)));
}

/** Build one cell per memory unit. */
function makeCells(memory: MemoryCell[], read: number, write: number): VisualEntity[] {
    return memory.map((page, index) => {
        let state: EntityState = "idle";
        if (index === read) {
            state = "comparing";
        } else if (index < write) {
            state = "sorted";
        } else if (page !== null) {
            state = "unvisited";
        }
        return {
            id: `mem-${index}`,
            type: "cell" as const,
            label: page ?? "-",
            value: page ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, allocated: page !== null },
        };
    });
}

/** The memory compaction generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const memory = normalize(input);
    const size = memory.length;
    let write = 0;
    let moved = 0;
    let step = 0;

    const frame = (codeLineNumber: number, description: string, read: number): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(memory, read, write),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 1,
            cols: size,
            write,
            moved,
            free: memory.filter((page) => page === null).length,
            layout: memory.map((page) => page ?? "-"),
        },
    });

    yield frame(0, `Start with ${size} cell(s) and the write pointer at 0.`, -1);

    for (let read = 0; read < size; read += 1) {
        yield frame(1, `Inspect cell ${read}.`, read);
        const page = memory[read] ?? null;
        if (page === null) {
            yield frame(2, `Cell ${read} is free; skip it.`, read);
            continue;
        }
        if (write !== read) {
            memory[write] = page;
            yield frame(3, `Copy ${page} from ${read} to ${write}.`, read);
            memory[read] = null;
            moved += 1;
            yield frame(4, `Clear the vacated cell ${read}.`, read);
        } else {
            yield frame(3, `${page} is already at the write pointer ${write}.`, read);
        }
        write += 1;
        yield frame(5, `Advance the write pointer to ${write}.`, read);
    }

    yield frame(6, `Compacted ${write} page(s) into the prefix; ${moved} page(s) moved.`, -1);
    yield frame(7, `Done. Layout ${memory.map((page) => page ?? "-").join(" ")}; moved ${moved}.`, -1);
}

/** The memory compaction module. */
const module: AlgorithmModule = {
    id: "memory-compaction",
    name: "Memory Compaction",
    category: "operating-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { layout: DEFAULT_LAYOUT },
    visualType: "grid",
    run,
    pseudocode: [
        "read the memory layout and set the write pointer to zero",
        "for each cell from left to right",
        "if the cell is free, skip it",
        "otherwise copy the page to the write pointer",
        "clear the old cell if the page moved",
        "advance the write pointer",
        "record the compacted region and the moved-page count",
        "done: report the layout and the total pages moved",
    ],
    education: {
        intuition:
            "Imagine books scattered across a shelf with empty gaps between them. Compaction slides every book to the left in its original order, so all the empty space ends up at the right end as one big gap. No page changes relative order, and the total free space is unchanged, but a large contiguous allocation becomes possible.",
        invariants: [
            "Cells before the write pointer hold exactly the allocated pages seen so far, in order.",
            "The multiset of pages is unchanged; only their positions move.",
            "The write pointer never overtakes the read pointer.",
        ],
        correctness:
            "The read pointer visits every cell once. Each allocated page is written at the current write pointer, which is at most its old position, and its old cell is cleared, so no page is duplicated or lost. Because the write pointer advances only after an allocated page, the prefix ends up exactly the allocated pages in their original relative order, followed by all the free cells.",
        complexityRationale:
            "One pass touches each of the n cells a constant number of times, so the time is O(n). The layout copy and the emitted frames each need O(n) space.",
        uses: [
            "Defragmenting physical memory in kernel page allocators",
            "Heap compaction in garbage collectors",
            "Consolidating free space in embedded memory pools",
        ],
        references: [
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Memory Management",
            "Wilson, Johnstone, Neely, and Boles, Dynamic Storage Allocation: A Survey, 1995",
        ],
        workedExample:
            "The layout A, -, -, B, C, -, D, -, E, - compacts to A, B, C, D, E, -, -, -, -, -. Page A stays at 0, while B, C, D, and E each move left, so four pages are moved and the five free cells become contiguous.",
    },
};

export default module;
