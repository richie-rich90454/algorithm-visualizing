/**
 * gompertz-distribution.ts - Gompertz Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gompertz distribution has a hazard that grows exponentially with time,
 * which makes it a natural model for aging and for growth that slows toward an
 * asymptote. With shape eta and scale b its survival, density, and cumulative
 * functions on x >= 0 are
 *
 *     S(x) = exp( -(eta / b) * (exp(b x) - 1) )
 *     f(x) = eta * exp(b x) * S(x)
 *     F(x) = 1 - S(x),      hazard h(x) = eta * exp(b x).
 *
 * The module evaluates the curve on a grid and then computes the mean,
 * variance, median, and entropy by numerical integration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m + q) for m grid points and q quadrature nodes
 *   Space: O(m) for the displayed curve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the density at each grid point as it is evaluated.
 *   - The current point is yellow; recorded points are green.
 *   - meta carries the CDF, hazard, and the integrated summary statistics.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface GompertzInput {
    eta?: number;
    b?: number;
    points?: number;
}

/** Composite Simpson rule for a function on [a, b] with an even number of panels. */
function simpson(f: (x: number) => number, a: number, b: number, panels: number): number {
    const n = panels % 2 === 0 ? panels : panels + 1;
    const width = (b - a) / n;
    let sum = f(a) + f(b);
    for (let i = 1; i < n; i += 1) {
        sum += f(a + i * width) * (i % 2 === 0 ? 2 : 4);
    }
    return (sum * width) / 3;
}

/** Smallest x after which the survival function is negligible. */
function tailPoint(eta: number, b: number): number {
    const survival = (x: number): number => Math.exp(-(eta / b) * (Math.exp(b * x) - 1));
    let high = 1;
    while (survival(high) > 1e-12 && high < 1000) {
        high *= 2;
    }
    return high;
}

/** Build bars for the density values recorded so far. */
function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar",
        label: `x=${index}: ${value.toFixed(4)}`,
        value,
        state: index === active ? "comparing" : "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Gompertz distribution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GompertzInput | null) ?? {};
    const eta = typeof task.eta === "number" && task.eta > 0 ? task.eta : 0.5;
    const b = typeof task.b === "number" && task.b > 0 ? task.b : 0.3;
    const points = Math.max(
        2,
        Math.min(500, Math.floor(typeof task.points === "number" ? task.points : 11)),
    );

    const survival = (x: number): number => Math.exp(-(eta / b) * (Math.exp(b * x) - 1));
    const density = (x: number): number => eta * Math.exp(b * x) * survival(x);
    const cdf = (x: number): number => 1 - survival(x);
    const hazard = (x: number): number => eta * Math.exp(b * x);

    const curve: number[] = [];
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(curve, -1),
        edges: [],
        description: `Gompertz distribution with shape ${eta} and scale ${b}; evaluate the curve on ${points} grid points.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { eta, b, points, x: 0, pdf: eta, cdf: 0, hazard: eta, survival: 1 },
    };
    step += 1;

    for (let k = 0; k < points; k += 1) {
        const x = k;
        const expTerm = Math.exp(b * x);
        const f = density(x);
        const F = cdf(x);
        const h = hazard(x);
        yield {
            stepNumber: step,
            entities: makeBars(curve, -1),
            edges: [],
            description: `x = ${x}: exp(bx) = ${expTerm.toFixed(4)}, density ${f.toFixed(5)}, CDF ${F.toFixed(5)}, hazard ${h.toFixed(5)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { eta, b, points, x, expTerm, pdf: f, cdf: F, hazard: h, survival: survival(x) },
        };
        step += 1;

        curve.push(f);
        yield {
            stepNumber: step,
            entities: makeBars(curve, k),
            edges: [],
            description: `Record the density at x = ${x}; the curve now has ${curve.length} points.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { eta, b, points, x, expTerm, pdf: f, cdf: F, hazard: h, survival: survival(x) },
        };
        step += 1;
    }

    const high = tailPoint(eta, b);
    const panels = 2000;
    const mean = simpson(survival, 0, high, panels);
    const second = 2 * simpson((x) => x * survival(x), 0, high, panels);
    const variance = Math.max(0, second - mean * mean);
    const median = (1 / b) * Math.log(1 + (b / eta) * Math.LN2);
    const entropy = -simpson(
        (x) => {
            const f = density(x);
            return f > 0 ? f * Math.log(f) : 0;
        },
        0,
        high,
        panels,
    );
    const mode = b > eta ? (1 / b) * Math.log(b / eta) : 0;

    yield {
        stepNumber: step,
        entities: makeBars(curve, -1),
        edges: [],
        description: `Integrate: mean ${mean.toFixed(4)}, variance ${variance.toFixed(4)}, median ${median.toFixed(4)}, entropy ${entropy.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { eta, b, points, mean, variance, median, entropy, mode },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(curve, curve.length - 1),
        edges: [],
        description: `Finished: the Gompertz curve has ${curve.length} points and the summary statistics are recorded.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { eta, b, points, mean, variance, median, entropy, mode, done: true },
    };
}

/** The Gompertz distribution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Many failure rates rise faster than linearly as something ages: a machine, a population, or a tumor. The Gompertz hazard grows exponentially, so early failures are rare and the risk compounds over time. Its survival curve drops sharply once the exponential hazard becomes large, which gives the characteristic asymmetric shape.",
        invariants: [
            "The survival function is always between zero and one and decreases in x.",
            "The CDF plus the survival function equals one at every point.",
            "The hazard equals the density divided by the survival, so it grows like exp(b x).",
        ],
        correctness:
            "Differentiating the survival function gives minus the density, so the stated density and CDF satisfy the fundamental relations of a continuous distribution. Integrating the density over the positive half-line yields one because the substitution u = exp(b x) - 1 turns it into an exponential integral. The mean and variance follow from integrating the survival function, using the identity that the mean is the integral of survival and the second moment is twice the integral of x times survival.",
        complexityRationale:
            "Evaluating the curve costs one exponential per grid point, and the quadrature uses a fixed number of panels, so the total work is linear in the grid size and the stored curve is linear as well.",
        uses: [
            "Mortality and survival modeling in demography and biology",
            "Reliability engineering for wear-out failures",
            "Growth curves that saturate toward an asymptote",
        ],
        references: [
            "Gompertz, On the Nature of the Function Expressive of the Law of Human Mortality, Philosophical Transactions, 1825",
            "Johnson, Kotz, and Balakrishnan, Continuous Univariate Distributions, Volume 1, Chapter 20",
        ],
        workedExample:
            "With shape 0.5 and scale 0.3 the hazard at x = 0 is 0.5 and at x = 10 it is about 10. The median solves 1 - S = 0.5, which gives x = ln(1 + 0.6 ln 2) / 0.3, about 1.38, and the mean from integrating survival is close to 1.4 as well.",
    },
    id: "gompertz-distribution",
    name: "Gompertz Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m + q)", space: "O(m)" },
    defaultInput: { eta: 0.5, b: 0.3, points: 11 },
    visualType: "array",
    run,
    pseudocode: [
        "read shape, scale, and the grid of support points",
        "for each grid point: compute exp(b x), the density, the CDF, and the hazard",
        "record the point in the curve",
        "compute the mean, variance, median, and entropy by numerical integration",
        "done: report the curve and the summary",
    ],
};

export default module;
