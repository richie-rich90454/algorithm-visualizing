/**
 * loop-interchange.ts - Loop Interchange
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-deep loop nest visits an array in some order. On a row-major array,
 * walking the rows outside and the columns inside touches consecutive
 * addresses, while the swapped order jumps a whole row on every step and
 * thrashes the cache. Interchange swaps the two loops when that is legal and
 * profitable. This module replays both orders against a small LRU cache,
 * counts the misses, and keeps the better order.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols) per order, so O(rows * cols) overall
 *   Space: O(rows * cols + cache lines)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per array element, labeled by its row and column.
 *   - The element being accessed is YELLOW (comparing).
 *   - Elements already touched are BLUE (visited); cached lines are GREEN.
 *   - meta carries the cache contents, the hit and miss counts, and the winner.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Order = "ij" | "ji";

interface Task {
    rows: number;
    cols: number;
    lineSize: number;
    cacheLines: number;
    order: Order;
}

const DEFAULT_TASK: Task = { rows: 4, cols: 4, lineSize: 4, cacheLines: 2, order: "ji" };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const int = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(low, Math.min(high, Math.trunc(value)))
            : fallback;
    return {
        rows: int(task.rows, DEFAULT_TASK.rows, 1, 8),
        cols: int(task.cols, DEFAULT_TASK.cols, 1, 8),
        lineSize: int(task.lineSize, DEFAULT_TASK.lineSize, 1, 8),
        cacheLines: int(task.cacheLines, DEFAULT_TASK.cacheLines, 1, 16),
        order: task.order === "ij" || task.order === "ji" ? task.order : DEFAULT_TASK.order,
    };
}

function otherOrder(order: Order): Order {
    return order === "ij" ? "ji" : "ij";
}

interface Access {
    i: number;
    j: number;
    line: number;
    hit: boolean;
    misses: number;
    hits: number;
    cache: number[];
}

interface Trace {
    accesses: Access[];
    misses: number;
    hits: number;
}

/** Replay a traversal order against a least-recently-used line cache. */
function simulate(order: Order, task: Task): Trace {
    const { rows, cols, lineSize, cacheLines } = task;
    const cache: number[] = [];
    const accesses: Access[] = [];
    let misses = 0;
    let hits = 0;

    const visit = (i: number, j: number): void => {
        const line = Math.floor((i * cols + j) / lineSize);
        const at = cache.indexOf(line);
        const hit = at >= 0;
        if (hit) {
            cache.splice(at, 1);
            cache.push(line);
            hits += 1;
        } else {
            misses += 1;
            if (cache.length >= cacheLines) cache.shift();
            cache.push(line);
        }
        accesses.push({ i, j, line, hit, misses, hits, cache: cache.slice() });
    };

    if (order === "ij") {
        for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) visit(i, j);
    } else {
        for (let j = 0; j < cols; j += 1) for (let i = 0; i < rows; i += 1) visit(i, j);
    }
    return { accesses, misses, hits };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const { rows, cols, lineSize, cacheLines } = task;
    const originalOrder = task.order;
    const swappedOrder = otherOrder(originalOrder);
    const original = simulate(originalOrder, task);
    const swapped = simulate(swappedOrder, task);
    const chosen: Order = swapped.misses < original.misses ? swappedOrder : originalOrder;

    let cursor: Access | null = null;
    const touched = new Set<string>();
    let stepNumber = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const cached = new Set(cursor?.cache ?? []);
        const entities: VisualEntity[] = [];
        for (let i = 0; i < rows; i += 1) {
            for (let j = 0; j < cols; j += 1) {
                const key = `${i},${j}`;
                const address = i * cols + j;
                const cacheLine = Math.floor(address / lineSize);
                let state: EntityState = "idle";
                if (cursor && cursor.i === i && cursor.j === j) state = "comparing";
                else if (touched.has(key)) state = "visited";
                else if (cached.has(cacheLine)) state = "sorted";
                entities.push({
                    id: `cell-${i}-${j}`,
                    type: "cell" as const,
                    label: `${i},${j}`,
                    value: address,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j, line: cacheLine },
                });
            }
        }
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                lineSize,
                cacheLines,
                missesOriginal: original.misses,
                missesSwapped: swapped.misses,
                chosen,
                ...extra,
            },
        };
    };

    yield frame(
        `Read a ${rows}x${cols} row-major array with ${lineSize} element(s) per cache line and ${cacheLines} line(s) of cache.`,
        0,
    );

    function* walk(order: Order, trace: Trace, tag: string): Generator<VisualFrame, void, unknown> {
        const outer = order === "ij" ? rows : cols;
        const inner = order === "ij" ? cols : rows;
        const outerName = order === "ij" ? "i" : "j";
        const innerName = order === "ij" ? "j" : "i";
        for (let o = 0; o < outer; o += 1) {
            const outerFrame = frame(`Order ${tag}: outer loop ${outerName} = ${o}.`, 1, { order, i: order === "ij" ? o : -1, j: order === "ji" ? o : -1 });
            yield outerFrame;
            for (let k = 0; k < inner; k += 1) {
                cursor = trace.accesses[o * inner + k] ?? null;
                if (!cursor) continue;
                touched.add(`${cursor.i},${cursor.j}`);
                yield frame(`Order ${tag}: inner loop ${innerName} = ${k}, visiting A[${cursor.i}][${cursor.j}].`, 2, {
                    order,
                    i: cursor.i,
                    j: cursor.j,
                });
                yield frame(
                    `Address ${cursor.i * cols + cursor.j} maps to cache line ${cursor.line}.`,
                    3,
                    { order, i: cursor.i, j: cursor.j, line: cursor.line },
                );
                yield frame(
                    cursor.hit
                        ? `Line ${cursor.line} is cached: hit (${cursor.hits} hit(s), ${cursor.misses} miss(es)).`
                        : `Line ${cursor.line} is not cached: miss, load it (${cursor.hits} hit(s), ${cursor.misses} miss(es)).`,
                    4,
                    { order, i: cursor.i, j: cursor.j, line: cursor.line, hit: cursor.hit, cache: cursor.cache.slice() },
                );
            }
        }
    }

    yield* walk(originalOrder, original, "original");
    yield frame(`Original order (${originalOrder === "ij" ? "i outer, j inner" : "j outer, i inner"}) takes ${original.misses} miss(es) and ${original.hits} hit(s).`, 5, {
        order: originalOrder,
        misses: original.misses,
        hits: original.hits,
    });

    yield frame(`Interchange the loops to ${swappedOrder === "ij" ? "i outer, j inner" : "j outer, i inner"} and replay the traversal.`, 6);
    touched.clear();
    cursor = null;
    yield* walk(swappedOrder, swapped, "interchanged");
    yield frame(`Interchanged order (${swappedOrder === "ij" ? "i outer, j inner" : "j outer, i inner"}) takes ${swapped.misses} miss(es) and ${swapped.hits} hit(s).`, 7, {
        order: swappedOrder,
        misses: swapped.misses,
        hits: swapped.hits,
    });

    yield frame(
        chosen === originalOrder
            ? `Keep the original order ${originalOrder}: ${original.misses} miss(es) is no worse than ${swapped.misses}.`
            : `Keep the interchanged order ${swappedOrder}: ${swapped.misses} miss(es) beats ${original.misses}.`,
        8,
        { chosen },
    );

    cursor = null;
    yield frame(
        `Done: the nest runs in order ${chosen} with ${Math.min(original.misses, swapped.misses)} miss(es) instead of ${Math.max(original.misses, swapped.misses)}.`,
        9,
        { chosen, bestMisses: Math.min(original.misses, swapped.misses), worstMisses: Math.max(original.misses, swapped.misses) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A cache moves whole lines of neighboring addresses, so the order in which a loop nest visits an array decides how often it refills. On a row-major array, the row index changing slowly and the column index changing quickly walks memory in a straight line; swapping them makes each step jump a full row and evict lines that will be needed again. Interchange simply tries both orders and keeps the one that faults less.",
        invariants: [
            "Both orders visit every element exactly once.",
            "The cache holds at most cacheLines distinct lines, most recent last.",
            "A hit only reorders the cache; a miss may evict the least recently used line.",
            "The reported miss count equals the number of accesses that found their line absent.",
        ],
        correctness:
            "For a fixed shape, storage layout, line size, and cache size, the miss count of a traversal is a deterministic function of the access sequence, and the LRU simulation reproduces that function exactly: on each access it checks presence, updates recency, and evicts only when full. The two candidate orders are the only two ways to nest the loops, so comparing their simulated miss counts and keeping the smaller one is precisely the interchange decision. Because the traversal performs no writes, there is no loop-carried dependence that could make the swap illegal.",
        complexityRationale:
            "Each order visits rows times cols elements once, and every cache operation touches at most cacheLines entries, so one simulation is O(rows * cols * cacheLines) in the worst case and O(rows * cols) with a small cache. Two simulations plus a frame per access give O(rows * cols) frames and O(rows * cols + cacheLines) working space.",
        uses: [
            "Reordering matrix traversals for cache locality",
            "Preparing a loop nest for vectorization after the dependence check",
            "Teaching locality and the cost of a strided access pattern",
        ],
        references: [
            "J. Allen and K. Kennedy, Optimizing Compilers for Modern Architectures, Chapter 7",
            "S. Muchnick, Advanced Compiler Design and Implementation, Chapter 17",
            "D. Wolfe, High Performance Compilers for Parallel Computing",
        ],
        workedExample:
            "For a 4x4 array with 4 elements per line and 2 cache lines, the original j-outer order cycles through four lines with only two slots, so all 16 accesses miss. Interchanging to i outer walks one line four times before moving on, for only 4 misses, so the swap is kept.",
    },
    id: "loop-interchange",
    name: "Loop Interchange",
    category: "compilers",
    complexity: { time: "O(rows * cols)", space: "O(rows * cols + cache)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "read the loop nest and the row-major array shape",
        "for each i in the outer loop",
        "for each j in the inner loop",
        "line <- cache line of A[i][j]",
        "if line is cached, count a hit; else count a miss and load it",
        "missesOriginal <- total misses of the original order",
        "interchange the loops and repeat the same traversal",
        "missesSwapped <- total misses of the interchanged order",
        "keep the order with fewer misses",
        "done: report the chosen order and both miss counts",
    ],
};

export default module;
