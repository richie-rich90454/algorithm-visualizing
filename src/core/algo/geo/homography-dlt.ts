/**
 * homography-dlt.ts – Homography by Direct Linear Transform
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Recovers the 3 by 3 projective transform H that maps source points to
 * destination points. Fixing h33 = 1 leaves eight unknowns, and each point
 * correspondence contributes two linear equations:
 *
 *   x h11 + y h12 + h13 - u x h31 - u y h32 = u
 *   x h21 + y h22 + h23 - v x h31 - v y h32 = v
 *
 * Four correspondences give an 8 by 8 system, solved by Gaussian elimination
 * with partial pivoting. The recovered H is then applied back to every source
 * point to measure the residual.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to build the system plus O(8^3) to solve it
 *   Space: O(8^2) for the augmented matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The active correspondence is YELLOW (comparing).
 *   - Mapped points are GREEN (sorted).
 *   - Edges pair each source with its destination.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - H is normalized so h33 = 1.
 *   - Exact four-point data yields near-zero residuals.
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

function applyH(h: number[][], p: Pt): Pt {
    const denom = (h[2]?.[0] ?? 0) * p[0] + (h[2]?.[1] ?? 0) * p[1] + (h[2]?.[2] ?? 1);
    const u = ((h[0]?.[0] ?? 0) * p[0] + (h[0]?.[1] ?? 0) * p[1] + (h[0]?.[2] ?? 0)) / denom;
    const v = ((h[1]?.[0] ?? 0) * p[0] + (h[1]?.[1] ?? 0) * p[1] + (h[1]?.[2] ?? 0)) / denom;
    return [u, v];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { src?: Pt[]; dst?: Pt[] } | null) ?? {};
    const src: Pt[] = task.src ?? [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
    ];
    const dst: Pt[] = task.dst ?? [
        [1, 1],
        [6, 1],
        [6, 4],
        [1, 3],
    ];
    const n = Math.min(src.length, dst.length);
    const pairs = Math.min(n, 12);
    let step = 0;

    const position = (p: Pt, shift: number): [number, number] => [
        p[0] * 60 + 60 + shift,
        -p[1] * 60 + 280,
    ];

    const emit = (
        active: number,
        mapped: Array<Pt | null>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < pairs; i += 1) {
            const s = src[i] ?? [0, 0];
            const d = dst[i] ?? [0, 0];
            const [sx, sy] = position(s, 0);
            const [dx, dy] = position(d, 30);
            entities.push({
                id: `s-${i}`,
                type: "node" as const,
                label: `s${i}`,
                value: s,
                state: i === active ? "comparing" : "idle",
                x: sx,
                y: sy,
                width: 0,
                height: 0,
                metadata: { index: i },
            });
            entities.push({
                id: `d-${i}`,
                type: "node" as const,
                label: `d${i}`,
                value: d,
                state: i === active ? "comparing" : "idle",
                x: dx,
                y: dy,
                width: 0,
                height: 0,
                metadata: { index: i },
            });
            const m = mapped[i];
            if (m) {
                const [mx, my] = position(m, 30);
                entities.push({
                    id: `m-${i}`,
                    type: "node" as const,
                    label: `m${i}`,
                    value: m,
                    state: "sorted",
                    x: mx,
                    y: my,
                    width: 0,
                    height: 0,
                    metadata: { index: i },
                });
            }
        }

        const edges: VisualEdge[] = [];
        for (let i = 0; i < pairs; i += 1) {
            edges.push({
                id: `pair-${i}`,
                sourceId: `s-${i}`,
                targetId: `d-${i}`,
                label: "",
                state: i === active ? "comparing" : "idle",
                directed: true,
            });
            if (mapped[i]) {
                edges.push({
                    id: `residual-${i}`,
                    sourceId: `d-${i}`,
                    targetId: `m-${i}`,
                    label: "",
                    state: "sorted",
                    directed: false,
                });
            }
        }

        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta,
        };
    };

    yield emit(-1, [], `Fit a homography from ${pairs} point correspondence(s).`, 0, { pairs });
    if (pairs < 4) {
        yield emit(-1, [], "At least four correspondences are needed.", 6, { maxResidual: null });
        return;
    }

    yield emit(-1, [], "Set h33 = 1 and stack two equations per correspondence.", 1, {
        unknowns: 8,
    });

    const A: number[][] = [];
    const b: number[] = [];
    for (let i = 0; i < pairs; i += 1) {
        const [x, y] = src[i] ?? [0, 0];
        const [u, v] = dst[i] ?? [0, 0];
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
        b.push(u);
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
        b.push(v);
        yield emit(i, [], `Stack equations for correspondence ${i}.`, 2, { rows: A.length });
    }

    // Normal equations A^T A h = A^T b, so every correspondence contributes
    // even when there are more than four of them.
    const M: number[][] = Array.from({ length: 8 }, () => new Array<number>(9).fill(0));
    for (let r = 0; r < A.length; r += 1) {
        const row = A[r]!;
        const rhs = b[r] ?? 0;
        for (let i = 0; i < 8; i += 1) {
            for (let j = 0; j < 8; j += 1) {
                M[i]![j] = (M[i]![j] ?? 0) + (row[i] ?? 0) * (row[j] ?? 0);
            }
            M[i]![8] = (M[i]![8] ?? 0) + (row[i] ?? 0) * rhs;
        }
    }
    let singular = false;
    for (let col = 0; col < 8; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < 8; r += 1) {
            if (Math.abs(M[r]?.[col] ?? 0) > Math.abs(M[pivot]?.[col] ?? 0)) pivot = r;
        }
        if (Math.abs(M[pivot]?.[col] ?? 0) < 1e-12) {
            singular = true;
            yield emit(-1, [], `Column ${col} has no pivot – the system is singular.`, 3, {
                column: col,
            });
            break;
        }
        const tmp = M[col] ?? [];
        M[col] = M[pivot] ?? [];
        M[pivot] = tmp;
        for (let r = col + 1; r < 8; r += 1) {
            const factor = (M[r]?.[col] ?? 0) / (M[col]?.[col] ?? 1);
            for (let c = col; c <= 8; c += 1) {
                const row = M[r];
                const upper = M[col];
                if (!row || !upper) continue;
                row[c] = (row[c] ?? 0) - factor * (upper[c] ?? 0);
            }
        }
        yield emit(-1, [], `Pivot row ${pivot} into column ${col} and eliminate below.`, 3, {
            column: col,
        });
    }

    if (singular) {
        yield emit(-1, [], "No unique homography for degenerate correspondences.", 6, {
            maxResidual: null,
        });
        return;
    }

    const h = new Array<number>(8).fill(0);
    for (let r = 7; r >= 0; r -= 1) {
        let sum = M[r]?.[8] ?? 0;
        for (let c = r + 1; c < 8; c += 1) {
            sum -= (M[r]?.[c] ?? 0) * (h[c] ?? 0);
        }
        const diag = M[r]?.[r] ?? 0;
        h[r] = diag === 0 ? 0 : sum / diag;
    }

    const H: number[][] = [
        [h[0] ?? 0, h[1] ?? 0, h[2] ?? 0],
        [h[3] ?? 0, h[4] ?? 0, h[5] ?? 0],
        [h[6] ?? 0, h[7] ?? 0, 1],
    ];
    yield emit(-1, [], "Assemble H from the solution vector.", 4, {
        h11: H[0]?.[0] ?? 0,
        h22: H[1]?.[1] ?? 0,
    });

    const mapped: Array<Pt | null> = new Array<Pt | null>(pairs).fill(null);
    let maxResidual = 0;
    for (let i = 0; i < pairs; i += 1) {
        const p = src[i] ?? [0, 0];
        const target = dst[i] ?? [0, 0];
        const q = applyH(H, p);
        mapped[i] = q;
        const residual = Math.hypot(q[0] - target[0], q[1] - target[1]);
        maxResidual = Math.max(maxResidual, residual);
        yield emit(
            i,
            [...mapped],
            `Map s${i} to (${q[0].toFixed(4)}, ${q[1].toFixed(4)}); residual ${residual.toExponential(2)}.`,
            5,
            {
                residual,
            },
        );
    }

    yield emit(
        -1,
        mapped,
        `Done: H recovered with maximum residual ${maxResidual.toExponential(2)}.`,
        6,
        {
            maxResidual,
            h: H,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A homography is the most general transform that keeps straight lines straight in the plane. Each point pair constrains two entries, so four pairs pin down the eight free numbers once the last entry is fixed to one. Writing those constraints as linear equations turns the fit into ordinary elimination.",
        invariants: [
            "h33 is fixed at one, removing the arbitrary scale of H.",
            "Every correspondence contributes exactly two rows.",
            "Applying H divides by the third coordinate before reading x and y.",
        ],
        correctness:
            "For a true homography, each correspondence satisfies the two equations exactly, so the exact H is a solution of the assembled system. When the points are in general position the 8 by 8 matrix is nonsingular, so Gaussian elimination returns that unique solution. The residual pass then confirms the recovered map reproduces every destination point.",
        complexityRationale:
            "Assembling rows is linear in the number of correspondences, and eliminating an 8 by 8 system is a fixed 512-ish operations. The augmented matrix uses constant space.",
        uses: [
            "Rectifying photographs of planar surfaces",
            "Panorama stitching",
            "Augmented-reality marker tracking",
        ],
        references: [
            "Hartley and Zisserman, Multiple View Geometry, Chapter 4",
            "Sutherland, Three-dimensional data input by tablet, 1974",
        ],
        workedExample:
            "Mapping the unit square to a keystone via H = [[1,0,0],[0,1,0],[0.1,0,1]] sends (1,0) to (1/1.1, 0) ≈ (0.909, 0). Four such correspondences let the DLT recover the same H up to scale.",
    },
    id: "homography-dlt",
    name: "Homography (DLT)",
    category: "geometry",
    complexity: { time: "O(n + 8^3)", space: "O(8^2)" },
    defaultInput: {
        src: [
            [0, 0],
            [4, 0],
            [4, 3],
            [0, 3],
        ],
        dst: [
            [1, 1],
            [6, 1],
            [6, 4],
            [1, 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start: read point correspondences (x_i, y_i) -> (u_i, v_i)",
        "set h33 <- 1 and write two equations per correspondence",
        "assemble the 8 by 8 system A h = b",
        "solve A h = b by Gaussian elimination with partial pivoting",
        "form the 3 by 3 homography H from h",
        "map every source point through H and measure the residual",
        "done: report H and the maximum residual",
    ],
};

export default module;
