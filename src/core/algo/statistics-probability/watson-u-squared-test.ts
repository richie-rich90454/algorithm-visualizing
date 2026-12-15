/**
 * watson-u-squared-test.ts - Watson's U-Squared Circular Uniformity Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Watson's U-squared test asks whether angles on a circle are spread
 * uniformly. It normalizes each angle to a fraction of the full turn, sorts
 * them, and measures how far the empirical distribution strays from the
 * uniform diagonal. Unlike the Kolmogorov-Smirnov statistic it does not single
 * out a starting point, so rotating every angle leaves the statistic unchanged.
 * A small p-value means the angles cluster somewhere on the circle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort the n angles
 *   Space: O(n) for the normalized values and the squared deviations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the sorted normalized angles, then each squared deviation.
 *   - The current term is yellow; the final statistic bars are green.
 *   - meta carries the normalized values, U-squared, and the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_ANGLES = [0.1, 0.3, 0.5, 1.2, 1.5, 2.0, 5.8, 6.0];
const TWO_PI = 2 * Math.PI;

/** Build bars for a list of values. */
function makeBars(values: number[], active: number, prefix: string): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState =
            active >= 0 && index === active ? "comparing" : active === -2 ? "sorted" : "idle";
        return {
            id: `${prefix}-${index}`,
            type: "bar" as const,
            label: `${index + 1}:${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

/** The Watson U-squared generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { angles?: number[] } | null) ?? {};
    const angles =
        Array.isArray(task.angles) && task.angles.length >= 2
            ? task.angles.map((value) => Number(value)).filter((value) => Number.isFinite(value))
            : DEFAULT_ANGLES;
    const n = Math.max(2, angles.length);
    const u = angles
        .map((angle) => ((angle % TWO_PI) + TWO_PI) % TWO_PI / TWO_PI)
        .sort((a, b) => a - b);
    const uBar = u.reduce((sum, value) => sum + value, 0) / n;
    const terms = u.map((value, index) => {
        const position = index + 1;
        const empirical = (2 * position - 1) / (2 * n);
        return (value - empirical) ** 2;
    });
    const termSum = terms.reduce((sum, value) => sum + value, 0);
    const centered = n * (uBar - 0.5) ** 2;
    const uSquared = Math.max(0, termSum - centered + 1 / (12 * n));

    let pValue = 0;
    for (let k = 1; k <= 50; k += 1) {
        pValue += (k % 2 === 1 ? 1 : -1) * Math.exp(-2 * k * k * Math.PI * Math.PI * uSquared);
    }
    pValue = Math.min(1, Math.max(0, 2 * pValue));

    const meta = (phase: string, extra: Record<string, number | string | number[] | boolean> = {}) => ({
        phase,
        n,
        u: u.map((value) => Number(value.toFixed(6))),
        uBar: Number(uBar.toFixed(6)),
        terms: terms.map((value) => Number(value.toFixed(6))),
        termSum: Number(termSum.toFixed(6)),
        centered: Number(centered.toFixed(6)),
        uSquared: Number(uSquared.toFixed(6)),
        pValue: Number(pValue.toFixed(8)),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Read ${n} angles and reduced each one modulo 2*pi.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta("setup", { angles: [...angles] }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(u, -1, "u"),
        edges: [],
        description: `Normalized by 2*pi and sorted; the mean normalized value is ${uBar.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta("sorted"),
    };
    step += 1;

    let running = 0;
    for (let i = 0; i < n; i += 1) {
        running += terms[i] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(terms, i, "term"),
            edges: [],
            description: `Point ${i + 1}: squared deviation ${(terms[i] ?? 0).toFixed(5)}, running sum ${running.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta("term", { activeIndex: i, running: Number(running.toFixed(6)) }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars([centered], -1, "centered"),
        edges: [],
        description: `Subtract the centering term n(u-bar - 1/2)^2 = ${centered.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta("centered"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([uSquared], -1, "u2"),
        edges: [],
        description: `Adding 1/(12n) gives Watson's U-squared = ${uSquared.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta("statistic"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([pValue], -1, "p"),
        edges: [],
        description: `The asymptotic series gives p = ${pValue.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta("p-value"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([uSquared, pValue], -2, "final"),
        edges: [],
        description: `Done: ${pValue < 0.05 ? "the angles are not uniform" : "there is no strong evidence against uniformity"}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta("done", { uniform: pValue >= 0.05 }),
    };
}

/** The Watson U-squared module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Plot the sorted angles as points on a cumulative curve from zero to one. If the angles were uniform that curve would hug the straight diagonal. Watson's statistic squares the gap between the curve and the diagonal at every point, then removes the part of the gap that comes from the curve sitting slightly above or below the diagonal overall. Because only gaps matter, choosing a different zero angle cannot change the answer.",
        invariants: [
            "The normalized values lie in [0, 1) and are sorted.",
            "The statistic is invariant under rotating every angle by the same amount.",
            "The squared deviations are nonnegative, and U-squared is nonnegative after the centering correction.",
        ],
        correctness:
            "The empirical distribution function of the normalized angles is compared with the uniform diagonal at the midpoints (2i-1)/(2n). The sum of squared deviations measures the total discrepancy, and subtracting n times the squared mean offset removes the component that depends on where the circle was cut. The remaining statistic is the rotation-invariant Cramer-von Mises distance on the circle, whose asymptotic distribution has the survival series 2 times the alternating sum of exp(-2 k^2 pi^2 u). Integrating the empirical process gives exactly this quadratic form.",
        complexityRationale:
            "Sorting the n normalized angles dominates at O(n log n). Computing the deviations and the series is linear in n plus a fixed fifty terms. The arrays of normalized values and terms each use O(n) space.",
        uses: [
            "Testing whether event directions or times of day are uniform",
            "Checking circular residuals in directional statistics",
            "Detecting clustering of orientations in biology or geology",
        ],
        references: [
            "Watson, Goodness-of-Fit Tests on a Circle, Biometrika, 1961",
            "Mardia and Jupp, Directional Statistics, Chapter 6",
        ],
        workedExample:
            "Eight angles that all fall in the first third of the circle produce a cumulative curve that rises far above the diagonal early on. The squared deviations are large, the centering term is small, and U-squared is well above the 5 percent critical value of about 0.187, so uniformity is rejected.",
    },
    id: "watson-u-squared-test",
    name: "Watson's U-Squared Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { angles: DEFAULT_ANGLES },
    visualType: "array",
    run,
    pseudocode: [
        "read the angles and reduce each one modulo 2*pi",
        "divide by 2*pi and sort the values u_(1) <= ... <= u_(n)",
        "add (u_(i) - (2i-1)/(2n))^2",
        "subtract n (u-bar - 1/2)^2",
        "add the small-sample term 1/(12n) to get U-squared",
        "p = 2 sum (-1)^(k-1) exp(-2 k^2 pi^2 U-squared)",
        "done: small p means the angles are not uniform on the circle",
    ],
};

export default module;
