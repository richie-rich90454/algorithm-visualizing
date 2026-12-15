/**
 * lentz-algorithm.ts – Modified Lentz Continued-Fraction Evaluation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A continued fraction b0 + a1/(b1 + a2/(b2 + ...)) has no closed-form
 * evaluation in general, and converging from the bottom is impossible for an
 * infinite expansion. Lentz's modified algorithm keeps two running
 * approximants, C and D, updates them with the next (a, b) pair, and
 * multiplies their product into the answer f. It converges quickly for many
 * classical fractions such as the ones for φ, √2, and π.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) – one constant amount of arithmetic per level
 *   Space: O(1) beyond the coefficient arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current level j is YELLOW (comparing).
 *   - The C and D approximants are PINK (active).
 *   - The running value f is GREEN once a level converges.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-0-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            b0?: number;
            a?: number[];
            b?: number[];
            epsilon?: number;
            maxIterations?: number;
        } | null) ?? {};
    const b0 = Number.isFinite(task.b0) ? (task.b0 as number) : 1;
    const a = Array.isArray(task.a) && task.a.length > 0 ? task.a : new Array<number>(10).fill(1);
    const b = Array.isArray(task.b) && task.b.length > 0 ? task.b : new Array<number>(10).fill(1);
    const epsilon = Number.isFinite(task.epsilon) ? Math.max(1e-15, task.epsilon as number) : 1e-12;
    const maxIterations = Math.min(40, Math.max(1, Math.trunc(task.maxIterations ?? 10)));
    const tiny = 1e-30;

    let step = 0;
    let f = b0 === 0 ? tiny : b0;
    let C = f;
    let D = 0;
    let j = 0;
    let delta = 1;
    let converged = false;

    const frame = (description: string, line: number): VisualFrame => ({
        stepNumber: step++,
        entities: [
            cell(0, `j=${j}`, j, "comparing"),
            cell(1, `C=${C.toPrecision(10)}`, C, "active"),
            cell(2, `D=${D.toPrecision(10)}`, D, "active"),
            cell(3, `delta=${delta.toPrecision(10)}`, delta, "highlight"),
            cell(4, `f=${f.toPrecision(12)}`, f, converged ? "sorted" : "idle"),
        ],
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { j, C, D, delta, f, converged, epsilon, maxIterations },
    });

    yield frame(`Evaluate b0 + a1/(b1 + a2/(b2 + ...)) with b0 = ${b0}.`, 0);
    yield frame(`Initialize f = ${f}, C = f, D = 0, and the tiny guard ${tiny}.`, 1);
    yield frame(`Levels j = 1, 2, ... up to ${maxIterations}.`, 2);

    for (j = 1; j <= maxIterations; j += 1) {
        const aj = a[j - 1] ?? 0;
        const bj = b[j - 1] ?? 0;
        D = bj + aj * D;
        if (D === 0) D = tiny;
        C = bj + aj / C;
        if (C === 0) C = tiny;
        yield frame(`Level ${j}: D = ${D.toPrecision(10)}, C = ${C.toPrecision(10)}.`, 3);
        D = 1 / D;
        yield frame(`Invert: D = ${D.toPrecision(10)}.`, 4);
        delta = C * D;
        f *= delta;
        yield frame(`delta = C·D = ${delta.toPrecision(10)}; f = ${f.toPrecision(12)}.`, 5);
        converged = Math.abs(delta - 1) < epsilon;
        yield frame(
            converged
                ? `|delta − 1| = ${Math.abs(delta - 1).toExponential(2)} < ${epsilon} – converged.`
                : `|delta − 1| = ${Math.abs(delta - 1).toExponential(2)} ≥ ${epsilon} – continue.`,
            6,
        );
        if (converged) break;
    }

    yield frame(`Done: f = ${f.toPrecision(15)} after ${j} level(s).`, 7);
}

const module: AlgorithmModule = {
    id: "lentz-algorithm",
    name: "Lentz's Algorithm",
    category: "math",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: {
        b0: 1,
        a: new Array<number>(40).fill(1),
        b: new Array<number>(40).fill(1),
        epsilon: 1e-12,
        maxIterations: 40,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read b0, the coefficient arrays a and b, and the tolerance ε",
        "initialize f ← b0, C ← b0, D ← 0",
        "for j = 1, 2, … up to the iteration limit",
        "  D ← b[j] + a[j]·D; C ← b[j] + a[j]/C (guard zeros with a tiny value)",
        "  D ← 1 / D (tiny initial denominator)",
        "  delta ← C·D; f ← f·delta",
        "  stop when |delta − 1| < ε",
        "done: f is the value of the continued fraction",
    ],
    education: {
        intuition:
            "A continued fraction is a stack of divisions, so its value is the limit of the nested expression. Lentz's modification tracks two approximations, C (from the top) and D (from the bottom), and multiplies their product into f at each level. When the product approaches 1, the fraction has settled.",
        invariants: [
            "C and D are never exactly zero because a tiny guard replaces any zero that appears.",
            "f after j levels equals the product of every delta seen so far times b0.",
            "delta approaches 1 exactly when the next level no longer changes the value.",
        ],
        correctness:
            "The algorithm is the standard recurrence for the convergents of a continued fraction, rewritten multiplicatively. If the fraction converges, the ratio of successive convergents tends to 1, which is exactly delta -> 1, so the stopping test is sound. The tiny guard only changes the path when a denominator is zero, which corresponds to a removable singularity of the fraction.",
        complexityRationale:
            "Each level performs a fixed number of multiplications and divisions, so j levels cost O(j) time. The state is four scalars plus the coefficient arrays, so the extra space is O(1).",
        uses: [
            "Evaluating continued fractions for special functions",
            "Computing φ, √2, and π through their classical expansions",
            "Numerically stable rational approximation in physics and engineering",
        ],
        references: [
            "Lentz, Generating Bessel functions in Mie scattering calculations using continued fractions, Applied Optics (1976)",
            "Press, Teukolsky, Vetterling, and Flannery, Numerical Recipes, Section 5.2",
            "Cuyt, Brezinski, and Verdonk, Nonlinear Methods in Numerical Analysis",
        ],
        workedExample:
            "For φ = 1 + 1/(1 + 1/(1 + ...)), b0 = 1 and every a and b is 1. Level 1 gives C = 2, D = 1, delta = 2, so f = 2; level 2 gives delta = 3/4 and f = 3/2; level 3 gives delta = 10/9 and f = 5/3; then 8/5, 13/8, and so on. Successive values approach 1.6180339887, the golden ratio.",
    },
};

export default module;
