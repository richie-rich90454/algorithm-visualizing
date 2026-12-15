/**
 * nemenyi-test.ts - Nemenyi Post-Hoc Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * After a Friedman test rejects equal treatment effects in a randomized block
 * design, the Nemenyi procedure decides which treatments differ. It ranks the
 * treatments inside every block, averages those ranks over blocks, and declares
 * two treatments different when their average ranks differ by more than the
 * critical difference
 *     CD = q_alpha * sqrt(k (k + 1) / (6 N)),
 * where k is the number of treatments, N is the number of blocks, and q_alpha
 * is the studentized range value for infinitely many error degrees of freedom.
 * The module builds a seeded data set, ranks it, and flags every significant
 * pair.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N k log k + k^2) for ranking each block and comparing pairs
 *   Space: O(N k) for the data and ranks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each treatment is a bar; its height is the current rank or average rank.
 *   - Treatments statistically indistinguishable from the best stay highlighted.
 *   - Meta records the data, the ranks, the critical value, and the pairs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Studentized range critical values divided by sqrt(2), five percent level. */
const Q_05 = [1.96, 2.343, 2.569, 2.728, 2.85, 2.949, 3.031, 3.102, 3.164];

interface NemenyiInput {
    treatments?: number;
    blocks?: number;
    seed?: number;
    alpha?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Rank a row ascending with 1 for the smallest value. */
function rankRow(row: number[]): number[] {
    const order = row.map((value, index) => ({ value, index }));
    order.sort((a, b) => a.value - b.value);
    const ranks = Array.from({ length: row.length }, () => 0);
    order.forEach((entry, position) => {
        ranks[entry.index] = position + 1;
    });
    return ranks;
}

function bars(
    values: number[],
    states: EntityState[],
    metadata: Array<Record<string, number | string | boolean>>,
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: metadata[index] ?? {},
    }));
}

/** The Nemenyi generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NemenyiInput | null) ?? {};
    const k = Math.max(3, Math.min(10, typeof task.treatments === "number" ? Math.floor(task.treatments) : 4));
    const blocks = Math.max(3, Math.min(60, typeof task.blocks === "number" ? Math.floor(task.blocks) : 10));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 13;
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.05;
    const random = mulberry32(seed);

    const data = Array.from({ length: blocks }, (_, block) =>
        Array.from({ length: k }, (_, treatment) => {
            const u1 = Math.max(1e-12, random());
            const u2 = random();
            const noise = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
            return 0.2 * treatment + noise + 0.05 * block;
        }),
    );
    const ranks = data.map((row) => rankRow(row));
    const averageRanks = Array.from({ length: k }, (_, treatment) =>
        ranks.reduce((sum, row) => sum + (row[treatment] ?? 0), 0) / blocks,
    );
    const qAlpha = Q_05[k - 2] ?? 3.164;
    const criticalDifference = qAlpha * Math.sqrt((k * (k + 1)) / (6 * blocks));

    const pairs: Array<{ a: number; b: number; difference: number; significant: boolean }> = [];
    for (let a = 0; a < k; a += 1) {
        for (let b = a + 1; b < k; b += 1) {
            const difference = Math.abs((averageRanks[a] ?? 0) - (averageRanks[b] ?? 0));
            pairs.push({ a, b, difference, significant: difference > criticalDifference });
        }
    }
    const best = averageRanks.indexOf(Math.min(...averageRanks));

    const baseMeta = { k, blocks, seed, alpha, data, ranks, averageRanks, qAlpha, criticalDifference };
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(
            Array.from({ length: k }, () => 0),
            Array.from({ length: k }, () => "idle"),
            Array.from({ length: k }, (_, treatment) => ({ treatment })),
        ),
        edges: [],
        description: `Set up ${k} treatments in ${blocks} blocks from seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            (ranks[0] ?? []).map((value) => value),
            (ranks[0] ?? []).map(() => "comparing"),
            Array.from({ length: k }, (_, treatment) => ({
                treatment,
                rank: ranks[0]?.[treatment] ?? 0,
            })),
        ),
        edges: [],
        description: `Rank the ${k} treatments inside every block; block one gives ranks ${(ranks[0] ?? []).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...baseMeta, phase: "rank" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            averageRanks,
            averageRanks.map(() => "active"),
            averageRanks.map((value, treatment) => ({ treatment, average: value })),
        ),
        edges: [],
        description: `Average the ranks over blocks: ${averageRanks.map((value) => value.toFixed(2)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...baseMeta, phase: "average" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            averageRanks,
            averageRanks.map(() => "visited"),
            averageRanks.map((value, treatment) => ({ treatment, average: value })),
        ),
        edges: [],
        description: `Look up the studentized range value ${qAlpha} for ${k} treatments at the five percent level.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...baseMeta, phase: "critical-value" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            averageRanks,
            averageRanks.map(() => "sorted"),
            averageRanks.map((value, treatment) => ({ treatment, average: value })),
        ),
        edges: [],
        description: `The critical difference is ${qAlpha} times sqrt(${k} times ${k + 1} over ${6 * blocks}) = ${criticalDifference.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...baseMeta, phase: "critical-difference" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            averageRanks,
            averageRanks.map((value, treatment) =>
                Math.abs(value - (averageRanks[best] ?? 0)) > criticalDifference ? "error" : "highlight",
            ),
            averageRanks.map((value, treatment) => ({
                treatment,
                average: value,
                withinBest: Math.abs(value - (averageRanks[best] ?? 0)) <= criticalDifference,
            })),
        ),
        edges: [],
        description: `Compare every pair: ${pairs.filter((pair) => pair.significant).length} of ${pairs.length} differences exceed the critical difference.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...baseMeta, phase: "compare", pairs, best },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            averageRanks,
            averageRanks.map(() => "path"),
            averageRanks.map((value, treatment) => ({ treatment, average: value })),
        ),
        edges: [],
        description: `Done: treatment ${best + 1} ranks best, and ${pairs
            .filter((pair) => pair.significant)
            .map((pair) => `${pair.a + 1}-${pair.b + 1}`)
            .join(", ") || "no pair"} differ significantly.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "done", pairs, best },
    };
}

/** The Nemenyi module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Friedman test says that at least one treatment differs but not which. Nemenyi turns each block into a ranking, averages the ranks, and asks whether two averages are farther apart than chance would explain. The yardstick is the same studentized range used for Tukey's test, adapted to rank averages, so the comparison is simultaneous and controls the family-wise error.",
        invariants: [
            "Within each block the ranks are a permutation of 1 through k.",
            "The average ranks sum to k (k + 1) / 2, so their mean is (k + 1) / 2.",
            "The critical difference grows with k and shrinks as more blocks are added.",
        ],
        correctness:
            "Under the null hypothesis all treatments are exchangeable, so each block's ranks are uniformly random permutations and the average rank vector has a known covariance. The Nemenyi statistic for a pair, scaled by sqrt(6N / (k(k+1))), is asymptotically distributed as the studentized range with k means and infinite error degrees of freedom. Comparing each absolute rank difference with q_alpha times the scaling constant therefore keeps the family-wise error at alpha. The module computes the ranks, the scaling, and every pair exactly as the formula states.",
        complexityRationale:
            "Ranking one block of k values takes O(k log k), so all N blocks take O(N k log k). Comparing the k(k+1)/2 pairs is O(k^2), and the stored data and ranks occupy O(N k).",
        uses: [
            "Comparing classifiers across multiple data sets",
            "Choosing among several treatments after a blocked experiment",
            "Nonparametric multiple comparisons with a control or all pairs",
        ],
        references: [
            "Nemenyi, Distribution-Free Multiple Comparisons, PhD thesis, Princeton University, 1963",
            "Demšar, Statistical Comparisons of Classifiers over Multiple Data Sets, Journal of Machine Learning Research, 2006",
            "Hollander, Wolfe, and Chicken, Nonparametric Statistical Methods, 3rd edition",
        ],
        workedExample:
            "With k = 4 treatments and N = 10 blocks the critical difference at the five percent level is 2.569 times sqrt(20 / 60) = 2.569 times 0.577 = 1.483. Two treatments whose average ranks are 1.2 and 3.8 differ by 2.6, far beyond that yardstick, so they are declared significantly different.",
    },
    id: "nemenyi-test",
    name: "Nemenyi Test",
    category: "statistics-probability",
    complexity: { time: "O(N k log k + k^2)", space: "O(N k)" },
    defaultInput: { treatments: 4, blocks: 10, seed: 13, alpha: 0.05 },
    visualType: "array",
    run,
    pseudocode: [
        "read the number of treatments k and blocks N",
        "rank the treatments inside each block",
        "average the ranks over all blocks",
        "look up the studentized range value q_alpha",
        "compute the critical difference from q_alpha, k, and N",
        "compare every pair of average ranks",
        "done: report the significant pairs",
    ],
};

export default module;
