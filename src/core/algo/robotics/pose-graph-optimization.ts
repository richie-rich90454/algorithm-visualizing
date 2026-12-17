/**
 * pose-graph-optimization.ts - Pose Graph Optimization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Refines a set of 2D robot poses so that the relative poses between them
 * match odometry and loop-closure measurements as closely as possible. Each
 * edge contributes a residual between the measured relative pose and the
 * relative pose predicted by the current estimates. Gauss-Newton accumulates
 * the residual Jacobians into a sparse normal system, damped by a
 * Levenberg-Marquardt term, and solves for a pose update. The first pose is
 * anchored to fix the global gauge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I (E + (3N)^3)) for I iterations, E edges, N poses
 *   Space: O(N^2 + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Poses are nodes at their estimated positions.
 *   - Edges are the relative-pose constraints, labeled with their weight.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The chi-square cost never increases across accepted iterations.
 *   - The first pose stays fixed, removing the global translation/rotation.
 *   - The final estimate satisfies the first-order optimality condition.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Pose {
    x: number;
    y: number;
    theta: number;
}

interface Edge {
    from: number;
    to: number;
    dx: number;
    dy: number;
    dtheta: number;
    weight?: number;
}

interface Task {
    poses?: Pose[];
    edges?: Edge[];
    iterations?: number;
}

function wrap(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

function clonePoses(poses: Pose[]): Pose[] {
    return poses.map((p) => ({ x: p.x, y: p.y, theta: p.theta }));
}

interface Residual {
    e: [number, number, number];
    ai: number[][];
    aj: number[][];
    weight: number;
}

function residual(poses: Pose[], edge: Edge): Residual {
    const pi = poses[edge.from]!;
    const pj = poses[edge.to]!;
    const c = Math.cos(pi.theta);
    const s = Math.sin(pi.theta);
    const dx = pj.x - pi.x;
    const dy = pj.y - pi.y;
    const predictedX = c * dx + s * dy;
    const predictedY = -s * dx + c * dy;
    const predictedTheta = wrap(pj.theta - pi.theta);
    const e: [number, number, number] = [
        predictedX - edge.dx,
        predictedY - edge.dy,
        wrap(predictedTheta - edge.dtheta),
    ];
    const ai = [
        [-c, -s, predictedY],
        [s, -c, -predictedX],
        [0, 0, -1],
    ];
    const aj = [
        [c, s, 0],
        [-s, c, 0],
        [0, 0, 1],
    ];
    return { e, ai, aj, weight: Math.max(0.01, edge.weight ?? 1) };
}

function totalCost(poses: Pose[], edges: Edge[]): number {
    let cost = 0;
    for (const edge of edges) {
        const r = residual(poses, edge);
        cost += r.weight * (r.e[0] ** 2 + r.e[1] ** 2 + r.e[2] ** 2);
    }
    return cost;
}

function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row) => [...row]);
    const b = [...rhs];
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(a[pivot]?.[col] ?? 0) < 1e-12) continue;
        [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
        [b[col], b[pivot]] = [b[pivot] as number, b[col] as number];
        const diagonal = a[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            if (factor === 0) continue;
            for (let k = col; k < n; k += 1) {
                (a[row] as number[])[k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
            b[row] = (b[row] ?? 0) - factor * (b[col] ?? 0);
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = b[row] ?? 0;
        for (let k = row + 1; k < n; k += 1) sum -= (a[row]?.[k] ?? 0) * (x[k] ?? 0);
        x[row] = sum / (a[row]?.[row] ?? 1);
    }
    return x;
}

interface NormalSystem {
    h: number[][];
    b: number[];
}

function buildSystem(poses: Pose[], edges: Edge[], lambda: number): NormalSystem {
    const n = poses.length * 3;
    const fullH: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const fullB = new Array<number>(n).fill(0);
    const addBlock = (row: number, col: number, block: number[][], sign: number): void => {
        for (let r = 0; r < 3; r += 1) {
            for (let c = 0; c < 3; c += 1) {
                (fullH[row + r] as number[])[col + c] += sign * (block[r]?.[c] ?? 0);
            }
        }
    };
    for (const edge of edges) {
        const r = residual(poses, edge);
        const w = r.weight;
        const aiTai: number[][] = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ];
        const aiTaj: number[][] = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ];
        const ajTaj: number[][] = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ];
        for (let a = 0; a < 3; a += 1) {
            for (let bIdx = 0; bIdx < 3; bIdx += 1) {
                for (let k = 0; k < 3; k += 1) {
                    (aiTai[a] as number[])[bIdx] +=
                        (r.ai[k]?.[a] ?? 0) * (r.ai[k]?.[bIdx] ?? 0) * w;
                    (aiTaj[a] as number[])[bIdx] +=
                        (r.ai[k]?.[a] ?? 0) * (r.aj[k]?.[bIdx] ?? 0) * w;
                    (ajTaj[a] as number[])[bIdx] +=
                        (r.aj[k]?.[a] ?? 0) * (r.aj[k]?.[bIdx] ?? 0) * w;
                }
            }
        }
        addBlock(edge.from * 3, edge.from * 3, aiTai, 1);
        addBlock(edge.from * 3, edge.to * 3, aiTaj, 1);
        for (let a = 0; a < 3; a += 1) {
            for (let bIdx = 0; bIdx < 3; bIdx += 1) {
                (fullH[edge.to * 3 + a] as number[])[edge.from * 3 + bIdx] += aiTaj[bIdx]?.[a] ?? 0;
            }
        }
        addBlock(edge.to * 3, edge.to * 3, ajTaj, 1);
        for (let a = 0; a < 3; a += 1) {
            for (let k = 0; k < 3; k += 1) {
                fullB[edge.from * 3 + a] =
                    (fullB[edge.from * 3 + a] ?? 0) + w * (r.ai[k]?.[a] ?? 0) * (r.e[k] ?? 0);
                fullB[edge.to * 3 + a] =
                    (fullB[edge.to * 3 + a] ?? 0) + w * (r.aj[k]?.[a] ?? 0) * (r.e[k] ?? 0);
            }
        }
    }
    const m = Math.max(0, n - 3);
    const h: number[][] = Array.from({ length: m }, (_, row) =>
        Array.from(
            { length: m },
            (_, col) => (fullH[row + 3]?.[col + 3] ?? 0) + (row === col ? lambda : 0),
        ),
    );
    return { h, b: fullB.slice(3) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const initial: Pose[] = clonePoses(
        task.poses ?? [
            { x: 104, y: 296, theta: 0.05 },
            { x: 176, y: 244, theta: 0.44 },
            { x: 274, y: 254, theta: 1.05 },
            { x: 326, y: 326, theta: 1.55 },
            { x: 224, y: 366, theta: 2.45 },
        ],
    );
    const edges: Edge[] = (
        task.edges ?? [
            { from: 0, to: 1, dx: 80, dy: -60, dtheta: 0.5, weight: 1 },
            { from: 1, to: 2, dx: 83.78, dy: -34.37, dtheta: 0.5, weight: 1 },
            { from: 2, to: 3, dx: 99.74, dy: -7.26, dtheta: 0.6, weight: 1 },
            { from: 3, to: 4, dx: 43.19, dy: 108.79, dtheta: 0.8, weight: 1 },
            { from: 4, to: 0, dx: 41.2, dy: 132.67, dtheta: -2.4, weight: 2 },
        ]
    ).filter((e) => e.from >= 0 && e.from < initial.length && e.to >= 0 && e.to < initial.length);
    const iterations = Math.max(1, Math.min(20, Math.floor(task.iterations ?? 8)));
    let poses = clonePoses(initial);
    let step = 0;

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = poses.map((p, i) => ({
            id: `p-${i}`,
            type: "node",
            label: `p${i}`,
            value: [p.x, p.y, p.theta],
            state: i === 0 ? "highlight" : "active",
            x: p.x,
            y: p.y,
            width: 0,
            height: 0,
            metadata: { x: p.x, y: p.y, theta: p.theta, index: i },
        }));
        const visualEdges: VisualEdge[] = edges.map((edge, i) => ({
            id: `e-${i}`,
            sourceId: `p-${edge.from}`,
            targetId: `p-${edge.to}`,
            label: `${edge.weight ?? 1}`,
            state: "idle" as EntityState,
            directed: true,
        }));
        return {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                cost: totalCost(poses, edges),
                poses: poses.map((p) => [p.x, p.y, p.theta]),
                ...extra,
            },
        };
    };

    yield snap(
        `Set up ${poses.length} poses and ${edges.length} relative-pose constraints with cost ${totalCost(poses, edges).toFixed(2)}.`,
        0,
        { iteration: 0 },
    );
    step += 1;

    let lambda = 1e-3;
    for (let iter = 0; iter < iterations; iter += 1) {
        const baseCost = totalCost(poses, edges);
        const residuals = edges.map((edge) => residual(poses, edge));
        const residualNorm = Math.sqrt(
            residuals.reduce(
                (sum, r) => sum + r.weight * (r.e[0] ** 2 + r.e[1] ** 2 + r.e[2] ** 2),
                0,
            ),
        );
        yield snap(
            `Iteration ${iter}: residual norm is ${residualNorm.toFixed(3)} at cost ${baseCost.toFixed(2)}.`,
            1,
            { iteration: iter, residualNorm },
        );
        step += 1;

        let accepted = false;
        for (let attempt = 0; attempt < 6 && !accepted; attempt += 1) {
            const { h, b } = buildSystem(poses, edges, lambda);
            const bNorm = Math.sqrt(b.reduce((sum, v) => sum + v * v, 0));
            yield snap(
                `Assemble H and b: ||b|| = ${bNorm.toFixed(2)}, damping ${lambda.toExponential(1)}.`,
                2,
                { iteration: iter, attempt, bNorm, lambda },
            );
            step += 1;

            const solution = solveLinear(
                h,
                b.map((v) => -v),
            );
            const delta = [0, 0, 0, ...solution];
            const deltaNorm = Math.sqrt(delta.reduce((sum, v) => sum + v * v, 0));
            const candidate = poses.map((p, i) => ({
                x: p.x + (delta[i * 3] ?? 0),
                y: p.y + (delta[i * 3 + 1] ?? 0),
                theta: wrap(p.theta + (delta[i * 3 + 2] ?? 0)),
            }));
            const candidateCost = totalCost(candidate, edges);
            const improve = candidateCost < baseCost - 1e-12;
            yield snap(
                `Solve (H + lambda I) delta = -b: ||delta|| = ${deltaNorm.toFixed(3)}, trial cost ${candidateCost.toFixed(2)}.`,
                3,
                { iteration: iter, attempt, lambda, deltaNorm, candidateCost, accepted: improve },
            );
            step += 1;

            if (improve) {
                poses = candidate;
                accepted = true;
                lambda /= 2;
                yield snap(
                    `Accept the update: cost falls from ${baseCost.toFixed(2)} to ${candidateCost.toFixed(2)}.`,
                    4,
                    { iteration: iter, attempt, lambda, accepted: true },
                );
                step += 1;
            } else {
                lambda *= 10;
            }
        }
        if (!accepted) break;
    }

    const finalCost = totalCost(poses, edges);
    yield snap(`Done: the optimized poses have chi-square cost ${finalCost.toFixed(3)}.`, 5, {
        finalCost,
        iterations,
    });
}

const module: AlgorithmModule = {
    id: "pose-graph-optimization",
    name: "Pose Graph Optimization",
    category: "robotics",
    complexity: { time: "O(I (E + (3N)^3))", space: "O(N^2 + E)" },
    defaultInput: {
        poses: [
            { x: 104, y: 296, theta: 0.05 },
            { x: 176, y: 244, theta: 0.44 },
            { x: 274, y: 254, theta: 1.05 },
            { x: 326, y: 326, theta: 1.55 },
            { x: 224, y: 366, theta: 2.45 },
        ],
        edges: [
            { from: 0, to: 1, dx: 80, dy: -60, dtheta: 0.5, weight: 1 },
            { from: 1, to: 2, dx: 83.78, dy: -34.37, dtheta: 0.5, weight: 1 },
            { from: 2, to: 3, dx: 99.74, dy: -7.26, dtheta: 0.6, weight: 1 },
            { from: 3, to: 4, dx: 43.19, dy: 108.79, dtheta: 0.8, weight: 1 },
            { from: 4, to: 0, dx: 41.2, dy: 132.67, dtheta: -2.4, weight: 2 },
        ],
        iterations: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the initial poses, the relative measurements, and the weights",
        "for each edge, predict the relative pose and compute the residual e",
        "accumulate the Jacobian blocks w A^T A into H and w A^T e into b",
        "anchor the first pose and solve (H + lambda I) delta = -b",
        "update every pose by delta when the cost decreases",
        "done: report the final chi-square cost",
    ],
    education: {
        intuition:
            "Odometry drifts, but revisiting a place gives a measurement that ties the drifting chain back to where it started. Pose graph optimization treats the poses as variables and every measurement as a spring pulling them into agreement. Linearizing each spring gives a least-squares system whose solution is the most consistent set of poses.",
        invariants: [
            "The first pose never moves, so the solution is not free to translate or rotate.",
            "The chi-square cost is nonincreasing across accepted updates.",
            "Each residual is invariant to a global rigid transform of all poses.",
        ],
        correctness:
            "The cost is a sum of squared, weighted residuals between measured and predicted relative poses. Gauss-Newton replaces each residual by its first-order expansion, yielding the normal equations H delta = -b. The Levenberg-Marquardt term keeps H positive definite, and accepting only cost-decreasing steps guarantees convergence to a local minimum. At convergence b is zero, the first-order condition for a stationary point of the chi-square objective.",
        complexityRationale:
            "Each iteration evaluates E residuals and assembles a 3N x 3N system in O(E + N^2) work, then solves it densely in O((3N)^3). Over I iterations this is O(I(E + (3N)^3)) time, and the system itself needs O(N^2) space.",
        uses: [
            "SLAM back-ends for mobile robots and drones",
            "Bundle-adjustment-style calibration of camera rigs",
            "Teaching least-squares optimization on a real robotics problem",
        ],
        references: [
            "Lu and Milios, Globally Consistent Range Scan Alignment for Environment Mapping, 1997",
            "Grisetti, Kummerle, Stachniss, and Burgard, A Tutorial on Graph-Based SLAM, 2010",
        ],
        workedExample:
            "Five poses in a loop with one noisy loop closure: the odometry chain accumulates drift, so the loop edge has a large residual. Gauss-Newton distributes that error over all five poses, lowering the cost each iteration until the loop closes smoothly.",
    },
};

export default module;
