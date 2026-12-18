/**
 * multiview-triangulation-dlt.ts – Multiview Triangulation by DLT
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A 3D point X projects to image point p in a camera with 3x4 projection
 * matrix P as p ~ P·X. Since p and P·X are parallel, their cross product is
 * zero, which gives two independent linear equations per view:
 *
 *   x·P[2] - P[0] = 0
 *   y·P[2] - P[1] = 0
 *
 * Stacking the equations of two views yields a 4x4 homogeneous system A·X = 0.
 * Its null vector, computed from 3x3 cofactors, is the triangulated point in
 * homogeneous coordinates; dividing by the last coordinate gives (X, Y, Z).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a fixed number of views
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The 4x4 system is shown as a grid while it is assembled.
 *   - The row being written is YELLOW (comparing).
 *   - The minor used for a cofactor is BLUE (active) and its column is PINK.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At least two views with distinct centers are needed for a finite point.
 *   - The solution is scale-free until the last coordinate is normalized.
 *   - Exact image points reproduce the original 3D point.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface TriangulationInput {
    P1?: number[][];
    P2?: number[][];
    point1?: [number, number];
    point2?: [number, number];
}

const DEFAULT_P1: number[][] = [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
];

const DEFAULT_P2: number[][] = [
    [0.955336, 0, 0.29552, 1],
    [0, 1, 0, 0.2],
    [-0.29552, 0, 0.955336, 0],
];

/** Determinant of a 3x3 matrix. */
function det3(m: number[][]): number {
    const a = m[0]?.[0] ?? 0;
    const b = m[0]?.[1] ?? 0;
    const c = m[0]?.[2] ?? 0;
    const d = m[1]?.[0] ?? 0;
    const e = m[1]?.[1] ?? 0;
    const f = m[1]?.[2] ?? 0;
    const g = m[2]?.[0] ?? 0;
    const h = m[2]?.[1] ?? 0;
    const i = m[2]?.[2] ?? 0;
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

/** The 3x3 minor of a 4x4 matrix after deleting one row and one column. */
function minor(a: number[][], rowToDrop: number, colToDrop: number): number[][] {
    const result: number[][] = [];
    for (let row = 0; row < 4; row += 1) {
        if (row === rowToDrop) {
            continue;
        }
        const line: number[] = [];
        for (let col = 0; col < 4; col += 1) {
            if (col === colToDrop) {
                continue;
            }
            line.push(a[row]?.[col] ?? 0);
        }
        result.push(line);
    }
    return result;
}

/** A null vector of a rank-3 4x4 matrix, using cofactors of its last row. */
function nullVector(a: number[][]): number[] {
    const result: number[] = [];
    for (let col = 0; col < 4; col += 1) {
        const sign = (3 + col) % 2 === 0 ? 1 : -1;
        result.push(sign * det3(minor(a, 3, col)));
    }
    return result;
}

/** Build cell entities for a matrix. */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: Number.isInteger(value) ? String(value) : value.toFixed(3),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/** The DLT triangulation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TriangulationInput | null) ?? {};
    const P1 = task.P1 ?? DEFAULT_P1;
    const P2 = task.P2 ?? DEFAULT_P2;
    const point1: [number, number] = [task.point1?.[0] ?? 0.15, task.point1?.[1] ?? -0.1];
    const point2: [number, number] = [task.point2?.[0] ?? 1.0305, task.point2?.[1] ?? 0];
    const cameras = [P1, P2];
    const points = [point1, point2];

    const A: number[][] = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
    let step = 0;

    const emit = (
        line: number,
        description: string,
        matrix: number[][],
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(matrix, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { ...extra },
    });

    yield emit(
        0,
        `Two views with image points (${point1.join(", ")}) and (${point2.join(", ")}).`,
        A,
    );

    for (let view = 0; view < 2; view += 1) {
        const P = cameras[view] ?? DEFAULT_P1;
        const [x, y] = points[view] ?? [0, 0];
        const rowX = 2 * view;
        const rowY = 2 * view + 1;
        for (let col = 0; col < 4; col += 1) {
            A[rowX]![col] = x * (P[2]?.[col] ?? 0) - (P[0]?.[col] ?? 0);
        }
        yield emit(
            1,
            `View ${view + 1}: row ${rowX} is x·P[2] - P[0] for x = ${x}.`,
            A,
            new Map<string, EntityState>(
                A[rowX]!.map((_, col) => [`${rowX},${col}`, "comparing"] as [string, EntityState]),
            ),
        );
        for (let col = 0; col < 4; col += 1) {
            A[rowY]![col] = y * (P[2]?.[col] ?? 0) - (P[1]?.[col] ?? 0);
        }
        yield emit(
            2,
            `View ${view + 1}: row ${rowY} is y·P[2] - P[1] for y = ${y}.`,
            A,
            new Map<string, EntityState>(
                A[rowY]!.map((_, col) => [`${rowY},${col}`, "comparing"] as [string, EntityState]),
            ),
        );
    }

    yield emit(
        3,
        "Stack the four equations into the homogeneous system A·X = 0.",
        A,
        new Map<string, EntityState>(
            A.flatMap((row, r) =>
                row.map((_, c) => [`${r},${c}`, "visited"] as [string, EntityState]),
            ),
        ),
    );

    const vector = nullVector(A);
    for (let col = 0; col < 4; col += 1) {
        const states = new Map<string, EntityState>();
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 4; c += 1) {
                if (c !== col) {
                    states.set(`${r},${c}`, "active");
                }
            }
        }
        for (let r = 0; r < 4; r += 1) {
            states.set(`${r},${col}`, "highlight");
        }
        yield emit(
            4,
            `Cofactor ${col} = ${col % 2 === 0 ? "" : "-"}det(minor dropping column ${col}) = ${vector[col]?.toFixed(4)}.`,
            A,
            states,
        );
    }

    yield emit(
        5,
        `Null vector X = [${vector.map((entry) => entry.toFixed(4)).join(", ")}] before normalization.`,
        [vector],
        new Map<string, EntityState>(
            vector.map((_, col) => [`0,${col}`, "highlight"] as [string, EntityState]),
        ),
    );

    const w = vector[3] ?? 0;
    const point: [number, number, number] =
        Math.abs(w) > 1e-12
            ? [(vector[0] ?? 0) / w, (vector[1] ?? 0) / w, (vector[2] ?? 0) / w]
            : [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];

    const reproject = (P: number[][], X: [number, number, number]): [number, number] => {
        if (!X.every(Number.isFinite)) return [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
        const h = [
            (P[0]?.[0] ?? 0) * X[0] +
                (P[0]?.[1] ?? 0) * X[1] +
                (P[0]?.[2] ?? 0) * X[2] +
                (P[0]?.[3] ?? 0),
            (P[1]?.[0] ?? 0) * X[0] +
                (P[1]?.[1] ?? 0) * X[1] +
                (P[1]?.[2] ?? 0) * X[2] +
                (P[1]?.[3] ?? 0),
            (P[2]?.[0] ?? 0) * X[0] +
                (P[2]?.[1] ?? 0) * X[1] +
                (P[2]?.[2] ?? 0) * X[2] +
                (P[2]?.[3] ?? 0),
        ];
        return h[2] === 0 ? [h[0] ?? 0, h[1] ?? 0] : [(h[0] ?? 0) / h[2], (h[1] ?? 0) / h[2]];
    };
    const r1 = reproject(P1, point);
    const r2 = reproject(P2, point);
    const error1 = Math.hypot(r1[0] - point1[0], r1[1] - point1[1]);
    const error2 = Math.hypot(r2[0] - point2[0], r2[1] - point2[1]);

    yield emit(
        6,
        `Triangulated point (${point.map((entry) => entry.toFixed(4)).join(", ")}); reprojection errors ${error1.toExponential(2)} and ${error2.toExponential(2)}.`,
        [point],
        new Map<string, EntityState>([
            [`0,0`, "sorted"],
            [`0,1`, "sorted"],
            [`0,2`, "sorted"],
        ]),
        { point, error1, error2 },
    );
}

const module: AlgorithmModule = {
    id: "multiview-triangulation-dlt",
    name: "Multiview Triangulation (DLT)",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        P1: DEFAULT_P1,
        P2: DEFAULT_P2,
        point1: [0.15, -0.1],
        point2: [1.0305, 0],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "for each view k with projection matrix P and image point (x, y)",
        "append the row x·P[2] - P[0]",
        "append the row y·P[2] - P[1]",
        "A is the 4 x 4 stack of those rows",
        "compute the null vector X of A from 3x3 cofactors",
        "divide X by its last coordinate to get the 3D point",
        "reproject X into both views and report the errors",
    ],
    education: {
        intuition:
            "Each image point says that the 3D point lies somewhere on a ray from its camera. Two rays usually meet in one point, so the two views together pin it down. Writing the ray constraint as a cross product turns each view into two linear equations, and solving the resulting homogeneous system finds the common point.",
        invariants: [
            "Every row of A is orthogonal to the true homogeneous point, so A·X = 0 for exact data.",
            "Cofactor expansion produces a null vector whenever A has rank 3.",
            "The homogeneous solution is defined up to scale until its last coordinate is divided out.",
        ],
        correctness:
            "For an exact point, p = P·X up to scale, so p × (P·X) = 0 and both appended rows vanish at X. Thus X is in the null space of A. With two distinct camera centers the two rays are not parallel, A has rank 3, and its null space is one-dimensional, so the computed cofactor vector is the unique solution up to scale. Normalizing the last coordinate recovers the Euclidean point.",
        complexityRationale:
            "The number of views is fixed, so building A and expanding four 3x3 minors takes constant time and constant space, independent of the point coordinates.",
        uses: [
            "3D reconstruction from calibrated camera views",
            "Initializing bundle adjustment",
            "Stereo and multi-camera depth estimation",
        ],
        references: [
            "Hartley and Zisserman, Multiple View Geometry in Computer Vision, Cambridge University Press, 2004",
            "Sutherland, A three-dimensional data structure for computer graphics, 1974",
        ],
        workedExample:
            "With P1 = [I | 0] and a second camera rotated about the y axis, the point (0.3, -0.2, 2) projects to (0.15, -0.1) in the first view and about (1.0305, 0) in the second. Stacking the four equations and taking the cofactor null vector returns a multiple of (0.3, -0.2, 2, 1), and dividing by the last coordinate recovers the original point.",
    },
};

export default module;
