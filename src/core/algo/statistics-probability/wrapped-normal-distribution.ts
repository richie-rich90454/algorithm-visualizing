/**
 * wrapped-normal-distribution.ts - Wrapped Normal Distribution on the Circle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The wrapped normal distribution is what you get by taking a normal variable
 * on the line and folding it onto the circle modulo 2*pi. Its density at an
 * angle is the sum of the normal densities at every angle plus whole turns, and
 * its cumulative probability is the matching sum of normal CDF differences.
 * It is the maximum-entropy distribution for a given circular mean and
 * resultant length, and it plays the same central role on the circle that the
 * normal plays on the line.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * K) for m grid angles and K image terms
 *   Space: O(m) for the density and distribution table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table of angle theta, density f(theta), and CDF F(theta).
 *   - The angle being evaluated is yellow; finished rows are green.
 *   - meta carries the resultant length and the full table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;
const SQRT_TWO_PI = Math.sqrt(2 * Math.PI);
const IMAGES = 6;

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

/** Build the three-column table with one active row. */
function makeCells(
    thetas: number[],
    pdfs: number[],
    cdfs: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < thetas.length; i += 1) {
        const row = [thetas[i] ?? 0, pdfs[i] ?? 0, cdfs[i] ?? 0];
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

/** The wrapped normal generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { mu?: number; sigma?: number; points?: number } | null) ?? {};
    const mu = Number.isFinite(Number(task.mu)) ? Number(task.mu) : 1;
    const sigma = Number.isFinite(Number(task.sigma)) && Number(task.sigma) > 0 ? Number(task.sigma) : 0.6;
    const m = Math.min(200, Math.max(9, Math.floor(Number(task.points ?? 33)) || 33));
    const thetas = Array.from({ length: m }, (_, i) => (TWO_PI * i) / (m - 1));

    const pdfs = thetas.map((theta) => {
        let sum = 0;
        for (let k = -IMAGES; k <= IMAGES; k += 1) {
            const offset = theta - mu + TWO_PI * k;
            sum += Math.exp(-(offset * offset) / (2 * sigma * sigma));
        }
        return sum / (sigma * SQRT_TWO_PI);
    });
    const cdfs = thetas.map((theta) => {
        let sum = 0;
        for (let k = -IMAGES; k <= IMAGES; k += 1) {
            sum += normalCdf((theta - mu + TWO_PI * k) / sigma) - normalCdf((-mu + TWO_PI * k) / sigma);
        }
        return Math.min(1, Math.max(0, sum));
    });
    const resultant = Math.exp(-0.5 * sigma * sigma);
    const circularMean = ((mu % TWO_PI) + TWO_PI) % TWO_PI;

    const meta = (added: number, done: boolean) => ({
        rows: m,
        cols: 3,
        mu,
        sigma,
        images: IMAGES,
        resultant: Number(resultant.toFixed(6)),
        circularMean: Number(circularMean.toFixed(6)),
        added,
        thetas: [...thetas],
        pdfs: pdfs.map((value) => Number(value.toFixed(6))),
        cdfs: cdfs.map((value) => Number(value.toFixed(6))),
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, false),
        edges: [],
        description: `Wrapped normal with mean direction ${mu.toFixed(3)} and sigma ${sigma} on ${m} angles.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, false),
        edges: [],
        description: `Use ${2 * IMAGES + 1} image terms from -${IMAGES} to ${IMAGES} turns.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, false),
        edges: [],
        description: "Sum the normal density of theta - mu plus every whole turn.",
        codeLineNumber: 2,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(thetas, pdfs, cdfs, i, false),
            edges: [],
            description: `theta = ${(thetas[i] ?? 0).toFixed(3)}: density ${(pdfs[i] ?? 0).toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, false),
        edges: [],
        description: `Cumulative probabilities run from ${(cdfs[0] ?? 0).toFixed(4)} to ${(cdfs[m - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, false),
        edges: [],
        description: `Resultant length is exp(-sigma^2/2) = ${resultant.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(thetas, pdfs, cdfs, -1, true),
        edges: [],
        description: "Done: report the density and cumulative probability table.",
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(m, true),
    };
}

/** The wrapped normal module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Take a bell curve on the number line and wrap it around a clock face, gluing every point to the point one full turn away. An angle near the mean direction receives contributions from the central hump and from every copy one or more turns away, which is why the density is a sum rather than a single Gaussian. The tighter the spread, the more the wrapped curve looks like an ordinary bell on the circle; the wider the spread, the flatter it becomes.",
        invariants: [
            "The density is nonnegative and integrates to one over a full turn.",
            "The cumulative distribution is monotone and rises from zero to one across 2*pi.",
            "The resultant length equals exp(-sigma^2/2) and the mean direction is mu modulo 2*pi.",
        ],
        correctness:
            "Each image term integrates to the probability that the underlying normal variable falls in the interval shifted by a whole turn, and these intervals partition the line, so the sum integrates to one exactly. The cumulative probability at theta sums the normal CDF differences over the same partition, which telescopes to the probability that the wrapped variable lies before theta. The characteristic function of the wrapped normal is exp(i k mu - k^2 sigma^2/2), so the first circular moment has magnitude exp(-sigma^2/2) and argument mu, giving the stated resultant length and mean direction.",
        complexityRationale:
            "For each of m angles the density and CDF each add 2K+1 image terms, so the work is O(m K) with K fixed at six. The three-column table uses O(m) space.",
        uses: [
            "Modeling time-of-day or seasonal measurements",
            "Directional statistics with a Gaussian-like spread",
            "Protein backbone angles and other circular data",
        ],
        references: [
            "Mardia and Jupp, Directional Statistics, Chapter 3",
            "Fisher, Statistical Analysis of Circular Data, Section 3.5",
        ],
        workedExample:
            "With mu = 1 and sigma = 0.6 the resultant length is exp(-0.18), about 0.835, so the distribution is fairly concentrated. At theta = 1 the image sum is dominated by the central term, giving a density near 0.66, while at theta = 4, almost a half turn away, the density has dropped to a small fraction of that.",
    },
    id: "wrapped-normal-distribution",
    name: "Wrapped Normal Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m * K)", space: "O(m)" },
    defaultInput: { mu: 1, sigma: 0.6, points: 33 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the mean direction mu and the spread sigma",
        "choose the number of image terms K",
        "for each angle theta add the normal density of theta - mu + 2*pi*k",
        "divide the sum by sigma*sqrt(2*pi) to get the density",
        "add normal CDF differences for the cumulative probability",
        "report the resultant length exp(-sigma^2/2)",
        "done: report the density and distribution table",
    ],
};

export default module;
