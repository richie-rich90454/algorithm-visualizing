/**
 * neyman-smooth-test.ts - Neyman's Smooth Goodness-of-Fit Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neyman's smooth test checks whether probability-integral values are
 * uniform. It projects the sample onto the orthonormal Legendre basis on the
 * unit interval: psi_j(u) = sqrt(2j + 1) P_j(2u - 1). Each component
 * V_j = (1 / sqrt(n)) sum_i psi_j(u_i) is asymptotically standard normal under
 * uniformity, so the sum of their squares is chi-square with k degrees of
 * freedom. Individual components point at the kind of departure: the second
 * detects shift, the third detects asymmetry, and the fourth detects heavy or
 * light shoulders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n k) for n values and k components
 *   Space: O(n + k) for the transformed sample and the components
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars start as the PIT values, then as centered values, then as one
 *     Legendre component at a time.
 *   - The last frames show the squared components and the chi-square decision.
 *   - Meta records every component, the statistic, and the critical value.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Five percent upper critical values of the chi-square law for 1 to 8 df. */
const CRITICAL_05 = [3.841, 5.991, 7.815, 9.488, 11.07, 12.592, 14.067, 15.507];

interface SmoothInput {
    n?: number;
    k?: number;
    seed?: number;
    values?: number[];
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

/** Legendre polynomial of the given order by the three-term recurrence. */
function legendre(z: number, order: number): number {
    if (order === 0) {
        return 1;
    }
    let previous = 1;
    let current = z;
    for (let j = 2; j <= order; j += 1) {
        const next = ((2 * j - 1) * z * current - (j - 1) * previous) / j;
        previous = current;
        current = next;
    }
    return current;
}

/** Orthonormal Legendre component values for a sample of PIT values. */
export function smoothStatistic(
    values: number[],
    k: number,
): { components: number[]; statistic: number } {
    const n = Math.max(1, values.length);
    const components: number[] = [];
    for (let j = 1; j <= k; j += 1) {
        let sum = 0;
        for (const value of values) {
            sum += Math.sqrt(2 * j + 1) * legendre(2 * value - 1, j);
        }
        components.push(sum / Math.sqrt(n));
    }
    const statistic = components.reduce((total, component) => total + component * component, 0);
    return { components, statistic };
}

function bars(values: number[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: value.toFixed(4),
        value,
        state: value < 0 ? "comparing" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Neyman smooth test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SmoothInput | null) ?? {};
    const n = Math.max(10, Math.min(400, typeof task.n === "number" ? Math.floor(task.n) : 40));
    const k = Math.max(1, Math.min(8, typeof task.k === "number" ? Math.floor(task.k) : 4));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 9;
    const random = mulberry32(seed);
    const values =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.map((value) => Math.min(1, Math.max(0, Number(value) || 0)))
            : Array.from({ length: n }, () => (random() + random()) / 2);
    const total = values.length;
    const centered = values.map((value) => 2 * value - 1);
    const components = Array.from({ length: k }, (_, index) => {
        const j = index + 1;
        let sum = 0;
        for (const value of values) {
            sum += Math.sqrt(2 * j + 1) * legendre(2 * value - 1, j);
        }
        return sum / Math.sqrt(total);
    });
    const squares = components.map((component) => component * component);
    const statistic = squares.reduce((sum, value) => sum + value, 0);
    const critical = CRITICAL_05[k - 1] ?? CRITICAL_05[CRITICAL_05.length - 1] ?? 0;
    const reject = statistic > critical;

    const baseMeta = { n: total, k, seed, values, centered, components, squares, statistic, critical, reject };
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(values.map(() => 0)),
        edges: [],
        description: `Set up the smooth test with ${total} probability-integral values and ${k} Legendre components.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...baseMeta, phase: "setup" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(values),
        edges: [],
        description: "Read the PIT values, which should look uniform when the model is correct.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...baseMeta, phase: "values" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(centered),
        edges: [],
        description: "Center each value by mapping u to 2u - 1 so the interval becomes symmetric around zero.",
        codeLineNumber: 2,
        layout: "array",
        meta: { ...baseMeta, phase: "center" },
    };
    step += 1;

    for (let j = 1; j <= k; j += 1) {
        const component = Array.from({ length: total }, (_, index) =>
            Math.sqrt(2 * j + 1) * legendre(centered[index] ?? 0, j),
        );
        yield {
            stepNumber: step,
            entities: bars(component),
            edges: [],
            description: `Evaluate the orthonormal Legendre component of order ${j} at every value.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...baseMeta, phase: "component", order: j },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(components),
        edges: [],
        description: `Sum each component and scale by 1 / sqrt(n): ${components.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...baseMeta, phase: "sums" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(squares),
        edges: [],
        description: `Square and add the components to obtain the statistic ${statistic.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...baseMeta, phase: "statistic" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(squares),
        edges: [],
        description: `Compare with the chi-square critical value ${critical.toFixed(3)} on ${k} degrees of freedom.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "decision" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(squares),
        edges: [],
        description: reject
            ? "Done: the PIT values depart from uniformity, so the fitted distribution is rejected."
            : "Done: the PIT values are consistent with uniformity, so the fitted distribution is retained.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...baseMeta, phase: "done" },
    };
}

/** The Neyman smooth test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a model is right, transforming the data through its CDF leaves uniform values. Any departure from uniformity shows up as structure, and structure can be decomposed along orthogonal shapes: a bump in the middle, a tilt, a lopsided shoulder, and so on. The smooth test measures how much of each shape is present and adds the squared amounts, so a few interpretable numbers replace a vague histogram glance.",
        invariants: [
            "Under uniformity each component has mean zero and unit variance asymptotically.",
            "The components are asymptotically independent, so their squared sum is chi-square.",
            "The statistic is nonnegative and grows when any component leaves zero.",
        ],
        correctness:
            "The Legendre polynomials are orthonormal under the uniform density, so the functions psi_j form an orthonormal basis of the mean-square space on the unit interval. Projecting the empirical measure onto the first k basis functions gives the components, each a scaled sum of independent zero-mean terms under H0. The multivariate central limit theorem gives joint normality with identity covariance, and the continuous mapping theorem turns the sum of squares into a chi-square variable with k degrees of freedom. Large values therefore indicate that the sample puts mass where the uniform does not.",
        complexityRationale:
            "Each of the k components touches all n values and evaluates one Legendre polynomial in O(j) work, giving O(n k^2) elementary operations, reported conservatively as O(n k). Storage is O(n) for the transformed sample and O(k) for the components.",
        uses: [
            "Goodness-of-fit checks after fitting a distribution",
            "Testing randomness of pseudo-random generators",
            "Diagnosing the shape of a calibration error",
        ],
        references: [
            "Neyman, Smooth Tests for Goodness of Fit, Skandinavisk Aktuarietidskrift, 1937",
            "Rayner and Best, Smooth Tests of Goodness of Fit, Oxford University Press, 1989",
            "Thas, Comparing Distributions, Springer, 2010",
        ],
        workedExample:
            "A sample drawn from the symmetric triangular distribution on the unit interval has E[P2(2U-1)] = -0.25, so with 40 values the second component is about sqrt(5) times -0.25 times sqrt(40) = -3.54. Its square alone is 12.5, already above the 9.488 critical value for four degrees of freedom, so the uniform hypothesis is rejected.",
    },
    id: "neyman-smooth-test",
    name: "Neyman Smooth Test",
    category: "statistics-probability",
    complexity: { time: "O(n k)", space: "O(n + k)" },
    defaultInput: { n: 40, k: 4, seed: 9 },
    visualType: "array",
    run,
    pseudocode: [
        "read n probability-integral values and the number of components k",
        "treat the values as uniforms under the null hypothesis",
        "center each value to z = 2u - 1",
        "evaluate the orthonormal Legendre component of each order",
        "sum each component over the sample and scale by 1 / sqrt(n)",
        "square the components and add them into the statistic",
        "compare the statistic with the chi-square critical value",
        "done: report the components and the decision",
    ],
};

export default module;
