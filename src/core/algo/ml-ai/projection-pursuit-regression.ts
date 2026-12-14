/**
 * projection-pursuit-regression.ts - Projection Pursuit Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Projection pursuit regression (PPR) approximates a response as a sum of
 * smooth functions of linear projections of the predictors. It is fitted
 * greedily: at each step it scans candidate directions, fits a small ridge
 * function along each one, keeps the direction that explains the most residual
 * variance, subtracts that fit, and repeats. Unlike an additive model, the
 * projections may mix several predictors, so interactions are captured.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(M A n) for M components, A candidate angles, n points
 *   Space: O(M) for the fitted components and O(n) for the residuals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each observation is a node at its two predictor coordinates.
 *   - Positive residuals are yellow, negative ones blue.
 *   - meta carries the direction, the ridge coefficients, and the running RSS.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number, number];

/** A grid sample of a two-ridge surface: (x0 + x1)^2 + 0.3 (x0 - x1)^2. */
const DEFAULT_POINTS: Point[] = [];
for (const x0 of [-1.5, -0.5, 0.5, 1.5]) {
    for (const x1 of [-1.5, -0.5, 0.5, 1.5]) {
        DEFAULT_POINTS.push([x0, x1, (x0 + x1) ** 2 + 0.3 * (x0 - x1) ** 2]);
    }
}

/** Solve a 3x3 least-squares problem through its normal equations. */
function solveQuadratic(design: number[][], target: number[]): [number, number, number] {
    const size = 3;
    const a: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const b: number[] = new Array<number>(size).fill(0);
    for (let i = 0; i < design.length; i += 1) {
        const row = design[i]!;
        const value = target[i] ?? 0;
        for (let r = 0; r < size; r += 1) {
            b[r] = (b[r] ?? 0) + (row[r] ?? 0) * value;
            for (let c = 0; c < size; c += 1) {
                a[r]![c] = (a[r]![c] ?? 0) + (row[r] ?? 0) * (row[c] ?? 0);
            }
        }
    }
    for (let col = 0; col < size; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < size; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) {
            return [0, 0, 0];
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        [b[col], b[pivot]] = [b[pivot]!, b[col]!];
        for (let row = col + 1; row < size; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / (a[col]?.[col] ?? 1);
            for (let c = col; c < size; c += 1) {
                a[row]![c] = (a[row]![c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
            b[row] = (b[row] ?? 0) - factor * (b[col] ?? 0);
        }
    }
    const solution: [number, number, number] = [0, 0, 0];
    for (let row = size - 1; row >= 0; row -= 1) {
        let sum = b[row] ?? 0;
        for (let c = row + 1; c < size; c += 1) {
            sum -= (a[row]?.[c] ?? 0) * (solution[c] ?? 0);
        }
        solution[row] = (a[row]?.[row] ?? 1) === 0 ? 0 : sum / (a[row]?.[row] ?? 1);
    }
    return solution;
}

/** Points colored by the sign of their current residual. */
function makeNodes(xs: Array<[number, number]>, residual: number[]): VisualEntity[] {
    return xs.map(([x, y], index) => {
        const value = residual[index] ?? 0;
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: [x, y],
            state: value > 1e-9 ? "highlight" : value < -1e-9 ? "visited" : "idle",
            x,
            y,
            width: 0,
            height: 0,
            metadata: { index, residual: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; components?: number; angles?: number } | null) ?? {};
    const fallback: Point[] = DEFAULT_POINTS;
    const raw = Array.isArray(task.points)
        ? task.points
            .map((point) => [Number(point?.[0]), Number(point?.[1]), Number(point?.[2])] as Point)
            .filter((point) => point.every((value) => Number.isFinite(value)))
        : [];
    const points = raw.length >= 3 ? raw : fallback;
    const components = Math.max(1, Math.floor(typeof task.components === "number" ? task.components : 2));
    const angleCount = Math.max(4, Math.floor(typeof task.angles === "number" ? task.angles : 24));
    const xs: Array<[number, number]> = points.map(([x0, x1]) => [x0, x1]);
    const ys = points.map((point) => point[2]);
    const meanY = ys.reduce((sum, value) => sum + value, 0) / ys.length;
    const totalSquares = ys.reduce((sum, value) => sum + (value - meanY) ** 2, 0);
    let residual = ys.map((value) => value - meanY);
    let rss = totalSquares;
    const directions: Array<[number, number]> = [];
    const coefficients: Array<[number, number, number]> = [];
    const componentRss: number[] = [];

    const shared = () => ({
        meanY,
        totalSquares,
        directions: directions.map(([dx, dy]) => [dx, dy] as [number, number]),
        coefficients: coefficients.map(([c0, c1, c2]) => [c0, c1, c2] as [number, number, number]),
        componentRss: componentRss.slice(),
        rss,
        r2: totalSquares > 0 ? 1 - rss / totalSquares : 0,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(xs, residual),
        edges: [],
        description: `Centering ${points.length} responses around their mean ${meanY.toFixed(4)}; total sum of squares ${totalSquares.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...shared(), component: 0, angle: 0 },
    };
    step += 1;

    for (let m = 0; m < components; m += 1) {
        let bestAngle = 0;
        let bestDirection: [number, number] = [1, 0];
        let bestCoefficients: [number, number, number] = [0, 0, 0];
        let bestRss = rss;
        for (let a = 0; a < angleCount; a += 1) {
            const theta = (a * Math.PI) / angleCount;
            const direction: [number, number] = [Math.cos(theta), Math.sin(theta)];
            const design = xs.map(([x0, x1]) => {
                const t = x0 * direction[0] + x1 * direction[1];
                return [1, t, t * t];
            });
            const fit = solveQuadratic(design, residual);
            let candidateRss = 0;
            for (let i = 0; i < design.length; i += 1) {
                const row = design[i]!;
                const predicted = (fit[0] ?? 0) + (fit[1] ?? 0) * (row[1] ?? 0) + (fit[2] ?? 0) * (row[2] ?? 0);
                candidateRss += (residual[i]! - predicted) ** 2;
            }
            if (candidateRss < bestRss - 1e-12) {
                bestRss = candidateRss;
                bestAngle = theta;
                bestDirection = direction;
                bestCoefficients = fit;
            }
        }

        yield {
            stepNumber: step,
            entities: makeNodes(xs, residual),
            edges: [],
            description: `Component ${m + 1}: scanned ${angleCount} directions; the best angle is ${((bestAngle * 180) / Math.PI).toFixed(1)} degrees with RSS ${bestRss.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...shared(), component: m + 1, angle: bestAngle, candidateRss: bestRss },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(xs, residual),
            edges: [],
            description: `Keep direction (${bestDirection[0].toFixed(3)}, ${bestDirection[1].toFixed(3)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ...shared(), component: m + 1, angle: bestAngle },
        };
        step += 1;

        directions.push(bestDirection);
        coefficients.push(bestCoefficients);
        componentRss.push(bestRss);
        residual = residual.map((value, index) => {
            const [x0, x1] = xs[index]!;
            const t = x0 * bestDirection[0] + x1 * bestDirection[1];
            return value - (bestCoefficients[0] + bestCoefficients[1] * t + bestCoefficients[2] * t * t);
        });
        rss = residual.reduce((sum, value) => sum + value * value, 0);

        yield {
            stepNumber: step,
            entities: makeNodes(xs, residual),
            edges: [],
            description: `Ridge ${bestCoefficients.map((value) => value.toFixed(4)).join(", ")}; residual sum of squares is now ${rss.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ...shared(), component: m + 1, angle: bestAngle },
        };
        step += 1;

        if (m + 1 < components) {
            yield {
                stepNumber: step,
                entities: makeNodes(xs, residual),
                edges: [],
                description: `Repeat the scan on the remaining residual (${m + 2} of ${components}).`,
                codeLineNumber: 4,
                layout: "point",
                meta: { ...shared(), component: m + 1, angle: bestAngle },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeNodes(xs, residual),
        edges: [],
        description: `Done: ${components} component(s), RSS ${rss.toFixed(4)}, R squared ${(totalSquares > 0 ? 1 - rss / totalSquares : 0).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...shared(), component: components, angle: 0, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of assuming the response depends on the inputs one at a time, look along many directions through the input space and ask which direction reveals the most structure. Fit a simple curve along that direction, remove what it explains, and look again in the leftover. A few such ridges often capture smooth interactions that a linear model misses.",
        invariants: [
            "The residual sum of squares never increases from one component to the next.",
            "Each direction is a unit vector, so the projection is a coordinate along that axis.",
            "The final R squared equals one minus the residual sum over the total sum of squares.",
        ],
        correctness:
            "For a fixed direction the best ridge function in the quadratic family is the least-squares solution of a three-column normal system, which the solver computes exactly when the system is nonsingular. Scanning a finite grid and keeping the direction with the smallest residual sum gives the best one-step improvement on that grid. Subtracting the fit makes the next residual orthogonal to the current ridge, so the explained sum of squares accumulates and the remaining error cannot rise.",
        complexityRationale:
            "Each candidate direction builds n rows and solves a constant-size 3x3 system, so a scan is O(A n). Repeating for M components gives O(M A n) time, and only the M directions and coefficients are retained.",
        uses: [
            "Flexible regression with interaction terms on small tabular data",
            "Exploratory analysis of which linear combinations drive a response",
            "A interpretable bridge between additive models and neural networks",
        ],
        references: [
            "Friedman and Tukey, A Projection Pursuit Algorithm for Exploratory Data Analysis, IEEE Transactions on Computers, 1974",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, Chapter 11",
        ],
        workedExample:
            "On a grid of points with response (x0 + x1)^2 + 0.3 (x0 - x1)^2, the first scan prefers the 45 degree direction because it captures the dominant square, and the second scan prefers minus 45 degrees for the stretched term. Two quadratic ridges drive the residual to nearly zero.",
    },
    id: "projection-pursuit-regression",
    name: "Projection Pursuit Regression",
    category: "ml-ai",
    complexity: { time: "O(M A n)", space: "O(M + n)" },
    defaultInput: {
        points: DEFAULT_POINTS,
        components: 2,
        angles: 24,
    },
    visualType: "point",
    run,
    pseudocode: [
        "center the response and standardize the predictors",
        "scan candidate projection directions for the largest residual reduction",
        "keep the direction that maximizes explained variance",
        "fit a smooth ridge function along that direction and subtract it from the residual",
        "repeat until the requested number of components is reached",
        "done: report the fitted components and the remaining squared error",
    ],
};

export default module;
