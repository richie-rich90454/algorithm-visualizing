/**
 * mahalanobis-distance.ts - Mahalanobis Distance by Gauss-Jordan Inversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Euclidean distance treats every direction equally. Mahalanobis distance
 * rescales by the covariance of the data, so a displacement along a direction
 * the data barely varies in counts for more than the same displacement along a
 * wide direction. It is computed by centering the query, inverting the
 * covariance matrix, and taking the square root of the quadratic form. The
 * inverse is built here with Gauss-Jordan elimination on an augmented matrix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d^2 + d^3) for n points of dimension d
 *   Space: O(d^2) for the covariance and its inverse
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells show the covariance matrix, the augmented matrix during
 *     elimination, and the final inverse.
 *   - The pivot row and column are highlighted at every elimination step.
 *   - meta carries the centered query, the transformed vector, and distance.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MahalanobisInput {
    points?: number[][];
    query?: number[];
    ridge?: number;
}

function makeCells(matrix: number[][], active?: [number, number]): VisualEntity[] {
    const cells: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: (active && active[0] === r && active[1] === c ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, value },
            });
        });
    });
    return cells;
}

function rounded(matrix: number[][]): number[][] {
    return matrix.map((row) => row.map((value) => Number(value.toFixed(6))));
}

/** The Mahalanobis distance generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MahalanobisInput | null) ?? {};
    const rawPoints = Array.isArray(task.points)
        ? task.points.filter((row): row is number[] => Array.isArray(row) && row.length > 0)
        : [
              [1, 2],
              [2, 3],
              [3, 5],
              [4, 4],
              [5, 6],
          ];
    const d = Math.max(1, Math.min(4, rawPoints[0]?.length ?? 2));
    const points = rawPoints.map((row) => Array.from({ length: d }, (_value, i) => Number(row[i]) || 0));
    const query = Array.from({ length: d }, (_value, i) => Number(task.query?.[i]) || 0);
    const ridge = typeof task.ridge === "number" && task.ridge >= 0 ? task.ridge : 1e-6;

    const mean = Array.from({ length: d }, (_value, i) =>
        points.length > 0 ? points.reduce((acc, point) => acc + (point[i] ?? 0), 0) / points.length : 0,
    );

    const covariance: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    for (const point of points) {
        for (let i = 0; i < d; i += 1) {
            for (let j = 0; j < d; j += 1) {
                covariance[i]![j] = (covariance[i]?.[j] ?? 0) + ((point[i] ?? 0) - (mean[i] ?? 0)) * ((point[j] ?? 0) - (mean[j] ?? 0));
            }
        }
    }
    const denominator = points.length > 1 ? points.length - 1 : 1;
    for (let i = 0; i < d; i += 1) {
        for (let j = 0; j < d; j += 1) {
            covariance[i]![j] = (covariance[i]?.[j] ?? 0) / denominator;
        }
        covariance[i]![i] = (covariance[i]?.[i] ?? 0) + ridge;
    }

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells([mean]),
        edges: [],
        description: `Computed the mean vector [${mean.map((value) => value.toFixed(3)).join(", ")}] of ${points.length} points.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { mean, points: points.length, dimension: d },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(covariance),
        edges: [],
        description: `Accumulated the centered covariance matrix with ridge ${ridge}.`,
        codeLineNumber: 1,
        layout: "matrix",
        meta: { covariance: rounded(covariance), ridge },
    };
    step += 1;

    const augmented: number[][] = covariance.map((row, r) => [
        ...row,
        ...Array.from({ length: d }, (_value, c) => (r === c ? 1 : 0)),
    ]);

    yield {
        stepNumber: step,
        entities: makeCells(augmented),
        edges: [],
        description: `Built the augmented matrix [S | I] of size ${d} by ${2 * d}.`,
        codeLineNumber: 2,
        layout: "matrix",
        meta: { matrix: rounded(augmented) },
    };
    step += 1;

    for (let k = 0; k < d; k += 1) {
        let pivot = augmented[k]?.[k] ?? 0;
        if (Math.abs(pivot) < 1e-12) {
            augmented[k]![k] = (augmented[k]?.[k] ?? 0) + 1e-12;
            pivot = augmented[k]?.[k] ?? 1e-12;
        }

        yield {
            stepNumber: step,
            entities: makeCells(augmented, [k, k]),
            edges: [],
            description: `Pivot column ${k + 1}: pivot value ${pivot.toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { pivot, row: k, matrix: rounded(augmented) },
        };
        step += 1;

        for (let c = 0; c < 2 * d; c += 1) {
            augmented[k]![c] = (augmented[k]?.[c] ?? 0) / pivot;
        }

        yield {
            stepNumber: step,
            entities: makeCells(augmented, [k, k]),
            edges: [],
            description: `Normalized row ${k + 1} by the pivot ${pivot.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { pivot, row: k, matrix: rounded(augmented) },
        };
        step += 1;

        for (let r = 0; r < d; r += 1) {
            if (r === k) {
                continue;
            }
            const factor = augmented[r]?.[k] ?? 0;
            for (let c = 0; c < 2 * d; c += 1) {
                augmented[r]![c] = (augmented[r]?.[c] ?? 0) - factor * (augmented[k]?.[c] ?? 0);
            }
        }

        yield {
            stepNumber: step,
            entities: makeCells(augmented, [k, k]),
            edges: [],
            description: `Eliminated column ${k + 1} from every other row.`,
            codeLineNumber: 5,
            layout: "matrix",
            meta: { pivot, row: k, matrix: rounded(augmented) },
        };
        step += 1;
    }

    const inverse = augmented.map((row) => row.slice(d));
    yield {
        stepNumber: step,
        entities: makeCells(inverse),
        edges: [],
        description: `Read the inverse covariance matrix from the right half of the augmented matrix.`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: { inverse: rounded(inverse) },
    };
    step += 1;

    const difference = query.map((value, i) => value - (mean[i] ?? 0));
    const transformed = inverse.map((row) =>
        row.reduce((acc, value, j) => acc + value * (difference[j] ?? 0), 0),
    );
    const squared = difference.reduce((acc, value, i) => acc + value * (transformed[i] ?? 0), 0);
    const distance = Math.sqrt(Math.max(0, squared));

    yield {
        stepNumber: step,
        entities: makeCells([transformed]),
        edges: [],
        description: `Transformed query S^-1 (x - mean) = [${transformed.map((value) => value.toFixed(3)).join(", ")}].`,
        codeLineNumber: 7,
        layout: "matrix",
        meta: {
            difference: difference.map((value) => Number(value.toFixed(6))),
            transformed: transformed.map((value) => Number(value.toFixed(6))),
            squaredDistance: squared,
            distance,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(inverse),
        edges: [],
        description: `Done: Mahalanobis distance ${distance.toFixed(6)} for the query.`,
        codeLineNumber: 8,
        layout: "matrix",
        meta: { distance, squaredDistance: squared, inverse: rounded(inverse) },
    };
}

/** The Mahalanobis distance module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If your data is stretched diagonally, a point that looks far away in plain Euclidean terms may be perfectly ordinary once you measure in the data's own units. Mahalanobis distance does exactly that: it subtracts the mean and multiplies by the inverse covariance, which turns an elongated cloud into a round one before measuring length.",
        invariants: [
            "The covariance matrix is symmetric and positive semidefinite before the ridge is added.",
            "Gauss-Jordan elimination turns the left half of [S | I] into the identity and the right half into S inverse.",
            "The squared distance is the dot product of the centered query with its transformed version and is never negative after clamping.",
        ],
        correctness:
            "For an invertible covariance S, the quadratic form (x - m) transpose S inverse (x - m) is the squared Euclidean norm of the whitened vector L inverse (x - m), where S = L L transpose. Row operations do not change the solution set of the augmented system, so when the left block becomes the identity the right block must be the inverse. The distance is the square root of that nonnegative quadratic form, and the ridge keeps the matrix invertible when the sample is degenerate.",
        complexityRationale:
            "Building the covariance touches every pair of coordinates for every point, which is O(n d^2). Gauss-Jordan elimination on a d by 2d matrix is O(d^3), and the storage is dominated by the d by 2d augmented matrix.",
        uses: [
            "Outlier detection in multivariate data",
            "Nearest-neighbor classification that accounts for correlation",
            "Matching and tracking where measurement noise is anisotropic",
        ],
        references: [
            "Mahalanobis, On the Generalized Distance in Statistics, Proceedings of the National Institute of Sciences of India 1936",
            "Deza and Deza, Encyclopedia of Distances, 4th edition, 2016",
        ],
        workedExample:
            "For the points (1,2), (2,3), (3,5), (4,4), (5,6) the mean is (3,4) and the covariance is about [[2.5, 2.25], [2.25, 2.5]]. Querying (4,5) gives a difference of (1,1); multiplying by the inverse and dotting with the difference yields about 0.421, so the distance is about 0.649.",
    },
    id: "mahalanobis-distance",
    name: "Mahalanobis Distance",
    category: "statistics-probability",
    complexity: { time: "O(n * d^2 + d^3)", space: "O(d^2)" },
    defaultInput: {
        points: [
            [1, 2],
            [2, 3],
            [3, 5],
            [4, 4],
            [5, 6],
        ],
        query: [4, 5],
        ridge: 1e-6,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "compute the mean vector of the sample",
        "center each point and accumulate the covariance matrix",
        "build the augmented matrix [S | I]",
        "for each pivot column k",
        "normalize the pivot row by the pivot element",
        "eliminate the pivot column from every other row",
        "read the inverse S^-1 from the right half",
        "compute d = sqrt((x - mean)^T S^-1 (x - mean))",
        "done: report the distance",
    ],
};

export default module;
