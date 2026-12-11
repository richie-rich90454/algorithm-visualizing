/**
 * energy-distance-two-sample.ts - Energy Distance Two-Sample Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Energy distance measures how far apart two samples are using only pairwise
 * Euclidean distances. It is twice the average distance between a point of X
 * and a point of Y minus the average distance inside X and inside Y. It is
 * zero exactly when the two distributions coincide and grows as they separate.
 * A seeded permutation test turns it into a p-value by pooling the samples and
 * recomputing the statistic after shuffling the group labels.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(permutations * n^2) for n pooled values
 *   Space: O(n) for the pooled values and labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One bar per pooled value, colored by its current group label.
 *   - The shuffled assignment is redrawn on every permutation frame.
 *   - Metadata records the cross average, within averages, statistic, and p.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function meanAbsDifference(values: number[]): number {
    if (values.length < 2) {
        return 0;
    }
    let total = 0;
    for (let i = 0; i < values.length; i += 1) {
        for (let j = 0; j < values.length; j += 1) {
            if (i !== j) {
                total += Math.abs(values[i]! - values[j]!);
            }
        }
    }
    return total / (values.length * (values.length - 1));
}

function crossAbsDifference(x: number[], y: number[]): number {
    if (x.length === 0 || y.length === 0) {
        return 0;
    }
    let total = 0;
    for (const a of x) {
        for (const b of y) {
            total += Math.abs(a - b);
        }
    }
    return total / (x.length * y.length);
}

function energyDistance(x: number[], y: number[]): number {
    return 2 * crossAbsDifference(x, y) - meanAbsDifference(x) - meanAbsDifference(y);
}

function makeBars(pooled: number[], groups: number[]): VisualEntity[] {
    return pooled.map((value, index) => {
        const group = groups[index] ?? 0;
        const state: EntityState = group === 0 ? "active" : "comparing";
        return {
            id: `value-${index}`,
            type: "bar" as const,
            label: `${group === 0 ? "A" : "B"}:${value.toFixed(1)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, group, value },
        };
    });
}

/** Energy distance with a seeded permutation test. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { sampleX?: number[]; sampleY?: number[]; permutations?: number; seed?: number } | null
    ) ?? {};
    const sampleX = Array.isArray(task.sampleX)
        ? task.sampleX.filter((value) => typeof value === "number" && Number.isFinite(value))
        : [1.2, 2.0, 2.8, 3.5, 4.1];
    const sampleY = Array.isArray(task.sampleY)
        ? task.sampleY.filter((value) => typeof value === "number" && Number.isFinite(value))
        : [2.5, 3.1, 4.0, 4.9, 5.6, 6.2];
    const permutations = Math.max(1, Math.min(200, Math.floor(task.permutations ?? 24)));
    const seed = Math.floor(task.seed ?? 13);
    const random = mulberry32(seed);
    const pooled = [...sampleX, ...sampleY];
    const initialGroups = pooled.map((_value, index) => (index < sampleX.length ? 0 : 1));

    const observedCross = crossAbsDifference(sampleX, sampleY);
    const observedWithinX = meanAbsDifference(sampleX);
    const observedWithinY = meanAbsDifference(sampleY);
    const observed = 2 * observedCross - observedWithinX - observedWithinY;

    let stepNumber = 0;
    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Two samples of sizes ${sampleX.length} and ${sampleY.length}; running ${permutations} permutations with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            sizeX: sampleX.length,
            sizeY: sampleY.length,
            permutations,
            seed,
        },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Average cross distance between X and Y is ${observedCross.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { cross: Number(observedCross.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Average distance inside X is ${observedWithinX.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { withinX: Number(observedWithinX.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Average distance inside Y is ${observedWithinY.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { withinY: Number(observedWithinY.toFixed(6)) },
    };

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Observed energy distance is 2 * ${observedCross.toFixed(4)} - ${observedWithinX.toFixed(4)} - ${observedWithinY.toFixed(4)} = ${observed.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { observed: Number(observed.toFixed(6)) },
    };

    let count = 0;
    for (let permutation = 1; permutation <= permutations; permutation += 1) {
        const shuffled = [...pooled];
        for (let i = shuffled.length - 1; i > 0; i -= 1) {
            const j = Math.floor(random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
        }
        const groups = shuffled.map((_value, index) => (index < sampleX.length ? 0 : 1));
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(shuffled, groups),
            edges: [],
            description: `Permutation ${permutation}: shuffled the pooled values and reassigned the group labels.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { permutation, groups: [...groups] },
        };

        const permX = shuffled.slice(0, sampleX.length);
        const permY = shuffled.slice(sampleX.length);
        const statistic = energyDistance(permX, permY);
        if (statistic >= observed - 1e-12) {
            count += 1;
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(shuffled, groups),
            edges: [],
            description: `Permutation ${permutation}: statistic ${statistic.toFixed(4)}; ${count} of ${permutation} reached the observed value.`,
            codeLineNumber: 6,
            layout: "array",
            meta: {
                permutation,
                statistic: Number(statistic.toFixed(6)),
                count,
            },
        };
    }

    const pValue = (count + 1) / (permutations + 1);
    yield {
        stepNumber: stepNumber++,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Permutation p-value is (${count} + 1) / (${permutations} + 1) = ${pValue.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { count, permutations, pValue: Number(pValue.toFixed(6)) },
    };

    yield {
        stepNumber,
        entities: makeBars(pooled, initialGroups),
        edges: [],
        description: `Done: energy distance ${observed.toFixed(4)} with permutation p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: {
            observed: Number(observed.toFixed(6)),
            count,
            permutations,
            pValue: Number(pValue.toFixed(6)),
        },
    };
}

/** The energy distance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If two clouds of points come from the same distribution, then distances between clouds and distances within each cloud are all about the same size. If one cloud sits far from the other, the cross distances are systematically larger than the internal ones. Energy distance captures exactly that excess, and shuffling the labels tells us how large it gets by chance.",
        invariants: [
            "The energy distance is nonnegative.",
            "It equals zero exactly when the two empirical distributions coincide.",
            "Permuting the pooled values does not change the observed statistic.",
        ],
        correctness:
            "The statistic is a weighted integral of the squared difference between the two characteristic functions, which is why it is zero exactly when the distributions are equal and positive otherwise. Under the null hypothesis the pooled values are exchangeable, so every relabeling is equally likely and the permutation distribution is exact for the observed p-value, up to the Monte Carlo resolution of the seeded shuffles.",
        complexityRationale:
            "Each statistic evaluates every pair of pooled values, which is O(n^2), and the permutation loop repeats that count times. Only the pooled values and the current labels are stored, so space stays linear.",
        uses: [
            "Testing whether two feature samples come from the same distribution",
            "Comparing generated samples with real data in generative modeling",
            "A distance-based alternative to the Kolmogorov-Smirnov test in any dimension",
        ],
        references: [
            "Szekely and Rizzo, Testing for Equal Distributions in High Dimension, 2004",
            "Szekely and Rizzo, Energy Statistics: A Class of Statistics Based on Distances, 2013",
        ],
        workedExample:
            "With X = [1.2, 2.0, 2.8, 3.5, 4.1] and Y = [2.5, 3.1, 4.0, 4.9, 5.6, 6.2], the cross average is larger than either internal average, giving a positive energy distance. Shuffling the ten pooled values usually produces a smaller statistic because the labels no longer line up with the high and low values, so the p-value is small.",
    },
    id: "energy-distance-two-sample",
    name: "Energy Distance Two-Sample Test",
    category: "statistics-probability",
    complexity: { time: "O(permutations * n^2)", space: "O(n)" },
    defaultInput: {
        sampleX: [1.2, 2.0, 2.8, 3.5, 4.1],
        sampleY: [2.5, 3.1, 4.0, 4.9, 5.6, 6.2],
        permutations: 24,
        seed: 13,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the two samples and the number of permutations",
        "average the distances between every X and every Y",
        "average the distances between pairs within X",
        "average the distances between pairs within Y",
        "energy distance = twice the cross average minus both within averages",
        "for each permutation, shuffle the pooled values",
        "recompute the statistic and count values at least as large",
        "p-value = (count + 1) / (permutations + 1)",
        "done: report the observed statistic and p-value",
    ],
};

export default module;
