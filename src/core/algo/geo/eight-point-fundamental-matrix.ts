/**
 * eight-point-fundamental-matrix.ts – Estimate F from point correspondences.
 *
 * Each correspondence (x, y) in view 1 and (u, v) in view 2 gives one linear
 * equation u'ᵀ F x = 0. Stacking at least eight rows and taking the eigenvector
 * of the smallest eigenvalue of AᵀA yields the fundamental matrix up to scale.
 * Hartley normalization and a rank-2 projection keep the estimate stable.
 *
 * Time: O(n) for n correspondences plus a constant 9x9 eigen solve. Space: O(n).
 */
import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];
type Corr = [Pt, Pt];

function matMul(A: number[][], B: number[][]): number[][] {
    const rows = A.length;
    const inner = B.length;
    const cols = (B[0] ?? []).length;
    const out = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let i = 0; i < rows; i += 1) {
        for (let k = 0; k < inner; k += 1) {
            const aik = (A[i] as number[])[k] as number;
            for (let j = 0; j < cols; j += 1) {
                (out[i] as number[])[j] =
                    ((out[i] as number[])[j] as number) + aik * ((B[k] as number[])[j] as number);
            }
        }
    }
    return out;
}

function transpose(A: number[][]): number[][] {
    return (A[0] ?? []).map((_, j) => A.map((row) => row[j] as number));
}

function matVec(A: number[][], v: number[]): number[] {
    return A.map((row) => row.reduce((sum, value, j) => sum + value * (v[j] as number), 0));
}

function cross3(a: number[], b: number[]): number[] {
    return [
        (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
        (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
        (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
    ];
}

/** Cyclic Jacobi eigen decomposition of a real symmetric matrix. */
function jacobiEigen(input: number[][]): { values: number[]; vectors: number[][] } {
    const n = input.length;
    const a = input.map((row) => row.slice());
    const v = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
    );
    for (let sweep = 0; sweep < 100; sweep += 1) {
        let off = 0;
        for (let p = 0; p < n; p += 1)
            for (let q = p + 1; q < n; q += 1) off += ((a[p] as number[])[q] as number) ** 2;
        if (off < 1e-22) break;
        for (let p = 0; p < n; p += 1) {
            for (let q = p + 1; q < n; q += 1) {
                const apq = (a[p] as number[])[q] as number;
                if (Math.abs(apq) < 1e-18) continue;
                const theta =
                    (((a[q] as number[])[q] as number) - ((a[p] as number[])[p] as number)) /
                    (2 * apq);
                const sign = theta >= 0 ? 1 : -1;
                const t = sign / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
                const c = 1 / Math.sqrt(t * t + 1);
                const s = t * c;
                for (let k = 0; k < n; k += 1) {
                    const akp = (a[k] as number[])[p] as number;
                    const akq = (a[k] as number[])[q] as number;
                    (a[k] as number[])[p] = c * akp - s * akq;
                    (a[k] as number[])[q] = s * akp + c * akq;
                }
                for (let k = 0; k < n; k += 1) {
                    const apk = (a[p] as number[])[k] as number;
                    const aqk = (a[q] as number[])[k] as number;
                    (a[p] as number[])[k] = c * apk - s * aqk;
                    (a[q] as number[])[k] = s * apk + c * aqk;
                }
                for (let k = 0; k < n; k += 1) {
                    const vkp = (v[k] as number[])[p] as number;
                    const vkq = (v[k] as number[])[q] as number;
                    (v[k] as number[])[p] = c * vkp - s * vkq;
                    (v[k] as number[])[q] = s * vkp + c * vkq;
                }
            }
        }
    }
    return { values: a.map((row, i) => row[i] as number), vectors: v };
}

function normalizeView(points: Pt[]): { T: number[][]; out: Pt[] } {
    const cx = points.reduce((sum, p) => sum + p[0], 0) / points.length;
    const cy = points.reduce((sum, p) => sum + p[1], 0) / points.length;
    const meanDist =
        points.reduce((sum, p) => sum + Math.hypot(p[0] - cx, p[1] - cy), 0) / points.length;
    const scale = meanDist > 1e-12 ? Math.SQRT2 / meanDist : 1;
    return {
        T: [
            [scale, 0, -scale * cx],
            [0, scale, -scale * cy],
            [0, 0, 1],
        ],
        out: points.map(([x, y]) => [(x - cx) * scale, (y - cy) * scale] as Pt),
    };
}

function enforceRank2(F: number[][]): { F: number[][]; smallest: number } {
    const FtF = matMul(transpose(F), F);
    const { values, vectors: V } = jacobiEigen(FtF);
    const order = [0, 1, 2].sort((i, j) => (values[j] as number) - (values[i] as number));
    const singular = order.map((i) => Math.sqrt(Math.max(0, values[i] as number)));
    const vecs = order.map((i) => [V[0]?.[i] ?? 0, V[1]?.[i] ?? 0, V[2]?.[i] ?? 0]);
    const u: number[][] = [];
    for (let k = 0; k < 2; k += 1) {
        const fv = matVec(F, vecs[k] as number[]);
        const s = singular[k] as number;
        u.push(fv.map((value) => (s > 1e-12 ? value / s : 0)));
    }
    u.push(cross3(u[0] as number[], u[1] as number[]));
    const out = Array.from({ length: 3 }, () => new Array<number>(3).fill(0));
    for (let k = 0; k < 2; k += 1) {
        const s = singular[k] as number;
        const uk = u[k] as number[];
        const vk = vecs[k] as number[];
        for (let i = 0; i < 3; i += 1) {
            for (let j = 0; j < 3; j += 1) {
                (out[i] as number[])[j] =
                    ((out[i] as number[])[j] as number) + s * (uk[i] as number) * (vk[j] as number);
            }
        }
    }
    return { F: out, smallest: singular[2] as number };
}

function node(id: string, p: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0],
        y: p[1],
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { correspondences?: Corr[] } | null) ?? {};
    const corr: Corr[] = task.correspondences ?? [
        [
            [10, 20],
            [18, 24],
        ],
        [
            [40, 30],
            [52, 28],
        ],
        [
            [70, 15],
            [78, 8],
        ],
        [
            [120, 60],
            [134, 52],
        ],
        [
            [160, 90],
            [178, 84],
        ],
        [
            [90, 110],
            [96, 122],
        ],
        [
            [30, 140],
            [22, 150],
        ],
        [
            [140, 150],
            [152, 162],
        ],
    ];
    const n = corr.length;

    let step = 0;
    const emit = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        corr.forEach(([p1, p2], i) => {
            entities.push(node(`a-${i}`, p1, i === n - 1 ? "active" : "idle", `a${i}`));
            entities.push(node(`b-${i}`, p2, i === n - 1 ? "comparing" : "idle", `b${i}`));
            edges.push({
                id: `m-${i}`,
                sourceId: `a-${i}`,
                targetId: `b-${i}`,
                label: String(i),
                state: "idle" as const,
                directed: false,
            });
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { correspondences: n, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        n === 0
            ? "No correspondences – nothing to estimate."
            : `Start with ${n} point correspondences between two views.`,
    );
    if (n === 0) return;

    const view1 = normalizeView(corr.map(([p]) => p));
    const view2 = normalizeView(corr.map(([, p]) => p));
    yield emit(
        1,
        "Normalize each view: center at the centroid and scale the mean distance to sqrt(2).",
        {
            scale1: view1.T[0]?.[0] as number,
            scale2: view2.T[0]?.[0] as number,
        },
    );

    const rows: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const [x, y] = view1.out[i] as Pt;
        const [u, v] = view2.out[i] as Pt;
        rows.push([u * x, u * y, u, v * x, v * y, v, x, y, 1]);
        yield emit(2, `Row ${i} from correspondence ${i}: [u*x, u*y, u, v*x, v*y, v, x, y, 1].`, {
            row: i,
        });
    }

    const A = rows;
    const ATA = matMul(transpose(A), A);
    yield emit(3, "Form the 9 by 9 normal matrix A^T A.", { size: 9 });

    const { values, vectors } = jacobiEigen(ATA);
    let smallest = 0;
    for (let i = 1; i < values.length; i += 1)
        if ((values[i] as number) < (values[smallest] as number)) smallest = i;
    yield emit(
        4,
        `Eigen solve: smallest eigenvalue ${(values[smallest] as number).toExponential(3)} at index ${smallest}.`,
        {
            eigenvalue: values[smallest] as number,
        },
    );

    const flat = Array.from({ length: 9 }, (_, r) => vectors[r]?.[smallest] ?? 0);
    const Fraw = [flat.slice(0, 3), flat.slice(3, 6), flat.slice(6, 9)];
    yield emit(5, "Reshape the eigenvector into the 3 by 3 fundamental matrix F.", {
        determinant:
            Fraw[0]![0]! * (Fraw[1]![1]! * Fraw[2]![2]! - Fraw[1]![2]! * Fraw[2]![1]!) -
            Fraw[0]![1]! * (Fraw[1]![0]! * Fraw[2]![2]! - Fraw[1]![2]! * Fraw[2]![0]!) +
            Fraw[0]![2]! * (Fraw[1]![0]! * Fraw[2]![1]! - Fraw[1]![1]! * Fraw[2]![0]!),
    });

    const { F: F2, smallest: smallestSingular } = enforceRank2(Fraw);
    yield emit(
        6,
        `Enforce rank 2 by deleting the smallest singular value ${smallestSingular.toExponential(3)}.`,
        {
            smallestSingular,
        },
    );

    const F = matMul(matMul(transpose(view2.T), F2), view1.T);
    const norm = Math.max(...F.flat().map((value) => Math.abs(value)));
    const Fn = F.map((row) => row.map((value) => value / (norm || 1)));
    let residual = 0;
    for (const [p1, p2] of corr) {
        const Fx = matVec(Fn, [p1[0], p1[1], 1]);
        const value = Math.abs(
            p2[0] * (Fx[0] as number) + p2[1] * (Fx[1] as number) + (Fx[2] as number),
        );
        residual = Math.max(residual, value);
    }
    yield emit(
        7,
        `Undo normalization. Max epipolar residual on the input: ${residual.toExponential(3)}.`,
        {
            F: Fn.flat(),
            residualMax: residual,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two photographs of the same scene are tied together by the epipolar constraint: for a point x in the first image, its match in the second must lie on a line, and that line is Fx. Each correspondence therefore gives one linear equation in the nine entries of F. Eight correspondences determine F up to scale, and more give a least-squares fit.",
        invariants: [
            "Every correspondence satisfies u'ᵀ F x = 0 up to the estimation error.",
            "The final F is rank 2, so its determinant is zero and its epipolar lines form a pencil.",
            "Normalization is a similarity transform in each image, so it does not change the zero set of the constraint.",
        ],
        correctness:
            "For a true correspondence there are camera matrices with x = P X and x' = P' X, and F = [e']_x P' P⁺ satisfies x'ᵀ F x = 0 identically. Stacking the equations gives A f = 0, whose least-squares solution is the eigenvector of AᵀA with the smallest eigenvalue. Hartley normalization conditions A so the eigenvector is accurate, and projecting F onto rank 2 removes the noise component along the third singular direction. Undoing the normalization transforms is the similarity F = T2ᵀ F̂ T1, which preserves the constraint because x̃ = T1 x and x̃' = T2 x'.",
        complexityRationale:
            "Building the n rows costs O(n), forming AᵀA costs O(n) with a fixed nine columns, and the Jacobi eigen solve on a 9x9 matrix is a constant number of rotations. Space is O(n) for the rows and O(1) for the matrices.",
        uses: [
            "Structure from motion and stereo calibration",
            "Epipolar rectification for stereo matching",
            "Outlier rejection in feature matching (RANSAC with the eight-point solver)",
        ],
        references: [
            "Longuet-Higgins, A computer algorithm for reconstructing a scene from two projections, Nature 1981",
            "Hartley and Zisserman, Multiple View Geometry in Computer Vision, Cambridge University Press",
            "Hartley, In defense of the eight-point algorithm, IEEE TPAMI 1997",
        ],
        workedExample:
            "Two cameras with the same intrinsics look at a few 3D points. Each correspondence gives a row such as [u*x, u*y, u, v*x, v*y, v, x, y, 1] after normalization. The smallest eigenvector of the stacked normal matrix, reshaped and projected to rank 2, is the fundamental matrix. Multiplying it by a point from view 1 gives the epipolar line in view 2, and the matching point lies on that line to within numerical error.",
    },
    id: "eight-point-fundamental-matrix",
    name: "Eight-Point Fundamental Matrix",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        correspondences: [
            [
                [10, 20],
                [18, 24],
            ],
            [
                [40, 30],
                [52, 28],
            ],
            [
                [70, 15],
                [78, 8],
            ],
            [
                [120, 60],
                [134, 52],
            ],
            [
                [160, 90],
                [178, 84],
            ],
            [
                [90, 110],
                [96, 122],
            ],
            [
                [30, 140],
                [22, 150],
            ],
            [
                [140, 150],
                [152, 162],
            ],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given at least eight point correspondences between two views",
        "normalize each view: subtract the centroid and scale to unit spread",
        "build one row per correspondence from the normalized coordinates",
        "form the 9 by 9 matrix A^T A",
        "take the eigenvector of the smallest eigenvalue as the flattened F",
        "reshape it into the 3 by 3 fundamental matrix",
        "enforce rank 2 by deleting the smallest singular value",
        "undo the normalization and report F",
    ],
};

export default module;
