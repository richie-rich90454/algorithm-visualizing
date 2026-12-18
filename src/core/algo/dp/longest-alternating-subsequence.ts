/**
 * longest-alternating-subsequence.ts – Longest Alternating Subsequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An alternating subsequence is one whose consecutive differences flip sign:
 * up, down, up, down, ... (or the reverse). Given a sequence a[0..n-1] we want
 * the longest such subsequence.
 *
 * Two DP arrays carry the answer:
 *
 *   up[i]   = longest alternating subsequence ending at i whose last move rose
 *   down[i] = longest alternating subsequence ending at i whose last move fell
 *
 *   up[i]   = max(1, down[j] + 1)  over j < i with a[j] < a[i]
 *   down[i] = max(1, up[j] + 1)    over j < i with a[j] > a[i]
 *
 * Equal neighbors never extend a state, so runs of equal values do not count
 * as alternations. The answer is the largest up[i] or down[i].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) for the table (O(n) with the sign-change scan)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Column 0 holds up[i] (↑), column 1 holds down[i] (↓).
 *   - The cell being written is YELLOW (comparing).
 *   - The earlier position it reads is PINK (highlight).
 *   - The best cell at the end is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Any strictly monotone run contributes at most two elements.
 *   - A subsequence of length two is alternating as soon as its values differ.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the two-column up/down table for a frame.
 *
 * @param up Upward-ending lengths.
 * @param down Downward-ending lengths.
 * @param states Optional `row,col` → state overrides.
 * @returns Cell entities with row/col metadata (grid layout).
 */
function makeCells(
    up: number[],
    down: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < up.length; row += 1) {
        for (let col = 0; col < 2; col += 1) {
            const value = col === 0 ? up[row] : down[row];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: `${col === 0 ? "↑" : "↓"}${value}`,
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The Longest Alternating Subsequence generator.
 *
 * @param input `{ values }` – the sequence.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const values = (Array.isArray(task.values) ? task.values : [1, 7, 4, 9, 2, 5]).slice(0, 40);
    const n = values.length;
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty sequence – the longest alternating subsequence is empty.",
            codeLineNumber: 7,
            layout: "grid",
            meta: { answer: 0 },
        };
        return;
    }

    const up: number[] = new Array<number>(n).fill(1);
    const down: number[] = new Array<number>(n).fill(1);
    let best = 1;

    yield {
        stepNumber: step,
        entities: makeCells(up, down),
        edges: [],
        description: `Every position starts a length-1 alternating subsequence: [${values.join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, answer: best },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < i; j += 1) {
            const ai = values[i] as number;
            const aj = values[j] as number;

            yield {
                stepNumber: step,
                entities: makeCells(
                    up,
                    down,
                    new Map<string, EntityState>([
                        [`${i},0`, "comparing"],
                        [`${i},1`, "comparing"],
                        [`${j},0`, "highlight"],
                        [`${j},1`, "highlight"],
                    ]),
                ),
                edges: [],
                description: `Compare a[${i}] = ${ai} with a[${j}] = ${aj}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, j, up: up[i], down: down[i] },
            };
            step += 1;

            if (aj < ai) {
                const candidate = (down[j] ?? 1) + 1;
                if (candidate > (up[i] ?? 1)) {
                    up[i] = candidate;
                    yield {
                        stepNumber: step,
                        entities: makeCells(
                            up,
                            down,
                            new Map<string, EntityState>([[`${i},0`, "comparing"]]),
                        ),
                        edges: [],
                        description: `a[${j}] < a[${i}] so up[${i}] <- down[${j}] + 1 = ${candidate}.`,
                        codeLineNumber: 4,
                        layout: "grid",
                        meta: { i, j, up: up[i], down: down[i] },
                    };
                    step += 1;
                }
            }

            if (aj > ai) {
                const candidate = (up[j] ?? 1) + 1;
                if (candidate > (down[i] ?? 1)) {
                    down[i] = candidate;
                    yield {
                        stepNumber: step,
                        entities: makeCells(
                            up,
                            down,
                            new Map<string, EntityState>([[`${i},1`, "comparing"]]),
                        ),
                        edges: [],
                        description: `a[${j}] > a[${i}] so down[${i}] <- up[${j}] + 1 = ${candidate}.`,
                        codeLineNumber: 5,
                        layout: "grid",
                        meta: { i, j, up: up[i], down: down[i] },
                    };
                    step += 1;
                }
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(up, down, new Map<string, EntityState>([[`${i},0`, "active"]])),
            edges: [],
            description: `up[${i}] = ${up[i]}: best alternating subsequence ending at ${values[i]} on a rise.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { i, up: up[i], down: down[i] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(up, down, new Map<string, EntityState>([[`${i},1`, "active"]])),
            edges: [],
            description: `down[${i}] = ${down[i]}: best alternating subsequence ending at ${values[i]} on a fall.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { i, up: up[i], down: down[i] },
        };
        step += 1;

        best = Math.max(best, up[i] ?? 1, down[i] ?? 1);
    }

    yield {
        stepNumber: step,
        entities: makeCells(up, down, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Best alternating length over all endpoints = ${best}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: best },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            up,
            down,
            new Map(
                up.map(
                    (value, i) =>
                        [`${i},0`, value === best ? "sorted" : "visited"] as [string, EntityState],
                ),
            ),
        ),
        edges: [],
        description: `Answer: longest alternating subsequence length = ${best}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer: best },
    };
}

/** The Longest Alternating Subsequence module, registered with the engine. */
const module: AlgorithmModule = {
    id: "longest-alternating-subsequence",
    name: "Longest Alternating Subsequence",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { values: [1, 7, 4, 9, 2, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up up[i] and down[i] for each position, both starting at 1",
        "up[i] <- longest alternating subsequence ending at i on an upward move",
        "down[i] <- longest alternating subsequence ending at i on a downward move",
        "for each i, scan earlier positions j < i",
        "if a[j] < a[i]: up[i] <- max(up[i], down[j] + 1)",
        "if a[j] > a[i]: down[i] <- max(down[i], up[j] + 1)",
        "track the best length over every up[i] and down[i]",
        "answer <- the maximum alternating length",
    ],
    education: {
        intuition:
            "Whether a subsequence can be extended depends only on the direction of its last move and the value it ended on. So keep two numbers per position: the best length ending there after a rise and after a fall. A rise can follow any fall on a smaller value; a fall can follow any rise on a larger value.",
        invariants: [
            "up[i] is the longest alternating subsequence ending at index i whose final step increased.",
            "down[i] is the longest alternating subsequence ending at index i whose final step decreased.",
            "Every entry is at least 1, the single-element subsequence.",
        ],
        correctness:
            "Take any alternating subsequence ending at i. Its final step is either a rise or a fall. If it is a rise, the previous element j is smaller and the prefix ends at j on a fall, so its length is at most down[j] + 1, which the recurrence considers. The fall case is symmetric. Induction over i shows up and down hold the exact optima, and the maximum over all endpoints is the global answer.",
        complexityRationale:
            "Each pair i, j is examined once for a constant number of operations, so the table costs O(n²) time and O(n) space. A single left-to-right scan that counts sign changes computes the same length in O(n), which is why the optimized complexity is linear.",
        uses: [
            "Detecting oscillation in time series and sensor streams",
            "Stock swing analysis where direction changes matter",
            "A warm-up for bitonic and up-down dynamic programs",
        ],
        references: [
            "LeetCode 376, 'Wiggle Subsequence'",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
            "Rivest, Leiserson, Cormen, and Stein, Introduction to Algorithms (DP chapter exercises)",
        ],
        workedExample:
            "For [1, 7, 4, 9, 2, 5] the whole array already alternates: 1 < 7 > 4 < 9 > 2 < 5, so the answer is 6. The DP records up = [1,2,2,4,2,6] and down = [1,1,3,1,5,5]; the largest entry is 6.",
    },
};

export default module;
