/**
 * thin-plate-spline-warp.ts – Thin-plate spline deformation of a grid
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A thin-plate spline (TPS) is the smoothest 2D function that passes through a
 * set of control-point correspondences. It minimizes the bending energy
 * ∫∫ (f_xx² + 2 f_xy² + f_yy²) dx dy, which is the shape a thin metal plate
 * would take if pinned at the control points. The minimizer has the form
 *
 *   f(p) = a0 + a1·x + a2·y + Σ w_i · U(|p − p_i|),   U(r) = r² ln r,
 *
 * with the weights w and affine coefficients a found from one linear system
 * that enforces f(p_i) = q_i together with Σ w_i = Σ w_i x_i = Σ w_i y_i = 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³ + grid · n) – one dense solve plus one evaluation per point
 *   Space: O(n² + grid) – the system matrix and the warped grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Control points are BLUE nodes and their targets are GREEN nodes.
 *   - The grid point being evaluated is YELLOW (comparing).
 *   - The warped grid is drawn as GREEN edges at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The warp interpolates every control correspondence exactly.
 *   - An affine target configuration is reproduced exactly everywhere.
 *   - The kernel matrix is symmetric positive definite on the constrained
 *     subspace, so the solve is stable for distinct control points.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vec = [number, number];

const SCALE = 70;
const GRID = 7;
const GRID_MAX = 4;

/** Thin-plate kernel U(r) = r² ln r, written through r². */
function kernel(r2: number): number {
    return r2 > 0 ? 0.5 * r2 * Math.log(r2) : 0;
}

/** Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const m = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(m[row]![col]!) > Math.abs(m[pivot]![col]!)) pivot = row;
        }
        const swap = m[col]!;
        m[col] = m[pivot]!;
        m[pivot] = swap;
        const diag = m[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = m[row]![col]! / diag;
            if (factor === 0) continue;
            for (let k = col; k <= n; k += 1) {
                m[row]![k] = m[row]![k]! - factor * m[col]![k]!;
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = m[row]![n]!;
        for (let k = row + 1; k < n; k += 1) {
            sum -= m[row]![k]! * x[k]!;
        }
        x[row] = sum / m[row]![row]!;
    }
    return x;
}

function node(id: string, p: Vec, state: VisualEntity["state"], label: string): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: p,
        state,
        x: p[0] * SCALE,
        y: -p[1] * SCALE,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { controls?: Vec[]; targets?: Vec[] } | null) ?? {};
    const controls: Vec[] =
        Array.isArray(task.controls) && task.controls.length >= 3
            ? task.controls
            : [
                  [0, 0],
                  [4, 0],
                  [4, 4],
                  [0, 4],
                  [2, 2],
              ];
    const fallbackTargets: Vec[] = [
        [0.2, -0.2],
        [4.4, 0.3],
        [3.6, 4.5],
        [-0.3, 3.8],
        [2.8, 2.4],
    ];
    const targets: Vec[] = controls.map((point, i) =>
        Array.isArray(task.targets) && task.targets.length === controls.length
            ? task.targets[i]!
            : (fallbackTargets[i] ?? point),
    );
    const n = controls.length;

    let step = 0;
    const nodes: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    controls.forEach((p, i) => nodes.push(node(`c-${i}`, p, "active", `P${i}`)));
    targets.forEach((q, i) => nodes.push(node(`t-${i}`, q, "sorted", `Q${i}`)));
    controls.forEach((_, i) => {
        edges.push({
            id: `pair-${i}`,
            sourceId: `c-${i}`,
            targetId: `t-${i}`,
            label: "",
            state: "comparing",
            directed: true,
        });
    });

    const snapshot = () => ({
        entities: nodes.map((item) => ({ ...item })),
        edges: edges.map((edge) => ({ ...edge })),
    });

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `${n} control points and their target positions.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { controls: controls.map((p) => [...p]), targets: targets.map((q) => [...q]) },
    };
    step += 1;

    if (new Set(controls.map((p) => `${p[0]},${p[1]}`)).size < n) {
        yield {
            stepNumber: step,
            ...snapshot(),
            description: "Control points must be distinct – duplicates make the system singular.",
            codeLineNumber: 1,
            layout: "point",
            meta: { controls: n },
        };
        return;
    }

    const K: number[][] = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            const dx = controls[i]![0] - controls[j]![0];
            const dy = controls[i]![1] - controls[j]![1];
            return kernel(dx * dx + dy * dy);
        }),
    );

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Built the thin-plate kernel matrix K_ij = U(|P_i − P_j|).",
        codeLineNumber: 1,
        layout: "point",
        meta: { K: K.map((row) => [...row]) },
    };
    step += 1;

    const size = n + 3;
    const system: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            system[i]![j] = K[i]![j]!;
        }
        system[i]![n] = 1;
        system[i]![n + 1] = controls[i]![0];
        system[i]![n + 2] = controls[i]![1];
        system[n]![i] = 1;
        system[n + 1]![i] = controls[i]![0];
        system[n + 2]![i] = controls[i]![1];
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Added the affine rows 1, x, y and their zero right-hand sides.",
        codeLineNumber: 2,
        layout: "point",
        meta: { size },
    };
    step += 1;

    const wx = solve(system, [...targets.map((q) => q[0]), 0, 0, 0]);
    const wy = solve(system, [...targets.map((q) => q[1]), 0, 0, 0]);

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Solved the linear system for the weights and affine coefficients.",
        codeLineNumber: 3,
        layout: "point",
        meta: {
            wx: wx.map((v) => Number(v.toFixed(6))),
            wy: wy.map((v) => Number(v.toFixed(6))),
        },
    };
    step += 1;

    const gridPoints: Vec[] = [];
    for (let row = 0; row < GRID; row += 1) {
        for (let col = 0; col < GRID; col += 1) {
            gridPoints.push([(col * GRID_MAX) / (GRID - 1), (row * GRID_MAX) / (GRID - 1)]);
        }
    }

    const evalKernel = (p: Vec): { kx: number; ky: number } => {
        let kx = 0;
        let ky = 0;
        for (let i = 0; i < n; i += 1) {
            const dx = p[0] - controls[i]![0];
            const dy = p[1] - controls[i]![1];
            const u = kernel(dx * dx + dy * dy);
            kx += wx[i]! * u;
            ky += wy[i]! * u;
        }
        return { kx, ky };
    };

    const first = gridPoints[0]!;
    const firstKernel = evalKernel(first);

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Grid point (${first[0]}, ${first[1]}): summed w_i · U(|g − P_i|).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { gx: first[0], gy: first[1], kx: firstKernel.kx, ky: firstKernel.ky },
    };
    step += 1;

    const firstAffineX = wx[n]! + wx[n + 1]! * first[0] + wx[n + 2]! * first[1];
    const firstAffineY = wy[n]! + wy[n + 1]! * first[0] + wy[n + 2]! * first[1];

    yield {
        stepNumber: step,
        ...snapshot(),
        description: `Grid point (${first[0]}, ${first[1]}): added the affine part.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { gx: first[0], gy: first[1], ax: firstAffineX, ay: firstAffineY },
    };
    step += 1;

    const warped: Vec[] = [];
    for (let index = 0; index < gridPoints.length; index += 1) {
        const p = gridPoints[index]!;
        const { kx, ky } = evalKernel(p);
        const x = kx + wx[n]! + wx[n + 1]! * p[0] + wx[n + 2]! * p[1];
        const y = ky + wy[n]! + wy[n + 1]! * p[0] + wy[n + 2]! * p[1];
        warped.push([x, y]);
        const id = `g-${index}`;
        nodes.push({
            id,
            type: "node",
            label: "",
            value: [x, y],
            state: index === 0 ? "comparing" : "visited",
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { gx: p[0], gy: p[1] },
        });

        yield {
            stepNumber: step,
            ...snapshot(),
            description: `Placed grid point (${p[0].toFixed(2)}, ${p[1].toFixed(2)}) at (${x.toFixed(3)}, ${y.toFixed(3)}).`,
            codeLineNumber: 6,
            layout: "point",
            meta: { index, gx: p[0], gy: p[1], x, y },
        };
        step += 1;
    }

    for (let row = 0; row < GRID; row += 1) {
        for (let col = 0; col < GRID; col += 1) {
            const index = row * GRID + col;
            if (col + 1 < GRID) {
                edges.push({
                    id: `h-${index}`,
                    sourceId: `g-${index}`,
                    targetId: `g-${index + 1}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
            if (row + 1 < GRID) {
                edges.push({
                    id: `v-${index}`,
                    sourceId: `g-${index}`,
                    targetId: `g-${index + GRID}`,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
        }
    }

    yield {
        stepNumber: step,
        ...snapshot(),
        description: "Done: the deformed grid follows the control-point correspondence.",
        codeLineNumber: 7,
        layout: "point",
        meta: { points: warped.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a thin sheet of rubber pinned at a few points and pulled to new positions. The sheet settles into the shape that minimizes bending, and the thin-plate spline is exactly that shape. Away from the pins it blends smoothly, and the affine part lets the whole sheet translate, rotate, or stretch without extra bending.",
        invariants: [
            "Every control point maps exactly to its target.",
            "The weights satisfy Σ w_i = Σ w_i x_i = Σ w_i y_i = 0.",
            "Adding an affine target configuration changes the affine coefficients only.",
        ],
        correctness:
            "The TPS energy is minimized by functions of the form a·(1,x,y) + Σ w_i U(|p − P_i|) with the side conditions that remove the kernel's affine null space. The first n equations impose interpolation at the control points and the last three impose the side conditions, so solving the block system gives the unique minimizer. Because U is conditionally positive definite, the system is nonsingular for distinct control points.",
        complexityRationale:
            "The system is (n+3)×(n+3), and dense Gaussian elimination costs O(n³). Evaluating the spline at each grid point sums n kernel terms plus three affine terms, so the grid costs O(grid · n). The matrix is O(n²) and the warped grid is O(grid).",
        uses: [
            "Medical image registration and landmark alignment",
            "Warping and retargeting in graphics and animation",
            "Modeling smooth spatial deformations from sparse measurements",
        ],
        references: [
            "Bookstein, Principal Warps: Thin-Plate Splines and the Decomposition of Deformations, IEEE TPAMI 11 (1989)",
            "Duchon, Splines Minimizing Rotation-Invariant Semi-Norms in Sobolev Spaces (1977)",
        ],
        workedExample:
            "With four corner control points and an affine target set (shift the square by (1, 2)), the kernel weights vanish and only a0 = 1, a1 = 0, a2 = 0, b0 = 2 remain, so every grid point moves by exactly (1, 2).",
    },

    id: "thin-plate-spline-warp",
    name: "Thin-Plate Spline Warp",
    category: "geometry",
    complexity: { time: "O(n³ + grid · n)", space: "O(n² + grid)" },
    defaultInput: {
        controls: [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
            [2, 2],
        ],
        targets: [
            [0.2, -0.2],
            [4.4, 0.3],
            [3.6, 4.5],
            [-0.3, 3.8],
            [2.8, 2.4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from the control points and their target positions",
        "build the thin-plate kernel K_ij = U(|P_i − P_j|)",
        "add the affine rows 1, x, y with zero right-hand side",
        "solve the linear system for weights w and affine coefficients a",
        "for each grid point g, sum w_i · U(|g − P_i|)",
        "add a0 + a1·gx + a2·gy",
        "place the warped point at the sum",
        "done: draw the deformed grid",
    ],
};

export default module;
