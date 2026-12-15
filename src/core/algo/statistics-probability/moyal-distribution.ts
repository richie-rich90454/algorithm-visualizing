/**
 * moyal-distribution.ts - Moyal Distribution PDF and CDF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Moyal distribution is a right-skewed continuous distribution on the
 * whole real line with density proportional to exp(-(x + exp(-x))/2). It
 * appears as the approximation to the Landau distribution for energy loss and
 * as a limit law in extreme-value and random-matrix settings. The cumulative
 * distribution has the compact form erfc(exp(-x/2)/sqrt(2)), and the mean and
 * variance are known constants involving Euler's gamma and pi squared.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m) for m grid points
 *   Space: O(m) for the density and distribution table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table of x, density f(x), and cumulative F(x).
 *   - The row being evaluated is yellow; finished rows are green.
 *   - meta carries the theoretical mean and variance plus the full table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);
const EULER_GAMMA = 0.5772156649015329;

/** Standard normal CDF via the Abramowitz-Stegun polynomial. */
function normalCdf(z: number): number {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const density = 0.3989422804014327 * Math.exp((-z * z) / 2);
    const tail =
        density *
        t *
        (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
}

/** Complementary error function derived from the normal CDF. */
function erfc(z: number): number {
    return 2 * (1 - normalCdf(z * Math.SQRT2));
}

/** Build the three-column table with one active row. */
function makeCells(
    xs: number[],
    pdfs: number[],
    cdfs: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const row = [xs[i] ?? 0, pdfs[i] ?? 0, cdfs[i] ?? 0];
        for (let col = 0; col < 3; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (i === active) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${i}-${col}`,
                type: "cell",
                label: (row[col] ?? 0).toFixed(5),
                value: row[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col, role: col },
            });
        }
    }
    return entities;
}

/** The Moyal distribution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { min?: number; max?: number; points?: number } | null) ?? {};
    const min = Number.isFinite(Number(task.min)) ? Number(task.min) : -3;
    const max = Number.isFinite(Number(task.max)) && Number(task.max) > min ? Number(task.max) : 8;
    const m = Math.min(200, Math.max(5, Math.floor(Number(task.points ?? 21)) || 21));
    const xs = Array.from({ length: m }, (_, i) => min + ((max - min) * i) / (m - 1));
    const pdfs = xs.map((x) => Math.exp(-0.5 * (x + Math.exp(-x))) / SQRT_TWO_PI);
    const cdfs = xs.map((x) => Math.min(1, Math.max(0, erfc(Math.exp(-x / 2) / Math.SQRT2))));
    const mean = Math.log(2) + EULER_GAMMA;
    const variance = (Math.PI * Math.PI) / 2;

    const meta = (added: number, done: boolean) => ({
        rows: m,
        cols: 3,
        min,
        max,
        mean: Number(mean.toFixed(6)),
        variance: Number(variance.toFixed(6)),
        added,
        xs: [...xs],
        pdfs: pdfs.map((value) => Number(value.toFixed(6))),
        cdfs: cdfs.map((value) => Number(value.toFixed(6))),
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Evaluate the Moyal density and distribution on ${m} points from ${min} to ${max}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `x = ${(xs[i] ?? 0).toFixed(3)}: density ${(pdfs[i] ?? 0).toFixed(5)}, cumulative ${(cdfs[i] ?? 0).toFixed(5)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `The cumulative probabilities follow erfc(exp(-x/2)/sqrt(2)) from ${(cdfs[0] ?? 0).toFixed(4)} to ${(cdfs[m - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Theoretical mean is log(2) + Euler gamma = ${mean.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Theoretical variance is pi^2/2 = ${variance.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, true),
        edges: [],
        description: "Done: report the density and cumulative probability table.",
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(m, true),
    };
}

/** The Moyal distribution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The Moyal density has a long right tail and a sharp left shoulder. For very negative x the exp(-x) term dominates and the density collapses; near zero it turns over; for large positive x the density decays like a Gaussian. This shape describes the fluctuations of energy loss and appears whenever a sum of many small positive contributions is approximated near its edge.",
        invariants: [
            "The density is positive everywhere and integrates to one.",
            "The cumulative distribution is monotone and approaches zero on the left and one on the right.",
            "The mean equals log(2) plus Euler's constant and the variance equals pi squared over two.",
        ],
        correctness:
            "The density is the derivative of the cumulative function erfc(exp(-x/2)/sqrt(2)). Differentiating with the chain rule gives the exponential form used here, which confirms that the two columns are consistent. The mean and variance follow from the moment generating function M(t) = 2^{t} Gamma(1 - t) for t below one, whose derivatives at zero give log(2) + gamma and pi squared over two respectively.",
        complexityRationale:
            "Each grid point needs one exponential and one error-function evaluation, so the table costs O(m) time and O(m) space. No iteration or sampling is involved.",
        uses: [
            "Modeling energy loss of charged particles",
            "Approximating the Landau distribution",
            "Extreme-value and random-matrix limit calculations",
        ],
        references: [
            "Moyal, Theory of Ionization Fluctuations, Philosophical Magazine, 1955",
            "Johnson, Kotz and Balakrishnan, Continuous Univariate Distributions, Volume 2",
        ],
        workedExample:
            "At x = 0 the density is exp(-1/2)/sqrt(2 pi), about 0.242, and the cumulative probability is erfc(1/sqrt(2)), about 0.317. At x = 4 the density has fallen to about 0.004 while the cumulative probability is already above 0.96, showing the long right tail.",
    },
    id: "moyal-distribution",
    name: "Moyal Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { min: -3, max: 8, points: 21 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid range and number of points",
        "density = exp(-(x + exp(-x))/2) / sqrt(2*pi)",
        "cumulative probability = erfc(exp(-x/2)/sqrt(2))",
        "report the theoretical mean log(2) + Euler gamma",
        "report the theoretical variance pi^2/2",
        "done: report the density and distribution table",
    ],
};

export default module;
