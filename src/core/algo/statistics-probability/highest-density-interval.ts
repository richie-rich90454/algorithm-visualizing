/**
 * highest-density-interval.ts - Highest Density Interval of a Discrete Density
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A highest density interval (HDI) is the shortest interval that holds a given
 * posterior mass: every point inside it has at least as much density as every
 * point outside. Unlike an equal-tailed interval it shifts toward the bulk of
 * the distribution and is the natural summary for skewed posteriors. On a
 * discrete support the HDI is found by adding support points from most to
 * least dense until the target mass is reached, then taking the span of every
 * point at or above that density threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort n support points
 *   Space: O(n) for the normalized weights and the sorted order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per support point shows its normalized density.
 *   - Included points are highlighted as the mass accumulates.
 *   - Meta records the threshold, the interval, and the actual included mass.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Bars for the support, highlighting the points already included. */
function makeBars(
    x: number[],
    density: number[],
    included: Set<number>,
    active: number,
    done: boolean,
): VisualEntity[] {
    return x.map((point, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = included.has(index) ? "sorted" : "unvisited";
        } else if (index === active) {
            state = "comparing";
        } else if (included.has(index)) {
            state = "highlight";
        }
        return {
            id: `point-${index}`,
            type: "bar",
            label: `x=${point.toFixed(2)} p=${(density[index] ?? 0).toFixed(4)}`,
            value: density[index] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, x: point, included: included.has(index) },
        };
    });
}

/** The HDI generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { x?: number[]; density?: number[]; credibility?: number } | null
    ) ?? {};
    const defaultX = Array.from({ length: 20 }, (_unused, index) => index + 1);
    const x = Array.isArray(task.x) && task.x.length > 1 ? task.x.map(Number) : defaultX;
    const rawDensity = Array.isArray(task.density) && task.density.length === x.length
        ? task.density.map((value) => Math.max(0, Number(value) || 0))
        : x.map((point) => point * Math.exp(-point / 4));
    const credibility = typeof task.credibility === "number"
        ? Math.min(0.999, Math.max(0.01, task.credibility))
        : 0.9;
    const n = x.length;
    const total = rawDensity.reduce((sum, value) => sum + value, 0);
    const density = total > 0 ? rawDensity.map((value) => value / total) : rawDensity.map(() => 1 / n);
    const target = credibility;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(x, density.map(() => 0), new Set(), -1, false),
        edges: [],
        description: `Read ${n} support points and their density values; target mass ${target}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, target, credibility },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(x, density, new Set(), -1, false),
        edges: [],
        description: `Normalize the density so the total mass is one (total was ${total.toFixed(4)}).`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n, target, total },
    };
    step += 1;

    const order = Array.from({ length: n }, (_unused, index) => index).sort(
        (left, right) => (density[right] ?? 0) - (density[left] ?? 0) || left - right,
    );
    yield {
        stepNumber: step,
        entities: makeBars(x, density, new Set(), -1, false),
        edges: [],
        description: `Sorted support points from highest to lowest density: [${order.slice(0, 6).map((index) => (x[index] ?? 0).toFixed(1)).join(", ")}${n > 6 ? ", ..." : ""}].`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n, target, order: [...order] },
    };
    step += 1;

    const included = new Set<number>();
    let mass = 0;
    let threshold = 0;
    for (const index of order) {
        included.add(index);
        mass += density[index] ?? 0;
        threshold = density[index] ?? 0;
        if (mass >= target) {
            break;
        }
        yield {
            stepNumber: step,
            entities: makeBars(x, density, included, index, false),
            edges: [],
            description: `Include x = ${(x[index] ?? 0).toFixed(2)}: accumulated mass ${mass.toFixed(4)} of ${target}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, target, accumulated: mass, lastIndex: index },
        };
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        if ((density[index] ?? 0) >= threshold - 1e-15) {
            included.add(index);
        }
    }
    let actualMass = 0;
    let lower = Number.POSITIVE_INFINITY;
    let upper = Number.NEGATIVE_INFINITY;
    for (const index of included) {
        actualMass += density[index] ?? 0;
        lower = Math.min(lower, x[index] ?? 0);
        upper = Math.max(upper, x[index] ?? 0);
    }
    if (!Number.isFinite(lower)) {
        lower = x[0] ?? 0;
        upper = x[n - 1] ?? 0;
    }

    yield {
        stepNumber: step,
        entities: makeBars(x, density, included, -1, false),
        edges: [],
        description: `Target reached: threshold h = ${threshold.toFixed(5)} includes ${included.size} points.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, target, threshold, includedCount: included.size },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(x, density, included, -1, false),
        edges: [],
        description: `HDI spans [${lower.toFixed(3)}, ${upper.toFixed(3)}] with actual mass ${actualMass.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, target, threshold, lower, upper, actualMass },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(x, density, included, -1, true),
        edges: [],
        description: `Done: the ${(credibility * 100).toFixed(0)} percent HDI is [${lower.toFixed(3)}, ${upper.toFixed(3)}] at density threshold ${threshold.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n, target, threshold, lower, upper, actualMass, done: true },
    };
}

/** The highest density interval module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A credible interval should hold the most plausible values, not merely cut off equal tails. The HDI does that by drawing a horizontal line under the density and lowering it until the area above the line is exactly the desired probability. On a discrete support this is the same as admitting support points from the tallest down until enough mass is collected.",
        invariants: [
            "Every included point has density at least the threshold, and every excluded point has density at most the threshold.",
            "The included mass is at least the requested credibility level.",
            "The interval endpoints are the smallest and largest included support points.",
        ],
        correctness:
            "Sorting by density and stopping at the first prefix whose mass reaches the target gives the smallest threshold set that attains the target, because any lower threshold adds points of no greater density while any higher one falls short. Adding all ties at the threshold does not change which points are above it. The resulting set is exactly the level set of the density, and its span is the HDI reported.",
        complexityRationale:
            "Normalizing scans the support once and sorting costs O(n log n), which dominates. Accumulating and spanning the included points is linear. The normalized weights and sorted order each need O(n) space.",
        uses: [
            "Summarizing skewed posterior distributions in Bayesian analysis",
            "Reporting uncertainty for parameters that must stay positive",
            "Choosing a shortest interval rather than an equal-tailed one",
        ],
        references: [
            "Hyndman, Computing and Graphing Highest Density Regions, The American Statistician 1996",
            "Kruschke, Doing Bayesian Data Analysis, for HDI interpretation",
        ],
        workedExample:
            "For a right-skewed density on the points one through twenty, the tallest points sit near four. Adding points from the top until ninety percent of the mass is collected excludes the long right tail, so the HDI ends well before the largest support point, unlike an equal-tailed interval that would reserve mass for both tails.",
    },
    id: "highest-density-interval",
    name: "Highest Density Interval",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        x: Array.from({ length: 20 }, (_unused, index) => index + 1),
        credibility: 0.9,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the support points x and their density values",
        "normalize the density so the total mass is one",
        "sort the points from highest to lowest density",
        "add points until the accumulated mass reaches the credibility level",
        "set the threshold h to the density of the last added point",
        "the HDI is the smallest interval spanning every point with density at least h",
        "done: report h, the interval, and its actual mass",
    ],
};

export default module;
