/**
 * total-least-squares.ts - Total Least Squares Line Fit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary least squares minimizes vertical distance and assumes the x values
 * are exact. Total least squares instead minimizes the perpendicular distance
 * from the points to the line, which is the right model when both coordinates
 * carry error. The best line passes through the centroid and its direction is
 * the principal eigenvector of the scatter matrix of the centered points; the
 * smallest eigenvalue is the sum of squared orthogonal residuals.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n points (the 2 by 2 eigenproblem is constant)
 *   Space: O(n) for the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each node is a data point in the plane.
 *   - The centroid and the two endpoints of the fitted line are nodes too.
 *   - The fitted line is drawn as an edge once the direction is known.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface TlsInput {
    points?: Array<[number, number]>;
}

const DEFAULT_POINTS: Array<[number, number]> = [
    [1, 2],
    [2, 2.5],
    [3, 4],
    [4, 3.5],
    [5, 5.5],
    [6, 5],
];

interface Fit {
    meanX: number;
    meanY: number;
    sxx: number;
    syy: number;
    sxy: number;
    lambdaSmall: number;
    lambdaLarge: number;
    normal: [number, number];
    direction: [number, number];
    slope: number;
    intercept: number;
    vertical: boolean;
    residual: number;
}

function fit(points: Array<[number, number]>): Fit {
    const n = Math.max(1, points.length);
    const meanX = points.reduce((sum, point) => sum + point[0], 0) / n;
    const meanY = points.reduce((sum, point) => sum + point[1], 0) / n;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const point of points) {
        const dx = point[0] - meanX;
        const dy = point[1] - meanY;
        sxx += dx * dx;
        syy += dy * dy;
        sxy += dx * dy;
    }

    let a = sxx;
    let d = syy;
    let b = sxy;
    let c = 1;
    let s = 0;
    let t = 0;
    if (Math.abs(b) > 1e-12) {
        const tau = (d - a) / (2 * b);
        t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        c = 1 / Math.sqrt(1 + t * t);
        s = t * c;
    }
    let lambda0 = a - t * b;
    let lambda1 = d + t * b;
    let vector0: [number, number] = [c, -s];
    let vector1: [number, number] = [s, c];
    if (lambda0 > lambda1) {
        [lambda0, lambda1] = [lambda1, lambda0];
        [vector0, vector1] = [vector1, vector0];
    }

    const normal = vector0;
    let direction = vector1;
    if (direction[0] < 0) direction = [-direction[0], -direction[1]];
    const vertical = Math.abs(direction[0]) < 1e-9;
    const slope = vertical ? Number.POSITIVE_INFINITY : direction[1] / direction[0];
    const intercept = vertical ? meanX : meanY - slope * meanX;

    return {
        meanX,
        meanY,
        sxx,
        syy,
        sxy,
        lambdaSmall: lambda0,
        lambdaLarge: lambda1,
        normal,
        direction,
        slope,
        intercept,
        vertical,
        residual: Math.sqrt(Math.max(0, lambda0) / n),
    };
}

function makeEntities(
    points: Array<[number, number]>,
    centroid: [number, number],
    line: [[number, number], [number, number]],
    drawn: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) => ({
        id: `point-${index}`,
        type: "node",
        label: `(${point[0]},${point[1]})`,
        value: point,
        state: drawn ? "visited" : "idle",
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: { kind: "data", index },
    }));
    entities.push({
        id: "centroid",
        type: "node",
        label: `c=(${centroid[0].toFixed(2)},${centroid[1].toFixed(2)})`,
        value: centroid,
        state: "highlight",
        x: centroid[0],
        y: centroid[1],
        width: 0,
        height: 0,
        metadata: { kind: "centroid" },
    });
    entities.push({
        id: "line-start",
        type: "node",
        label: drawn ? "fit" : "",
        value: line[0],
        state: drawn ? "path" : "unvisited",
        x: line[0][0],
        y: line[0][1],
        width: 0,
        height: 0,
        metadata: { kind: "line" },
    });
    entities.push({
        id: "line-end",
        type: "node",
        label: "",
        value: line[1],
        state: drawn ? "path" : "unvisited",
        x: line[1][0],
        y: line[1][1],
        width: 0,
        height: 0,
        metadata: { kind: "line" },
    });
    return entities;
}

/** The total least squares generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TlsInput | null) ?? {};
    const points: Array<[number, number]> = Array.isArray(task.points)
        ? task.points.map((point) => [Number(point[0]), Number(point[1])] as [number, number])
        : DEFAULT_POINTS.map((point) => [point[0], point[1]] as [number, number]);

    if (points.length === 0) {
        yield {
            stepNumber: 0,
            entities: [],
            edges: [],
            description: "No points to fit; the total-least-squares line is undefined.",
            codeLineNumber: 0,
            layout: "point",
            meta: { count: 0 },
        };
        return;
    }

    const result = fit(points);
    const minX = Math.min(...points.map((point) => point[0]));
    const maxX = Math.max(...points.map((point) => point[0]));
    const minY = Math.min(...points.map((point) => point[1]));
    const maxY = Math.max(...points.map((point) => point[1]));
    const startX = result.vertical ? result.meanX : minX - 0.5;
    const endX = result.vertical ? result.meanX : maxX + 0.5;
    const startY = result.vertical ? minY - 0.5 : result.slope * startX + result.intercept;
    const endY = result.vertical ? maxY + 0.5 : result.slope * endX + result.intercept;

    let step = 0;
    const emit = (
        description: string,
        codeLine: number,
        drawn: boolean,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(
                points,
                [result.meanX, result.meanY],
                [
                    [startX, startY],
                    [endX, endY],
                ],
                drawn,
            ),
            edges: [
                {
                    id: "fit-line",
                    sourceId: "line-start",
                    targetId: "line-end",
                    label: result.vertical
                        ? "x=c"
                        : `y=${result.slope.toFixed(3)}x+${result.intercept.toFixed(3)}`,
                    state: drawn ? "path" : "unvisited",
                    directed: false,
                },
            ],
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                count: points.length,
                centroid: [result.meanX, result.meanY],
                scatter: [result.sxx, result.sxy, result.sxy, result.syy],
                eigenvalues: [result.lambdaLarge, result.lambdaSmall],
                normal: [result.normal[0], result.normal[1]],
                direction: [result.direction[0], result.direction[1]],
                slope: result.vertical ? "vertical" : result.slope,
                intercept: result.intercept,
                vertical: result.vertical,
                residual: result.residual,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Collect the points and start the fit.", 0, false);
    yield emit(
        `The centroid is (${result.meanX.toFixed(3)}, ${result.meanY.toFixed(3)}).`,
        0,
        false,
        { centroidComputed: true },
    );
    yield emit("Subtract the centroid from every point.", 1, false);
    yield emit(
        `Scatter matrix [[${result.sxx.toFixed(3)}, ${result.sxy.toFixed(3)}], [${result.sxy.toFixed(3)}, ${result.syy.toFixed(3)}]].`,
        2,
        false,
        { scatterComputed: true },
    );
    yield emit(
        `Eigenvalues ${result.lambdaLarge.toFixed(4)} and ${result.lambdaSmall.toFixed(4)}; keep the smaller one.`,
        3,
        false,
        { eigenvaluesComputed: true },
    );
    yield emit(
        `The smallest eigenvector (${result.normal[0].toFixed(3)}, ${result.normal[1].toFixed(3)}) is the line normal.`,
        4,
        false,
        { normalComputed: true },
    );
    yield emit("Rotate the normal by ninety degrees to get the line direction.", 5, false);
    yield emit(
        result.vertical
            ? `The direction is vertical, so the line is x = ${result.meanX.toFixed(3)}.`
            : `The direction gives slope ${result.slope.toFixed(4)} and intercept ${result.intercept.toFixed(4)}.`,
        6,
        false,
        { slopeComputed: true },
    );
    yield emit("Draw the perpendicular least squares line through the centroid.", 6, true);
    yield emit(
        `Done: orthogonal residual ${result.residual.toFixed(4)} over ${points.length} points.`,
        7,
        true,
        { done: true },
    );
}

/** The total least squares module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When both coordinates are noisy, the honest error is the distance from a point to the line, not its vertical gap. Total least squares asks for the line that minimizes the sum of squared perpendicular distances. Centering the data first, that sum depends only on the direction, and the best direction is the one that captures the most variance, which is the principal eigenvector of the scatter matrix.",
        invariants: [
            "The fitted line always passes through the centroid.",
            "The direction and the normal are perpendicular unit eigenvectors of the scatter matrix.",
            "The sum of squared orthogonal distances equals the smaller eigenvalue.",
        ],
        correctness:
            "For a unit normal n and centroid c, the orthogonal distance of a point p is n dot (p - c), so the total squared error is n transpose S n where S is the centered scatter matrix. Minimizing over unit n is the Rayleigh quotient problem, whose minimum is the smallest eigenvalue attained at the corresponding eigenvector. The line with that normal therefore minimizes perpendicular distance, and the perpendicular direction is the largest eigenvector.",
        complexityRationale:
            "One pass over the points accumulates the centroid and the three scatter sums, O(n) time. The 2 by 2 symmetric eigenproblem is solved in constant time with a Jacobi rotation. Storing the points costs O(n) space, while the fit itself needs O(1).",
        uses: [
            "Fitting a line when both measurements carry error",
            "Computer vision and photogrammetry where points are noisy in both axes",
            "Calibrating sensors against a reference with uncertainty in each coordinate",
        ],
        references: [
            "Golub and Van Loan, Matrix Computations, Section 12.3 on total least squares",
            "Deming, Statistical Adjustment of Data, 1943",
            "Pearson, On Lines and Planes of Closest Fit, 1901",
        ],
        workedExample:
            "For the points (1,2), (2,2.5), (3,4), (4,3.5), (5,5.5), (6,5) the centroid is (3.5, 3.75). The scatter matrix is [[17.5, 14.25], [14.25, 12.875]]. Its largest eigenvalue is about 29.8 with direction (0.77, 0.64), giving a slope near 0.83 and intercept near 0.84. The smaller eigenvalue, about 0.55, gives an orthogonal residual of about 0.30.",
    },
    id: "total-least-squares",
    name: "Total Least Squares",
    category: "numerical-optimization",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS.map((point) => [point[0], point[1]]) },
    visualType: "point",
    run,
    pseudocode: [
        "collect the points and compute their centroid",
        "subtract the centroid from every point",
        "form the scatter matrix of the centered points",
        "diagonalize it and keep the smallest eigenvalue",
        "its eigenvector is the normal of the best line",
        "the line direction is perpendicular to that normal",
        "convert the direction to a slope and intercept",
        "done: report the fit and the orthogonal residual",
    ],
};

export default module;
