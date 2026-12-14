/**
 * count-vowels-permutation.ts - Count Vowels Permutation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count the strings of length n over the vowels a, e, i, o, u where each
 * vowel may only be followed by an allowed next vowel:
 *
 *   a -> e        e -> a, i        i -> a, e, o, u
 *   o -> i, u     u -> a
 *
 * With count[L][v] = valid length-L strings ending in v:
 *
 *   count[1][v] = 1
 *   count[L][v] = sum of count[L-1][u] over every u that may precede v
 *
 * The answer is the sum of count[n][v] over all five vowels.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are the five vowels; columns are string lengths 1 through n.
 *   - The cell being computed is YELLOW (comparing).
 *   - The previous-column cells it sums are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The transition graph is fixed, so the work per cell is constant.
 *   - The counts grow quickly; the full table is kept for display only.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const VOWELS = ["a", "e", "i", "o", "u"] as const;

/** Vowels that may appear immediately before the key vowel. */
const PREDECESSORS: Record<string, string[]> = {
    a: ["e", "i", "u"],
    e: ["a", "i"],
    i: ["e", "o"],
    o: ["i"],
    u: ["i", "o"],
};

/**
 * Render the count table as grid cells.
 *
 * @param dp Rows are vowels, columns are lengths.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(
    dp: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? (value > 0 ? "visited" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, vowel: VOWELS[row] ?? "", length: col + 1 },
            });
        }
    }
    return cells;
}

/**
 * The vowel-permutation counter.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Number.isInteger(task.n) && (task.n ?? 0) > 0 ? Math.min(task.n as number, 30) : 5;
    const dp: number[][] = VOWELS.map(() => new Array<number>(n).fill(0));
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Count length-${n} strings over a, e, i, o, u that respect the allowed vowel transitions.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, rows: VOWELS.length, cols: n },
    };
    step += 1;

    for (let v = 0; v < VOWELS.length; v += 1) {
        dp[v]![0] = 1;
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description:
            "Length 1: every single vowel is valid. Next-letter rules: a->e; e->a,i; i->a,e,o,u; o->i,u; u->a.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    for (let length = 2; length <= n; length += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map(VOWELS.map((_, row) => [`${row},${length - 2}`, "visited"] as [string, EntityState]))),
            edges: [],
            description: `Extend every length-${length - 1} string to length ${length}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, length },
        };
        step += 1;

        for (let v = 0; v < VOWELS.length; v += 1) {
            const vowel = VOWELS[v] ?? "a";
            const preds = PREDECESSORS[vowel] ?? [];
            let sum = 0;
            const states = new Map<string, EntityState>([[`${v},${length - 1}`, "comparing"]]);
            for (const u of preds) {
                const row = VOWELS.indexOf(u as (typeof VOWELS)[number]);
                const value = dp[row]?.[length - 2] ?? 0;
                sum += value;
                states.set(`${row},${length - 2}`, "highlight");
            }
            dp[v]![length - 1] = sum;
            yield {
                stepNumber: step,
                entities: makeCells(dp, states),
                edges: [],
                description: `count[${length}][${vowel}] = ${preds.join(" + ") || "0"} = ${sum} strings ending in "${vowel}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, length, vowel, value: sum },
            };
            step += 1;
        }
    }

    const answer = dp.reduce((acc, row) => acc + (row[n - 1] ?? 0), 0);
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map(VOWELS.map((_, row) => [`${row},${n - 1}`, "sorted"] as [string, EntityState]))),
        edges: [],
        description: `Done: summing the last column gives ${answer} valid strings of length ${n}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, answer },
    };
}

/** The vowel-permutation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-vowels-permutation",
    name: "Count Vowels Permutation",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up count[1][v] <- 1 for every vowel v: each single letter is a string",
        "allowed next letters: a->e; e->a,i; i->a,e,o,u; o->i,u; u->a",
        "for length L <- 2 to n and each vowel v",
        "count[L][v] <- sum of count[L-1][u] over vowels u that may be followed by v",
        "answer <- sum of count[n][v] over all vowels",
    ],
    education: {
        intuition:
            "A valid string is a walk on a tiny graph whose vertices are the five vowels. The number of length-L walks ending at a vowel is the sum of the length-(L-1) walks ending at each vowel that can step into it, which is a layered counting DP.",
        invariants: [
            "count[L][v] counts only strings of length L ending in v.",
            "Every counted string respects the transition rules between adjacent letters.",
            "Row sums never decrease as the length grows.",
        ],
        correctness:
            "Every length-L string ending in v is a length-(L-1) string ending in some allowed predecessor u followed by v. This decomposition is unique, so summing count[L-1][u] over the predecessors counts each string exactly once. The base case counts the one-letter strings, and induction on L proves the table, so the last column sums to the total.",
        complexityRationale:
            "There are 5n cells and each sums at most 4 predecessors, which is constant work per cell. The time is therefore O(n), and storing the table for the visualization costs O(n) space (O(1) if only two columns are kept).",
        uses: [
            "Counting paths in a small automaton",
            "Modeling sequences with local adjacency constraints",
            "A first example of layered counting DP",
        ],
        references: [
            "LeetCode problem 1220, Count Vowels Permutation",
            "Rosen, Discrete Mathematics and Its Applications, counting with recurrence relations",
        ],
        workedExample:
            "For n = 5 the last column is 21, 18, 12, 7, 10 for a, e, i, o, u, so the total is 68 valid strings.",
    },
};

export default module;
