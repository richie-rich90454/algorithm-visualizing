/**
 * deming-regression.ts - Deming Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary least squares assumes the predictor x is exact. Deming regression
 * instead treats both x and y as noisy, with known error-variance ratio
 * delta = var(y error) / var(x error). It fits the line that minimizes the
 * weighted orthogonal distances from the points to the line. When delta = 1
 * this is orthogonal regression; other values tilt the fit toward the axis
 * with the smaller assumed error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n points
 *   Space: O(n) for the points and displayed entities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are the observed points.
 *   - The final frame adds the two endpoints of the fitted line and its edge.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const EPS = 1e-12;

type Point = [number, number];

interface DemingInput {
    points?: Point[];
    delta?: number;
}

function node(
    id: string,
    label: string,
    value: number,
    x: number,
    y: number,
    state: EntityState,
): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value,
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function makeEntities(
    points: Point[],
    mean: Point | null,
    line: [Point, Point] | null,
): VisualEntity[] {
    const entities = points.map(([x, y], i) =>
        node(`point-${i}`, `(${x}, ${y})`, y, x, y, "visited"),
    );
    if (mean) {
        entities.push(
            node(
                "mean",
                `mean (${mean[0].toFixed(2)}, ${mean[1].toFixed(2)})`,
                mean[1],
                mean[0],
                mean[1],
                "comparing",
            ),
        );
    }
    if (line) {
        entities.push(node("line-start", "start", line[0][1], line[0][0], line[0][1], "sorted"));
        entities.push(node("line-end", "end", line[1][1], line[1][0], line[1][1], "sorted"));
    }
    return entities;
}

function lineEdge(line: [Point, Point] | null): VisualEdge[] {
    if (!line) return [];
    return [
        {
            id: "fit",
            sourceId: "line-start",
            targetId: "line-end",
            label: "fit",
            state: "path",
            directed: false,
        },
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DemingInput | null) ?? {};
    const points: Point[] =
        Array.isArray(task.points) && task.points.length > 1
            ? task.points.map((p) => [Number(p[0]), Number(p[1])] as Point)
            : [
                  [1, 3.2],
                  [2, 4.8],
                  [3, 7.1],
                  [4, 8.9],
                  [5, 11.2],
                  [6, 12.8],
                  [7, 15.1],
                  [8, 16.9],
              ];
    const delta = typeof task.delta === "number" && task.delta > 0 ? task.delta : 4;
    const n = points.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(points, null, null),
        edges: [],
        description: `Deming regression on ${n} points with error-variance ratio delta = ${delta}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n, delta },
    };
    step += 1;

    const meanX = points.reduce((sum, [x]) => sum + x, 0) / n;
    const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n;
    const mean: Point = [meanX, meanY];
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `Means: x bar = ${meanX.toFixed(3)}, y bar = ${meanY.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { n, delta, meanX, meanY },
    };
    step += 1;

    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const [x, y] of points) {
        sxx += (x - meanX) ** 2;
        syy += (y - meanY) ** 2;
        sxy += (x - meanX) * (y - meanY);
    }
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `Centered sums: Sxx = ${sxx.toFixed(3)}, Syy = ${syy.toFixed(3)}, Sxy = ${sxy.toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy },
    };
    step += 1;

    const d = syy - delta * sxx;
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `d = Syy - delta * Sxx = ${d.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, d },
    };
    step += 1;

    const discriminant = Math.sqrt(d * d + 4 * delta * sxy * sxy);
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `Discriminant sqrt(d^2 + 4 delta Sxy^2) = ${discriminant.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, d, discriminant },
    };
    step += 1;

    const slope = Math.abs(sxy) < EPS ? 0 : (d + discriminant) / (2 * sxy);
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `Slope = (d + discriminant) / (2 Sxy) = ${slope.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, d, discriminant, slope },
    };
    step += 1;

    const intercept = meanY - slope * meanX;
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, null),
        edges: [],
        description: `Intercept = y bar - slope * x bar = ${intercept.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, d, discriminant, slope, intercept },
    };
    step += 1;

    const xs = points.map(([x]) => x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const line: [Point, Point] = [
        [minX, intercept + slope * minX],
        [maxX, intercept + slope * maxX],
    ];
    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, line),
        edges: lineEdge(line),
        description: `Drew the fitted line y = ${intercept.toFixed(3)} + ${slope.toFixed(3)} x.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, d, discriminant, slope, intercept, line },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, mean, line),
        edges: lineEdge(line),
        description: `Done: slope ${slope.toFixed(5)}, intercept ${intercept.toFixed(5)}.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { n, delta, meanX, meanY, sxx, syy, sxy, slope, intercept, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If both measurements carry error, the usual regression line is biased toward the axis measured more precisely. Deming regression corrects for that by measuring each point's distance in units of the assumed error, then choosing the line that minimizes those weighted perpendicular distances. The ratio delta says how much noisier y is than x.",
        invariants: [
            "The fitted line passes through the centroid (x bar, y bar).",
            "With delta = 1 the fit is orthogonal regression, minimizing plain perpendicular distance.",
            "The slope is the minimizer of the weighted distance objective, not of vertical residuals.",
        ],
        correctness:
            "For a line y = a + beta x the weighted distance from a point reduces to (y - a - beta x)^2 / (delta + beta^2). Minimizing over a gives a = y bar - beta x bar, and minimizing over beta yields the quadratic Sxy beta^2 - d beta - delta Sxy = 0 with d = Syy - delta Sxx. The positive root displayed is (d + sqrt(d^2 + 4 delta Sxy^2)) / (2 Sxy), which reduces to Sxy-appropriate values when d vanishes. The test compares it against a direct numerical minimization of the distance objective.",
        complexityRationale:
            "Two passes over the points compute the means and the centered sums, and the slope and intercept are constant-time formulas, so time is O(n). The entities are O(n).",
        uses: [
            "Method-comparison studies in clinical chemistry",
            "Calibration when both instruments are noisy",
            "Allometric regression in biology",
        ],
        references: [
            "Deming, Statistical Adjustment of Data, Wiley 1943",
            "Cornbleet and Gochman, Incorrect least-squares regression coefficients, Clinical Chemistry 1979",
        ],
        workedExample:
            "For points (1, 1) and (3, 5) with delta = 1: x bar = 2, y bar = 3, Sxx = 2, Syy = 8, Sxy = 4, d = 6, discriminant = sqrt(36 + 64) = 10, so the slope is (6 + 10) / 8 = 2 and the intercept is 3 - 2 * 2 = -1.",
    },
    id: "deming-regression",
    name: "Deming Regression",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [1, 3.2],
            [2, 4.8],
            [3, 7.1],
            [4, 8.9],
            [5, 11.2],
            [6, 12.8],
            [7, 15.1],
            [8, 16.9],
        ],
        delta: 4,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the points and the error-variance ratio delta",
        "compute the sample means of x and y",
        "accumulate centered sums Sxx, Syy, and Sxy",
        "form the difference d = Syy - delta * Sxx",
        "compute the discriminant sqrt(d^2 + 4 delta Sxy^2)",
        "set the slope to (d + discriminant) / (2 Sxy)",
        "set the intercept to mean y minus slope times mean x",
        "draw the fitted line through the data",
        "done: report the slope and intercept",
    ],
};

export default module;
