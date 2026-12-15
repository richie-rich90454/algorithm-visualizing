/**
 * yule-simon-distribution.ts - Yule-Simon Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Yule-Simon distribution is the heavy-tailed law of a preferential
 * attachment process. Start with one ball of one color; at each draw either
 * create a new color with probability alpha / (alpha + total) or pick an
 * existing color with probability proportional to its count. The number of
 * balls of a given color follows p(k) = alpha * B(k, alpha + 1), a power law
 * for large k that models word frequencies, city sizes, and species counts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K + S * K) for K buckets and S samples
 *   Space: O(K) for the PMF, CDF, and empirical counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A two-row grid: the theoretical PMF and the empirical frequency.
 *   - The bucket currently being computed or drawn is active.
 *   - Completed buckets turn green, and the final frame reports the mean.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeCells(
    pmf: number[],
    freq: number[],
    current: number,
    row: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < 2; r += 1) {
        for (let k = 0; k < pmf.length; k += 1) {
            const value = r === 0 ? pmf[k]! : freq[k]!;
            let state: EntityState = "idle";
            if (r === 0 && (done || k < current)) state = "sorted";
            if (r === 1 && freq[k]! > 0) state = "visited";
            if (k === current && r === row) state = "active";
            entities.push({
                id: `cell-${r}-${k}`,
                type: "cell" as const,
                label: r === 0 ? `p ${value.toFixed(3)}` : `f ${value.toFixed(3)}`,
                value,
                state,
                x: 0, y: 0, width: 0, height: 0,
                metadata: { row: r, k: k + 1 },
            });
        }
    }
    return entities;
}

/** The Yule-Simon generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { alpha?: number; maxK?: number; samples?: number; seed?: number } | null) ?? {};
    const alpha = typeof task.alpha === "number" && task.alpha > 0 ? task.alpha : 1.5;
    const maxK = typeof task.maxK === "number" && task.maxK >= 3 ? Math.floor(task.maxK) : 12;
    const sampleCount = typeof task.samples === "number" && task.samples >= 1 ? Math.floor(task.samples) : 30;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const rng = makeRng(seed);

    const pmf: number[] = new Array(maxK).fill(0);
    const cdf: number[] = new Array(maxK).fill(0);
    const counts: number[] = new Array(maxK).fill(0);
    const freq: number[] = new Array(maxK).fill(0);
    let totalBalls = 1;
    let colorCount = 1;
    const colorCounts: number[] = [1];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(pmf, freq, -1, 0, false),
        edges: [],
        description: `Read shape alpha = ${alpha}, ${maxK} buckets, ${sampleCount} samples, seed ${seed}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq] },
    };
    step += 1;

    pmf[0] = alpha / (alpha + 1);
    cdf[0] = pmf[0]!;
    yield {
        stepNumber: step,
        entities: makeCells(pmf, freq, 0, 0, false),
        edges: [],
        description: `p(1) = alpha / (alpha + 1) = ${pmf[0]!.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq] },
    };
    step += 1;

    for (let index = 1; index < maxK; index += 1) {
        if (index === 1) {
            yield {
                stepNumber: step,
                entities: makeCells(pmf, freq, index, 0, false),
                edges: [],
                description: "Fill the remaining buckets with the PMF recurrence.",
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq] },
            };
            step += 1;
        }
        pmf[index] = pmf[index - 1]! * index / (index + alpha + 1);
        yield {
            stepNumber: step,
            entities: makeCells(pmf, freq, index, 0, false),
            edges: [],
            description: `p(${index + 1}) = p(${index}) * ${index} / (${index} + alpha + 1) = ${pmf[index]!.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq] },
        };
        step += 1;
        cdf[index] = cdf[index - 1]! + pmf[index]!;
        yield {
            stepNumber: step,
            entities: makeCells(pmf, freq, index, 0, false),
            edges: [],
            description: `Cumulative probability through bucket ${index + 1}: ${cdf[index]!.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq] },
        };
        step += 1;
    }

    for (let sample = 0; sample < sampleCount; sample += 1) {
        const u = rng();
        let color: number;
        if (u < alpha / (alpha + totalBalls)) {
            color = colorCount;
            colorCounts.push(1);
            colorCount += 1;
        } else {
            let target = u * (alpha + totalBalls) - alpha;
            color = 0;
            while (color < colorCount - 1 && target >= (colorCounts[color] ?? 0)) {
                target -= colorCounts[color] ?? 0;
                color += 1;
            }
            colorCounts[color] = (colorCounts[color] ?? 0) + 1;
        }
        totalBalls += 1;
        if (color < maxK) counts[color] = (counts[color] ?? 0) + 1;
        for (let k = 0; k < maxK; k += 1) freq[k] = (counts[k] ?? 0) / (sample + 1);
        yield {
            stepNumber: step,
            entities: makeCells(pmf, freq, Math.min(color, maxK - 1), 1, false),
            edges: [],
            description: `Draw ${sample + 1}: color ${color + 1} selected; ${totalBalls} balls across ${colorCount} colors.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                rows: 2, cols: maxK, alpha, sample: sample + 1, color: color + 1, colors: colorCount,
                pmf: [...pmf], cdf: [...cdf], freq: [...freq],
            },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells(pmf, freq, Math.min(color, maxK - 1), 1, false),
            edges: [],
            description: `Empirical frequency of color ${color + 1} is now ${(freq[Math.min(color, maxK - 1)] ?? 0).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: {
                rows: 2, cols: maxK, alpha, sample: sample + 1, colors: colorCount,
                pmf: [...pmf], cdf: [...cdf], freq: [...freq],
            },
        };
        step += 1;
    }

    const mean = pmf.reduce((acc, p, index) => acc + p * (index + 1), 0);
    yield {
        stepNumber: step,
        entities: makeCells(pmf, freq, maxK, 0, true),
        edges: [],
        description: `Done: truncated mean ${mean.toFixed(4)}, theoretical mean ${alpha > 1 ? (alpha / (alpha - 1)).toFixed(4) : "infinite"}; ${colorCount} colors seen.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 2, cols: maxK, alpha, pmf: [...pmf], cdf: [...cdf], freq: [...freq],
            mean, theoreticalMean: alpha > 1 ? alpha / (alpha - 1) : Number.POSITIVE_INFINITY,
            colors: colorCount, counts: [...counts],
        },
    };
}

/** The Yule-Simon module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Rich-get-richer processes produce heavy tails. A new color appears at a steady rate, but an existing color attracts new balls in proportion to how many it already has, so a few colors grow enormous while a long tail stays small. The Yule-Simon law is the exact distribution of a color's size and interpolates between a mild and a very heavy tail as alpha changes.",
        invariants: [
            "Every probability is positive and the PMF sums to at most one over the displayed buckets.",
            "The CDF is nondecreasing and equals the running sum of the PMF.",
            "The empirical frequencies are counts divided by the number of draws so far.",
        ],
        correctness:
            "The recurrence p(k+1) = p(k) * k / (k + alpha + 1) follows from the Beta identity B(k+1, alpha+1) / B(k, alpha+1) = k / (k + alpha + 1), so the computed PMF equals alpha * B(k, alpha + 1). The urn simulation is the definition of the Yule process, so its counts estimate the same law by construction.",
        complexityRationale:
            "Building K PMF entries costs K constant-time steps, and each of S samples scans at most K colors in the worst case, giving O(K + S * K). The PMF, CDF, and count arrays each need O(K) storage.",
        uses: [
            "Modeling word frequencies and vocabulary growth",
            "Fitting city sizes, species abundance, and citation counts",
            "Generating synthetic heavy-tailed data",
        ],
        references: [
            "Yule, A Mathematical Theory of Evolution, 1925",
            "Simon, On a Class of Skew Distribution Functions, 1955",
        ],
        workedExample:
            "With alpha = 1.5, p(1) = 1.5 / 2.5 = 0.6 and p(2) = 0.6 * 1 / (1 + 2.5) = 0.171. The theoretical mean is alpha / (alpha - 1) = 3, and a short urn run concentrates draws on the first few colors.",
    },
    id: "yule-simon-distribution",
    name: "Yule-Simon Distribution",
    category: "statistics-probability",
    complexity: { time: "O(K + S * K)", space: "O(K)" },
    defaultInput: { alpha: 1.5, maxK: 12, samples: 30, seed: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "read shape alpha, the maximum k, sample count, and seed",
        "set p(1) = alpha / (alpha + 1)",
        "for k = 1 to K - 1",
        "  p(k+1) = p(k) * k / (k + alpha + 1)",
        "  add p(k) to the cumulative distribution",
        "draw samples from the seeded preferential-attachment urn",
        "update the empirical frequency of each color",
        "report the PMF, CDF, mean, and empirical frequencies",
    ],
};

export default module;
