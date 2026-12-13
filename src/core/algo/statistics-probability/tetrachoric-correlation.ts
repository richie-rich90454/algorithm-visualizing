/**
 * tetrachoric-correlation.ts - Tetrachoric Correlation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A two-by-two table often comes from cutting two continuous, jointly normal
 * variables at fixed thresholds. The tetrachoric correlation is the correlation
 * of that underlying normal pair, recovered by finding the value that makes the
 * bivariate normal probability of the upper-left cell match the observed count.
 * The margins fix the two thresholds, and a one-dimensional bisection finds the
 * correlation because the cell probability increases monotonically with it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * quadrature)
 *   Space: O(1) beyond the scalar state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The first row holds the four counts and their total.
 *   - The second row holds the thresholds, the target cell probability, the
 *     current correlation, and the bivariate probability it produces.
 *   - The third row holds the bracket and the final estimate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TableInput {
    a?: number;
    b?: number;
    c?: number;
    d?: number;
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26). */
export function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
        t *
        (0.254829592 +
            t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return 0.5 * (1 + sign * (1 - poly * Math.exp(-z * z)));
}

/** Inverse standard normal by bisection on the cumulative distribution. */
export function normalQuantile(probability: number): number {
    const target = Math.min(1 - 1e-9, Math.max(1e-9, probability));
    let lo = -8;
    let hi = 8;
    for (let i = 0; i < 80; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdf(mid) < target) {
            lo = mid;
        } else {
            hi = mid;
        }
    }
    return (lo + hi) / 2;
}

/** Bivariate normal probability P(X <= h and Y <= k) for correlation rho. */
export function bivariateNormalCdf(h: number, k: number, rho: number): number {
    const r = Math.min(0.999, Math.max(-0.999, rho));
    const low = Math.min(-10, h - 10);
    const intervals = 240;
    const width = (h - low) / intervals;
    const scale = Math.sqrt(1 - r * r);
    let sum = 0;
    for (let i = 0; i <= intervals; i += 1) {
        const x = low + i * width;
        const density = Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
        const conditional = normalCdf((k - r * x) / scale);
        const weight = i === 0 || i === intervals ? 1 : i % 2 === 1 ? 4 : 2;
        sum += weight * density * conditional;
    }
    return (sum * width) / 3;
}

function makeCells(overrides: Record<number, string>): VisualEntity[] {
    return Array.from({ length: 15 }, (_, index) => {
        const text = overrides[index];
        return {
            id: `cell-${index}`,
            type: "cell",
            label: text ?? "?",
            value: index,
            state: (text !== undefined ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(index / 5), col: index % 5 },
        };
    });
}

/** The tetrachoric correlation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TableInput | null) ?? {};
    const a = typeof task.a === "number" && task.a >= 0 ? task.a : 30;
    const b = typeof task.b === "number" && task.b >= 0 ? task.b : 10;
    const c = typeof task.c === "number" && task.c >= 0 ? task.c : 15;
    const d = typeof task.d === "number" && task.d >= 0 ? task.d : 45;
    const n = a + b + c + d;
    const h = normalQuantile((a + b) / n);
    const k = normalQuantile((a + c) / n);
    const target = a / n;

    const labels: Record<number, string> = {
        0: `a=${a}`,
        1: `b=${b}`,
        2: `c=${c}`,
        3: `d=${d}`,
        4: `n=${n}`,
    };
    let lo = -0.99;
    let hi = 0.99;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(labels),
        edges: [],
        description: `Read the two-by-two table: ${a}, ${b}, ${c}, ${d} for a total of ${n}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 3, cols: 5, a, b, c, d, n },
    };
    step += 1;

    labels[5] = `h=${h.toFixed(3)}`;
    labels[6] = `k=${k.toFixed(3)}`;
    labels[7] = `target=${target.toFixed(4)}`;
    yield {
        stepNumber: step,
        entities: makeCells(labels),
        edges: [],
        description: `The margins give thresholds ${h.toFixed(3)} and ${k.toFixed(3)}; the upper-left cell has probability ${target.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 3, cols: 5, a, b, c, d, n, h, k, target },
    };
    step += 1;

    labels[10] = `lo=${lo.toFixed(3)}`;
    labels[11] = `hi=${hi.toFixed(3)}`;
    yield {
        stepNumber: step,
        entities: makeCells(labels),
        edges: [],
        description:
            "Bracket the correlation between minus one and one; the cell probability is monotone in it.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { rows: 3, cols: 5, a, b, c, d, n, h, k, target, lo, hi },
    };
    step += 1;

    let rho = 0;
    let phi2 = 0;
    for (let iteration = 0; iteration < 12; iteration += 1) {
        rho = (lo + hi) / 2;
        phi2 = bivariateNormalCdf(h, k, rho);
        labels[8] = `rho=${rho.toFixed(4)}`;
        labels[9] = `phi2=${phi2.toFixed(4)}`;
        labels[12] = `iter=${iteration + 1}`;
        yield {
            stepNumber: step,
            entities: makeCells(labels),
            edges: [],
            description: `At correlation ${rho.toFixed(4)} the cell probability is ${phi2.toFixed(4)} against a target of ${target.toFixed(4)}.`,
            codeLineNumber: iteration === 0 ? 3 : 4,
            layout: "grid",
            meta: {
                rows: 3,
                cols: 5,
                a,
                b,
                c,
                d,
                n,
                h,
                k,
                target,
                lo,
                hi,
                rho,
                phi2,
                iteration: iteration + 1,
            },
        };
        step += 1;
        if (phi2 < target) {
            lo = rho;
        } else {
            hi = rho;
        }
    }

    const estimate = (lo + hi) / 2;
    const gap = hi - lo;
    labels[8] = `rho=${estimate.toFixed(5)}`;
    labels[9] = `phi2=${bivariateNormalCdf(h, k, estimate).toFixed(4)}`;
    labels[13] = `gap=${gap.toExponential(2)}`;
    yield {
        stepNumber: step,
        entities: makeCells(labels),
        edges: [],
        description: `The bracket is ${gap.toExponential(2)} wide, so the tetrachoric correlation is ${estimate.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 3, cols: 5, a, b, c, d, n, h, k, target, lo, hi, rho: estimate, phi2, gap },
    };
    step += 1;

    labels[14] = `rho*=${estimate.toFixed(4)}`;
    yield {
        stepNumber: step,
        entities: makeCells(labels),
        edges: [],
        description:
            "Done: the reported correlation reproduces the observed cell frequency under a latent normal model.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: 3, cols: 5, a, b, c, d, n, h, k, target, lo, hi, rho: estimate, phi2, gap },
    };
}

/** The tetrachoric correlation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two yes-no questions are often just thresholds on hidden continuous scores, like a medical test cutting a latent severity at a cutoff. If both hidden scores are jointly normal, the four cell counts carry enough information to reconstruct their correlation. The margins tell you where the cutoffs sit, and the one cell probability tells you how strongly the scores move together.",
        invariants: [
            "The estimated correlation always lies inside the final bracket.",
            "The bivariate probability at the estimate matches the observed cell proportion up to the bracket width.",
            "A table that factors into its margins returns a correlation of zero.",
        ],
        correctness:
            "For fixed thresholds, the derivative of the bivariate normal probability with respect to the correlation is the bivariate density, which is strictly positive everywhere, so the probability is strictly increasing. Bisection on a monotone function converges to the unique root of P(X <= h, Y <= k; rho) = a / n. The thresholds are the marginal quantiles, which is exactly the assumption that the table comes from dichotomizing a normal pair.",
        complexityRationale:
            "Each iteration evaluates one integral by composite Simpson with a fixed number of nodes, so the cost is the iteration count times the quadrature size. Only scalar quantities are stored, giving constant space.",
        uses: [
            "Item response theory for binary test items",
            "Estimating genetic correlation from dichotomous traits",
            "Meta-analysis of two-by-two outcome tables",
        ],
        references: [
            "Pearson, Mathematical Contributions to the Theory of Evolution, VII, 1900",
            "Drezner and Wesolowsky, On the Computation of the Bivariate Normal Integral, 1990",
        ],
        workedExample:
            "A balanced table with a = b = c = d = 25 has thresholds zero and target one quarter. At correlation zero the quadrant probability is exactly one quarter, so bisection stays at zero. Raising a to 40 and lowering c to 10 pushes the target above one quarter, so the estimate becomes positive.",
    },
    id: "tetrachoric-correlation",
    name: "Tetrachoric Correlation",
    category: "statistics-probability",
    complexity: { time: "O(iterations * quadrature)", space: "O(1)" },
    defaultInput: { a: 30, b: 10, c: 15, d: 45 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the four counts of the two-by-two table",
        "turn the margins into normal thresholds and the cell into a target",
        "bracket the correlation between minus one and one",
        "evaluate the bivariate normal probability at the midpoint",
        "keep the half whose probability still contains the target",
        "repeat until the bracket is narrow and report its midpoint",
        "done: return the tetrachoric correlation",
    ],
};

export default module;
