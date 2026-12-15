/**
 * topp-leone-distribution.ts - Topp-Leone Distribution on the Unit Interval
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Topp-Leone distribution lives on the interval from zero to one and is
 * controlled by a single shape parameter alpha. Its cumulative distribution is
 * the alpha power of the symmetric kernel x(2-x), which rises from zero at the
 * left end to one at the right end. Increasing alpha pushes the mass toward
 * one, so the family ranges from a triangular shape at alpha equal to one to a
 * sharply right-skewed shape for large alpha. It is a useful simple model for
 * bounded proportions and a building block for bounded regression.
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
 *   - meta carries the shape, numerical moments, and the full table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

/** The Topp-Leone generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { alpha?: number; points?: number } | null) ?? {};
    const alpha = Number.isFinite(Number(task.alpha)) && Number(task.alpha) > 0 ? Number(task.alpha) : 2;
    const m = Math.min(200, Math.max(5, Math.floor(Number(task.points ?? 21)) || 21));
    const xs = Array.from({ length: m }, (_, i) => i / (m - 1));
    const kernels = xs.map((x) => x * (2 - x));
    const cdfs = kernels.map((kernel) => Math.min(1, Math.max(0, kernel ** alpha)));
    const pdfs = xs.map((x) => {
        if (x <= 0 || x >= 1) {
            return 0;
        }
        return 2 * alpha * x ** (alpha - 1) * (1 - x) * (2 - x) ** (alpha - 1);
    });

    let mass = 0;
    let firstMoment = 0;
    let secondMoment = 0;
    for (let i = 0; i < m - 1; i += 1) {
        const width = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
        const d0 = pdfs[i] ?? 0;
        const d1 = pdfs[i + 1] ?? 0;
        const x0 = xs[i] ?? 0;
        const x1 = xs[i + 1] ?? 0;
        mass += ((d0 + d1) / 2) * width;
        firstMoment += ((x0 * d0 + x1 * d1) / 2) * width;
        secondMoment += ((x0 * x0 * d0 + x1 * x1 * d1) / 2) * width;
    }
    const mean = mass > 0 ? firstMoment / mass : 0.5;
    const variance = mass > 0 ? secondMoment / mass - mean * mean : 0;

    const meta = (added: number, done: boolean) => ({
        rows: m,
        cols: 3,
        alpha,
        mean: Number(mean.toFixed(6)),
        variance: Number(Math.max(0, variance).toFixed(6)),
        added,
        xs: [...xs],
        kernels: kernels.map((value) => Number(value.toFixed(6))),
        pdfs: pdfs.map((value) => Number(value.toFixed(6))),
        cdfs: cdfs.map((value) => Number(value.toFixed(6))),
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Topp-Leone with shape alpha = ${alpha} on ${m} grid points.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `The symmetric kernel x(2-x) rises from 0 to 1 across the interval.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `x = ${(xs[i] ?? 0).toFixed(3)}: cumulative probability ${(cdfs[i] ?? 0).toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Densities from the closed form peak at ${Math.max(...pdfs).toFixed(5)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Numerical integration gives mean ${mean.toFixed(4)} and variance ${Math.max(0, variance).toFixed(4)}.`,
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

/** The Topp-Leone module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Start with the symmetric arch x(2-x), which is zero at both ends and one in the middle. Raising it to a power alpha bends the arch downward, so the cumulative curve stays low for longer and then climbs steeply near one. The density is the slope of that curve, which is why larger alpha produces a tall peak close to the right end and a long thin tail toward zero.",
        invariants: [
            "The cumulative distribution is monotone and runs from zero at x = 0 to one at x = 1.",
            "The kernel x(2-x) is symmetric about one half and lies between zero and one.",
            "The density is nonnegative and integrates to one on the unit interval.",
        ],
        correctness:
            "The kernel maps the unit interval onto itself and its alpha power is a valid CDF because it is nondecreasing, right-continuous, and reaches the correct endpoint values. Differentiating it gives the stated density by the product and chain rules. The density integrates to one because the CDF rises from zero to one, and the moments computed by the trapezoidal rule converge to the true moments as the grid is refined.",
        complexityRationale:
            "Each of m grid points needs a few powers and multiplications, so the table costs O(m) time and O(m) space. The moment integrals add one linear pass.",
        uses: [
            "Modeling bounded proportions and reliability lifetimes",
            "A parsimonious alternative to the beta distribution",
            "Bounded regression with a single shape parameter",
        ],
        references: [
            "Topp and Leone, A Family of J-Shaped Frequency Functions, JASA, 1955",
            "Kotz and van Dorp, Beyond Beta: Other Continuous Families of Distributions, Chapter 4",
        ],
        workedExample:
            "For alpha = 2 and x = 0.5 the kernel is 0.75, so the cumulative probability is 0.5625. The density there is 2 times 2 times 0.5 times 0.5 times 1.5, which is 1.5, so the curve is still rising quickly at the midpoint.",
    },
    id: "topp-leone-distribution",
    name: "Topp-Leone Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m)", space: "O(m)" },
    defaultInput: { alpha: 2, points: 21 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the shape alpha and the grid",
        "for each x compute the Topp-Leone kernel x(2-x)",
        "cumulative probability = kernel^alpha",
        "density = 2 alpha x^(alpha-1) (1-x) (2-x)^(alpha-1)",
        "integrate x times density for the mean and variance",
        "done: report the density and distribution table",
    ],
};

export default module;
