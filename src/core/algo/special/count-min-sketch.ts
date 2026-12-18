/**
 * count-min-sketch.ts – Count-Min Sketch
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A count-min sketch estimates how many times a key has been seen using far
 * less memory than exact counting. It keeps a matrix of w×d counters, one row
 * per hash function. Each sighting increments one counter per row; an estimate
 * is the minimum counter value across the rows (which bounds the over-count).
 * The estimate never under-counts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Update / estimate: O(d)
 *   Space:             O(w·d)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The counter matrix is shown.
 *   - The d cells consulted for an estimate are highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Estimate from the minimum of d counters" is the idea.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Sketch dimensions. */
const W = 5;
const D = 3;

/** Simple hashes for the d rows. */
function hashRow(key: string, row: number): number {
    let h = 0;
    for (const char of key) {
        h = (h * 31 + char.charCodeAt(0) + row * 97) >>> 0;
    }
    return h;
}

/**
 * The Count-Min Sketch generator.
 *
 * @param input `{ keys, probe }` – keys to count and a key to estimate.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { keys?: string[]; probe?: string } | null) ?? {};
    const keys = task.keys ?? ["a", "b", "a", "c", "a", "b"];
    const probe = task.probe ?? "a";

    let step = 0;
    const counters = Array.from({ length: D }, () => new Array<number>(W).fill(0));

    const makeCells = (active: Array<[number, number]> = []): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        counters.forEach((row, r) => {
            row.forEach((value, c) => {
                cells.push({
                    id: `cell-${r}-${c}`,
                    type: "cell" as const,
                    label: String(value),
                    value,
                    state: active.some(([ar, ac]) => ar === r && ac === c)
                        ? "comparing"
                        : ((value ? "sorted" : "unvisited") as EntityState),
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            });
        });
        return cells;
    };

    // Frame 0: the empty counter matrix.
    yield {
        stepNumber: step,
        entities: makeCells(),
        edges: [],
        description: `Count-min sketch (${D} rows × ${W} columns) – counting [${keys.join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { w: W, d: D },
    };
    step += 1;

    // Count each key.
    for (const key of keys) {
        const cells: Array<[number, number]> = [];
        for (let r = 0; r < D; r += 1) {
            cells.push([r, hashRow(key, r) % W]);
        }
        yield {
            stepNumber: step,
            entities: makeCells(cells),
            edges: [],
            description: `Hashed "${key}" to one counter per row.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { w: W, d: D },
        };
        step += 1;
        for (const [r, c] of cells) {
            counters[r][c] = (counters[r][c] ?? 0) + 1;
        }
        yield {
            stepNumber: step,
            entities: makeCells(cells),
            edges: [],
            description: `Item ${step} of ${keys.length}: incremented one counter per row for "${key}".`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { w: W, d: D },
        };
        step += 1;
    }

    // Estimate the probe key.
    const active: Array<[number, number]> = [];
    const estimates: number[] = [];
    for (let r = 0; r < D; r += 1) {
        const c = hashRow(probe, r) % W;
        active.push([r, c]);
        estimates.push(counters[r][c] ?? 0);
    }
    const estimate = Math.min(...estimates);

    yield {
        stepNumber: step,
        entities: makeCells(active),
        edges: [],
        description: `Probe "${probe}" hashes to one counter per row: [${estimates.join(", ")}].`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { w: W, d: D },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(active),
        edges: [],
        description: `Estimate is the minimum of the row counters: ${estimate}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { w: W, d: D, estimate },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(active),
        edges: [],
        description: `Exact count is ${keys.filter((k) => k === probe).length}; the sketch never undercounts.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { w: W, d: D, estimate },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(active),
        edges: [],
        description: `Done: frequency estimate for "${probe}" is ${estimate}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { w: W, d: D, estimate },
    };
}

/** The Count-Min Sketch module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A count-min sketch estimates item frequencies with sub-linear memory. It keeps d rows of counters, each with its own hash function; seeing an item increments one counter per row. To estimate a frequency, take the minimum of that item's d counters. Hash collisions can only inflate counts, so the minimum is the least inflated estimate available.",
        invariants: [
            "Every counter holds the true count of some item plus non-negative collision noise.",
            "The estimate never undercounts an item's true frequency.",
            "Each update touches exactly one counter per row.",
        ],
        correctness:
            "A counter for item x equals x's true count plus the counts of colliding items, so it is always at least the true count; taking the minimum across rows therefore cannot undercount. With d = ln(1/delta) rows and w = e/epsilon columns, the overestimate is bounded by epsilon times the stream length with probability at least 1 - delta.",
        complexityRationale:
            "Each update and estimate computes d hashes and touches d counters, O(d) time independent of stream length. The counter table holds w·d values, O(w·d) space, far smaller than exact counts over a large universe.",
        uses: [
            "Network flow and traffic measurement",
            "Counting frequent items in web clickstreams",
            "N-gram statistics in natural language processing",
            "Per-key request-rate tracking at large scale",
        ],
        references: [
            "Cormode and Muthukrishnan, An Improved Data Stream Summary: The Count-Min Sketch and its Applications, 2004",
            "Muthukrishnan, Data Streams: Algorithms and Applications, 2005",
        ],
        workedExample:
            'With 3 rows of 5 counters and stream a,b,a,c,a,b, each sighting of "a" increments one cell per row, three times total. Probing "a" reads its three cells and returns their minimum. If no collision inflated them, the minimum is 3, matching the exact count of three; if one cell was bumped to 4 by a colliding key, the minimum still returns 3.',
    },
    id: "count-min-sketch",
    name: "Count-Min Sketch",
    category: "data-structures",
    complexity: { time: "O(d)", space: "O(w·d)" },
    defaultInput: { keys: ["a", "b", "a", "c", "a", "b"], probe: "a" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize DxW counter table with all zeros",
        "hash each key to one counter per row",
        "for each stream key increment its D counters",
        "probe key hashes to D counter positions",
        "estimate equals the minimum of the D counters",
        "estimated count never undercounts the truth",
        "done: frequency estimate reported for the probe",
    ],
};

export default module;
