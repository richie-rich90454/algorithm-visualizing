/**
 * boschloo-exact-test.ts - Boschloo's Exact Test for Two Proportions
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Boschloo's test compares two independent binomial samples without relying
 * on the large-sample chi-square approximation. It uses the two-sided Fisher
 * exact p-value of a table as a test statistic, then computes the probability
 * of seeing a table at least as extreme under a candidate common success
 * probability. Maximizing that probability over the nuisance parameter gives
 * an exact p-value that is uniformly at least as powerful as Fisher's test.
 * Because the nuisance parameter is not conditioned away, the test avoids the
 * conservatism of Fisher's exact test.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid * n1 * n2 * min(n1, n2))
 *   Space: O(grid) for the recorded rejection probabilities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per grid value of the common probability p.
 *   - Its height is the probability of a table as extreme as the observed one.
 *   - The running maximum is highlighted as the candidate exact p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MAX_TABLE = 40;
const FACTORIAL: number[] = [1];
for (let value = 1; value <= MAX_TABLE; value += 1) {
    FACTORIAL[value] = (FACTORIAL[value - 1] ?? 1) * value;
}

function choose(n: number, k: number): number {
    if (k < 0 || k > n || n < 0) return 0;
    return (FACTORIAL[n] ?? 0) / ((FACTORIAL[k] ?? 1) * (FACTORIAL[n - k] ?? 1));
}

/** Hypergeometric probability of a table with fixed row and first-column totals. */
function hypergeometric(x1: number, n1: number, n2: number, column1: number): number {
    const x2 = column1 - x1;
    if (x2 < 0 || x2 > n2) return 0;
    const denominator = choose(n1 + n2, column1);
    if (denominator === 0) return 0;
    return (choose(n1, x1) * choose(n2, x2)) / denominator;
}

/** Two-sided Fisher exact p-value for the table with x1 and x2 successes. */
function fisherTwoSided(x1: number, x2: number, n1: number, n2: number): number {
    const column1 = x1 + x2;
    const observed = hypergeometric(x1, n1, n2, column1);
    let total = 0;
    const lower = Math.max(0, column1 - n2);
    const upper = Math.min(n1, column1);
    for (let a = lower; a <= upper; a += 1) {
        const probability = hypergeometric(a, n1, n2, column1);
        if (probability <= observed + 1e-12) total += probability;
    }
    return Math.min(1, total);
}

function binomialPmf(k: number, n: number, p: number): number {
    if (p <= 0) return k === 0 ? 1 : 0;
    if (p >= 1) return k === n ? 1 : 0;
    return choose(n, k) * Math.pow(p, k) * Math.pow(1 - p, n - k);
}

function makeNodes(grid: number[], rejection: number[], maxIndex: number, current: number): VisualEntity[] {
    return grid.map((p, index) => {
        let state: EntityState = "idle";
        if (index === maxIndex) {
            state = "highlight";
        } else if (index === current) {
            state = "comparing";
        } else if (index < current) {
            state = "visited";
        }
        return {
            id: `p-${index}`,
            type: "node" as const,
            label: `p=${p.toFixed(2)}: ${(rejection[index] ?? 0).toFixed(4)}`,
            value: rejection[index] ?? 0,
            state,
            x: p,
            y: rejection[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { gridIndex: index, p, rejection: rejection[index] ?? 0 },
        };
    });
}

/** The Boschloo generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            successes1?: number;
            trials1?: number;
            successes2?: number;
            trials2?: number;
            gridPoints?: number;
        } | null
    ) ?? {};
    const n1 = Math.min(MAX_TABLE / 2, Math.max(1, Math.floor(Number(task.trials1 ?? 8)) || 8));
    const n2 = Math.min(MAX_TABLE / 2, Math.max(1, Math.floor(Number(task.trials2 ?? 8)) || 8));
    const x1 = Math.min(n1, Math.max(0, Math.floor(Number(task.successes1 ?? 6)) || 0));
    const x2 = Math.min(n2, Math.max(0, Math.floor(Number(task.successes2 ?? 2)) || 0));
    const gridPoints = Math.min(101, Math.max(11, Math.floor(Number(task.gridPoints ?? 41)) || 41));
    // shortcut: the exact supremum over p is approximated on a finite grid; raise gridPoints for more precision.
    const grid = Array.from({ length: gridPoints }, (_value, index) => index / (gridPoints - 1));
    const rejection = new Array<number>(gridPoints).fill(0);
    const observedFisher = fisherTwoSided(x1, x2, n1, n2);
    let runningMax = -1;
    let maxIndex = -1;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(grid, rejection, maxIndex, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            successes1: x1,
            trials1: n1,
            successes2: x2,
            trials2: n2,
            observedFisher,
            runningMax,
            maxP: grid[maxIndex] ?? 0,
            grid: [...grid],
            rejectionProbabilities: [...rejection],
            ...extra,
        },
    });

    yield frame(`Read the two samples: ${x1} of ${n1} and ${x2} of ${n2}.`, 0, -1);
    step += 1;

    yield frame(`The observed table has two-sided Fisher p-value ${observedFisher.toFixed(5)}.`, 1, -1, {
        table: [x1, n1 - x1, x2, n2 - x2],
    });
    step += 1;

    for (let index = 0; index < gridPoints; index += 1) {
        const p = grid[index] ?? 0;
        yield frame(`Consider the common success probability p = ${p.toFixed(3)}.`, 2, index);
        step += 1;

        let total = 0;
        for (let a = 0; a <= n1; a += 1) {
            for (let b = 0; b <= n2; b += 1) {
                if (fisherTwoSided(a, b, n1, n2) <= observedFisher + 1e-12) {
                    total += binomialPmf(a, n1, p) * binomialPmf(b, n2, p);
                }
            }
        }
        rejection[index] = total;
        yield frame(
            `At p = ${p.toFixed(3)}, tables as extreme as the observed one have total probability ${total.toFixed(5)}.`,
            3,
            index,
            { currentP: p, currentRejection: total },
        );
        step += 1;

        if (total > runningMax) {
            runningMax = total;
            maxIndex = index;
        }
        yield frame(
            `Running maximum is ${runningMax.toFixed(5)} at p = ${(grid[maxIndex] ?? 0).toFixed(3)}.`,
            4,
            index,
        );
        step += 1;
    }

    yield frame(`Done: Boschloo's exact p-value is ${runningMax.toFixed(5)}.`, 5, gridPoints, {
        pValue: runningMax,
        complete: true,
    });
}

/** The Boschloo module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fisher's exact test conditions on both margins of the two-by-two table, which assumes the column totals carry no information. That assumption is safe but can cost power, especially with small samples. Boschloo keeps Fisher's p-value as a measure of extremeness, then asks how likely such an extreme table is under the best-case common success rate. Taking the largest probability over that rate gives a valid p-value without the extra conditioning.",
        invariants: [
            "The observed Fisher p-value is fixed before the grid search begins.",
            "Each grid rejection probability is a sum of binomial probabilities over disjoint tables, so it lies in [0, 1].",
            "The reported p-value is the largest rejection probability seen on the grid.",
        ],
        correctness:
            "Under the null hypothesis the two samples share some success probability p. For any fixed p, the probability that the Fisher statistic is at most the observed value is a valid tail probability, so it is a p-value. Maximizing a family of valid p-values over p is still valid because the event is evaluated at the true p, whose tail probability is no larger than the maximum. Hence the maximized value controls the type I error rate.",
        complexityRationale:
            "For each of G grid values, every one of the (n1 + 1)(n2 + 1) tables is scored with a Fisher p-value that costs O(min(n1, n2)). That gives O(G n1 n2 min(n1, n2)) time. Only the G rejection probabilities are stored across frames, so space is O(G).",
        uses: [
            "Comparing two small binomial samples exactly",
            "A/B tests with low traffic or rare conversions",
            "Clinical trials with a binary endpoint and small arms",
        ],
        references: [
            "Boschloo, Raised Conditional Level of Significance for the 2x2-table when Testing the Equality of Two Probabilities, Statistica Neerlandica, 1970",
            "Lydersen, Fagerland, and Laake, Recommended Tests for Association in 2x2 Tables, Statistics in Medicine, 2009",
        ],
        workedExample:
            "Suppose 6 of 8 treated subjects improve versus 2 of 8 controls. The observed table has a two-sided Fisher p around 0.13. Sweeping the common success probability from 0 to 1, the largest probability of a table that extreme is about 0.06 near p = 0.5. Boschloo therefore reports roughly 0.06, roughly half of Fisher's p, because it does not condition on the observed column total.",
    },
    id: "boschloo-exact-test",
    name: "Boschloo's Exact Test",
    category: "statistics-probability",
    complexity: { time: "O(grid * n1 * n2 * min(n1, n2))", space: "O(grid)" },
    defaultInput: {
        successes1: 6,
        trials1: 8,
        successes2: 2,
        trials2: 8,
        gridPoints: 41,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the two samples and form the observed two-by-two table",
        "compute the observed two-sided Fisher exact p-value",
        "for each candidate common probability p on a grid",
        "sum the binomial probability of every table whose Fisher p is no larger than observed",
        "track the largest such sum over the grid",
        "done: report Boschloo's exact p-value",
    ],
};

export default module;
