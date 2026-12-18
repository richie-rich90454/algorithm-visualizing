/**
 * barnard-exact-test.ts - Barnard's Exact Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Barnard's test compares two proportions in a two-by-two table without
 * conditioning on the margins. Unlike Fisher's exact test, it treats the
 * common success probability as a nuisance parameter and computes the tail
 * probability for every value of it, reporting the largest tail. That
 * supremum is the exact p-value under the unconditional model, which is more
 * powerful than the conditional Fisher test for many tables.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid * n1 * n2) to sweep every table for every nuisance value
 *   Space: O(grid) for the tail sums
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two-by-two table and the derived totals are cells in a grid.
 *   - Each frame sweeps one nuisance probability and reports its tail sum.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BarnardInput {
    table?: [number, number, number, number];
    grid?: number;
    alpha?: number;
}

/** Binomial coefficient for nonnegative integers. */
function choose(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 0; i < k; i += 1) result = (result * (n - i)) / (i + 1);
    return result;
}

/** Binomial probability mass. */
function binom(n: number, k: number, p: number): number {
    if (p <= 0) return k === 0 ? 1 : 0;
    if (p >= 1) return k === n ? 1 : 0;
    return choose(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
}

/** Build the grid cells for the table and the running statistics. */
function makeCells(
    a: number,
    b: number,
    c: number,
    d: number,
    observedDiff: number,
    pi: number | null,
    tail: number | null,
    fisher: number | null,
    barnard: number | null,
    revealed: number,
): VisualEntity[] {
    const n1 = a + b;
    const n2 = c + d;
    const entries: Array<[string, number, string]> = [
        ["a", a, "count"],
        ["b", b, "count"],
        ["c", c, "count"],
        ["d", d, "count"],
        ["n1", n1, "total"],
        ["n2", n2, "total"],
        ["diff", observedDiff, "stat"],
        ["pi", pi ?? 0, "nuisance"],
        ["fisher", fisher ?? 0, "p"],
        ["barnard", barnard ?? 0, "p"],
    ];
    return entries.map(([label, value, kind], index) => {
        const row = Math.floor(index / 2);
        const col = index % 2;
        let state: EntityState = "idle";
        if (index <= revealed) state = "sorted";
        if (index === revealed) state = "comparing";
        const text =
            kind === "count" || kind === "total"
                ? `${label}=${value}`
                : `${label}=${value.toFixed(4)}`;
        const display = index <= revealed ? text : `${label}=?`;
        return {
            id: `cell-${row}-${col}`,
            type: "cell",
            label:
                index === 9 && tail !== null && barnard === null
                    ? `tail=${tail.toFixed(4)}`
                    : display,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, kind },
        };
    });
}

/** The Barnard exact test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BarnardInput | null) ?? {};
    const table = Array.isArray(task.table) ? task.table : [7, 3, 2, 8];
    const count = (value: unknown): number =>
        Math.max(0, Math.min(200, Math.floor(Number(value) || 0)));
    const a = count(table[0]);
    const b = count(table[1]);
    const c = count(table[2]);
    const d = count(table[3]);
    const n1 = a + b;
    const n2 = c + d;
    const grid =
        typeof task.grid === "number" ? Math.min(200, Math.max(3, Math.floor(task.grid))) : 41;
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.05;
    const observedDiff = Math.abs((n1 === 0 ? 0 : a / n1) - (n2 === 0 ? 0 : c / n2));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, null, null, 0),
        edges: [],
        description: `Read the table with group sizes ${n1} and ${n2}; the observed absolute difference in proportions is not yet highlighted.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 5, cols: 2, a, b, c, d, n1, n2 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, null, null, 1),
        edges: [],
        description: `Observed absolute difference in proportions is ${observedDiff.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 5, cols: 2, observedDiff },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, null, null, 2),
        edges: [],
        description: `Sweep a grid of ${grid} nuisance success probabilities from near zero to near one.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: 5, cols: 2, grid },
    };
    step += 1;

    const piGrid: number[] = [];
    const tails: number[] = [];
    for (let g = 0; g < grid; g += 1) {
        const pi = (g + 0.5) / grid;
        piGrid.push(pi);
        let tail = 0;
        let tableProb = 0;
        for (let aa = 0; aa <= n1; aa += 1) {
            const probA = binom(n1, aa, pi);
            if (probA === 0) continue;
            for (let cc = 0; cc <= n2; cc += 1) {
                const stat = Math.abs((n1 === 0 ? 0 : aa / n1) - (n2 === 0 ? 0 : cc / n2));
                const prob = probA * binom(n2, cc, pi);
                if (stat >= observedDiff - 1e-12) tail += prob;
                if (aa === a && cc === c) tableProb = prob;
            }
        }
        tails.push(tail);
        yield {
            stepNumber: step,
            entities: makeCells(a, b, c, d, observedDiff, pi, tail, null, null, 7),
            edges: [],
            description: `pi=${pi.toFixed(4)}: observed table has probability ${tableProb.toFixed(5)} and the extreme tail is ${tail.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: 5, cols: 2, pi, tail, tableProb },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            a,
            b,
            c,
            d,
            observedDiff,
            piGrid[0] ?? 0,
            Math.max(...tails),
            null,
            null,
            7,
        ),
        edges: [],
        description: `Tail sums collected over the grid range from ${Math.min(...tails).toFixed(4)} to ${Math.max(...tails).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: 5, cols: 2, tails },
    };
    step += 1;

    const barnard = tails.length === 0 ? 0 : Math.max(...tails);
    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, null, barnard, 7),
        edges: [],
        description: `The supremum over the nuisance parameter is the Barnard p-value ${barnard.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 5, cols: 2, barnard },
    };
    step += 1;

    // Conditional Fisher exact test on the fixed margins for comparison.
    const total = n1 + n2;
    const successes = a + c;
    const observedProb =
        (choose(n1, a) * choose(n2, c)) / Math.max(1e-300, choose(total, successes));
    let fisher = 0;
    const lo = Math.max(0, successes - n2);
    const hi = Math.min(n1, successes);
    for (let aa = lo; aa <= hi; aa += 1) {
        const prob =
            (choose(n1, aa) * choose(n2, successes - aa)) /
            Math.max(1e-300, choose(total, successes));
        if (prob <= observedProb + 1e-12) fisher += prob;
    }
    fisher = Math.min(1, fisher);

    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, fisher, barnard, 8),
        edges: [],
        description: `Conditional Fisher exact p-value is ${fisher.toFixed(4)} for comparison.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: 5, cols: 2, fisher },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(a, b, c, d, observedDiff, null, null, fisher, barnard, 9),
        edges: [],
        description: `Finished: Barnard p=${barnard.toFixed(4)}, Fisher p=${fisher.toFixed(4)}; ${barnard < alpha ? "reject" : "keep"} the null at alpha=${alpha}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { rows: 5, cols: 2, barnard, fisher, piGrid, tails, alpha },
    };
}

/** The Barnard exact test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When two groups have different success rates, an exact test asks how surprising the table is. Fisher's test fixes both margins, which can be conservative. Barnard instead lets the common success rate vary and takes the worst case over it, so the reported p-value is the largest tail possible and the test gains power.",
        invariants: [
            "For every nuisance value, the tail sums probabilities of tables at least as extreme as the observed one, so it lies between zero and one.",
            "The Barnard p-value is the maximum of those tails and is therefore at least as large as each individual tail.",
            "With fixed group sizes, the total probability over all tables equals one for every nuisance value.",
        ],
        correctness:
            "Under the null the two groups share one success probability, but that probability is unknown. Maximizing the tail over it gives an upper bound on the type-one error for any true value, which is exactly the definition of an exact unconditional p-value. Enumerating every table with the given group sizes covers the whole sample space, so the tail is exact for each nuisance value rather than an approximation.",
        complexityRationale:
            "There are (n1 + 1) times (n2 + 1) possible tables. Each of the grid nuisance values visits them all, so the time is the product of the grid size and the two group sizes. Only one tail per grid point is kept.",
        uses: [
            "Comparing two small samples of binary outcomes",
            "Clinical trials with rare events where the normal approximation fails",
            "A power-improving alternative to Fisher's exact test",
        ],
        references: [
            "Barnard, A New Test for 2x2 Tables, Nature, 1945",
            "Fisher, The Design of Experiments, 1935",
        ],
        workedExample:
            "For the table [[7, 3], [2, 8]] the two proportions are 0.7 and 0.2, a difference of 0.5. Sweeping the common success rate, the extreme tail peaks near the value that best explains the data, and that peak is the Barnard p-value. The conditional Fisher test returns a slightly larger p-value because fixing the margins discards information.",
    },
    id: "barnard-exact-test",
    name: "Barnard's Exact Test",
    category: "statistics-probability",
    complexity: { time: "O(grid * n1 * n2)", space: "O(grid)" },
    defaultInput: { table: [7, 3, 2, 8], grid: 41, alpha: 0.05 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two-by-two table and the group sizes",
        "compute the observed difference in proportions",
        "choose a grid of nuisance success probabilities",
        "for each grid value, weight every possible table by its binomial probability",
        "sum the weights of tables at least as extreme as the observed one",
        "record the largest tail sum over the grid",
        "compute the conditional Fisher exact p-value for comparison",
        "done: report both p-values",
    ],
};

export default module;
