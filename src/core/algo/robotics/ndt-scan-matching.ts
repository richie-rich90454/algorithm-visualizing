/**
 * ndt-scan-matching.ts - Normal Distributions Transform Scan Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * NDT registers a source point cloud onto a target without searching point
 * pairs. The target is cut into grid cells and every occupied cell is summarized
 * by the mean and covariance of its points, so it becomes a Gaussian. A source
 * point transformed by the current pose then contributes the likelihood of its
 * cell, and the pose is optimized by coordinate descent on the summed
 * likelihood:
 *
 *   score(T) = sum over source points of exp(-½ dᵀ Σ⁻¹ d),  d = T·p - mu
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C + I·M·S) for C cells, I iterations, M moves, S source points
 *   Space: O(C + S) for the grid and the transformed points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Target points are idle nodes; cell means are highlighted nodes.
 *   - Source points are active nodes drawn at the current pose.
 *   - An edge links each source point to the cell mean that scores it.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Vec {
    x: number;
    y: number;
}

interface Pose {
    x: number;
    y: number;
    theta: number;
}

interface NdtCell {
    mean: Vec;
    inv: [number, number, number];
    count: number;
}

interface Grid {
    cells: Map<string, NdtCell>;
    minX: number;
    minY: number;
    cellSize: number;
}

const TRUE_POSE: Pose = { x: 0.7, y: -0.4, theta: 0.15 };

function rotate(point: Vec, theta: number): Vec {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    return { x: c * point.x - s * point.y, y: s * point.x + c * point.y };
}

function transform(point: Vec, pose: Pose): Vec {
    const rotated = rotate(point, pose.theta);
    return { x: rotated.x + pose.x, y: rotated.y + pose.y };
}

function inverseTransform(point: Vec, pose: Pose): Vec {
    return rotate({ x: point.x - pose.x, y: point.y - pose.y }, -pose.theta);
}

const DEFAULT_TARGET: Vec[] = (() => {
    const points: Vec[] = [];
    for (let y = 0; y <= 4 + 1e-9; y += 0.25) points.push({ x: 0, y });
    for (let x = 0.25; x <= 3 + 1e-9; x += 0.25) points.push({ x, y: 0 });
    for (let t = 0; t <= 1 + 1e-9; t += 0.0625) points.push({ x: 1.2 + 1.6 * t, y: 2.4 + 1.2 * t });
    return points;
})();

const DEFAULT_SOURCE: Vec[] = DEFAULT_TARGET.map((point) => inverseTransform(point, TRUE_POSE));

function normalizePoints(value: unknown, fallback: Vec[]): Vec[] {
    if (!Array.isArray(value)) return fallback.map((point) => ({ ...point }));
    const points = value
        .filter((entry): entry is [number, number] => Array.isArray(entry) && entry.length >= 2)
        .map((entry) => ({ x: Number(entry[0]) || 0, y: Number(entry[1]) || 0 }))
        .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    return points.length > 0 ? points : fallback.map((point) => ({ ...point }));
}

function buildGrid(points: Vec[], cellSize: number): Grid {
    const minX = Math.min(...points.map((point) => point.x));
    const minY = Math.min(...points.map((point) => point.y));
    const groups = new Map<string, Vec[]>();
    for (const point of points) {
        const key = `${Math.floor((point.x - minX) / cellSize)},${Math.floor((point.y - minY) / cellSize)}`;
        const group = groups.get(key) ?? [];
        group.push(point);
        groups.set(key, group);
    }
    const cells = new Map<string, NdtCell>();
    for (const [key, group] of groups) {
        const count = group.length;
        const mean = {
            x: group.reduce((sum, point) => sum + point.x, 0) / count,
            y: group.reduce((sum, point) => sum + point.y, 0) / count,
        };
        let cxx = 0;
        let cyy = 0;
        let cxy = 0;
        for (const point of group) {
            const dx = point.x - mean.x;
            const dy = point.y - mean.y;
            cxx += dx * dx;
            cyy += dy * dy;
            cxy += dx * dy;
        }
        cxx /= count;
        cyy /= count;
        cxy /= count;
        const a = cxx + 0.02;
        const d = cyy + 0.02;
        const b = cxy;
        const det = Math.max(1e-9, a * d - b * b);
        cells.set(key, { mean, inv: [d / det, -b / det, a / det], count });
    }
    return { cells, minX, minY, cellSize };
}

function cellKey(point: Vec, grid: Grid): string {
    return `${Math.floor((point.x - grid.minX) / grid.cellSize)},${Math.floor((point.y - grid.minY) / grid.cellSize)}`;
}

function scoreAt(pose: Pose, source: Vec[], grid: Grid): number {
    let total = 0;
    for (const point of source) {
        const moved = transform(point, pose);
        const cell = grid.cells.get(cellKey(moved, grid));
        if (!cell) continue;
        const dx = moved.x - cell.mean.x;
        const dy = moved.y - cell.mean.y;
        const squared = cell.inv[0] * dx * dx + 2 * cell.inv[1] * dx * dy + cell.inv[2] * dy * dy;
        total += Math.exp(-0.5 * squared);
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            target?: unknown;
            source?: unknown;
            initialPose?: unknown;
            cellSize?: unknown;
        } | null) ?? {};
    const target = normalizePoints(task.target, DEFAULT_TARGET);
    const source = normalizePoints(task.source, DEFAULT_SOURCE);
    const cellSize = Number.isFinite(task.cellSize)
        ? Math.max(0.25, Math.min(3, Number(task.cellSize)))
        : 1;
    let pose: Pose = Array.isArray(task.initialPose)
        ? {
              x: Number(task.initialPose[0]) || 0,
              y: Number(task.initialPose[1]) || 0,
              theta: Number(task.initialPose[2]) || 0,
          }
        : { x: 0, y: 0, theta: 0 };
    const grid = buildGrid(target, cellSize);
    let score = scoreAt(pose, source, grid);
    let stepScale = 1;
    let iteration = 0;
    let step = 0;

    const node = (id: string, point: Vec, state: EntityState, label: string): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: [point.x, point.y],
        state,
        x: point.x,
        y: point.y,
        width: 0,
        height: 0,
        metadata: { x: point.x, y: point.y },
    });

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        target.forEach((point, index) => entities.push(node(`target-${index}`, point, "idle", "")));
        for (const [key, cell] of grid.cells)
            entities.push(node(`mean-${key}`, cell.mean, "highlight", `${cell.count}`));
        const edges: VisualEdge[] = [];
        source.forEach((point, index) => {
            const moved = transform(point, pose);
            entities.push(node(`source-${index}`, moved, "active", ""));
            const key = cellKey(moved, grid);
            if (grid.cells.has(key)) {
                edges.push({
                    id: `match-${index}-${key}`,
                    sourceId: `source-${index}`,
                    targetId: `mean-${key}`,
                    label: "",
                    state: "active",
                    directed: false,
                });
            }
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                pose: [pose.x, pose.y, pose.theta],
                score: Number(score.toFixed(9)),
                stepScale: Number(stepScale.toFixed(6)),
                iteration,
                cells: grid.cells.size,
                sourcePoints: source.length,
                ...extra,
            },
        };
    };

    yield snap("Read the target and source point sets and the initial pose.", 0);
    yield snap(`Build ${grid.cells.size} NDT grid cell(s) of size ${cellSize} over the target.`, 1);
    for (const [key, cell] of grid.cells) {
        yield snap(
            `Cell ${key}: mean (${cell.mean.x.toFixed(3)}, ${cell.mean.y.toFixed(3)}) over ${cell.count} point(s).`,
            2,
            { cell: key },
        );
        yield snap(
            `Cell ${key}: regularize the covariance and invert it to [${cell.inv.map((value) => value.toFixed(4)).join(", ")}].`,
            3,
            { cell: key },
        );
    }

    while (stepScale > 1e-3 && iteration < 200) {
        yield snap(`Transform every source point by the current pose.`, 4);
        yield snap(`Score the pose: ${score.toFixed(6)}.`, 4);

        let bestPose = pose;
        let bestScore = score;
        const dims: Array<{ key: "x" | "y" | "theta"; base: number }> = [
            { key: "x", base: 0.5 },
            { key: "y", base: 0.5 },
            { key: "theta", base: 0.25 },
        ];
        for (const dim of dims) {
            for (const sign of [1, -1]) {
                const trial: Pose = {
                    x: pose.x + (dim.key === "x" ? sign * dim.base * stepScale : 0),
                    y: pose.y + (dim.key === "y" ? sign * dim.base * stepScale : 0),
                    theta: pose.theta + (dim.key === "theta" ? sign * dim.base * stepScale : 0),
                };
                const trialScore = scoreAt(trial, source, grid);
                if (trialScore > bestScore + 1e-12) {
                    bestScore = trialScore;
                    bestPose = trial;
                }
            }
        }
        yield snap(
            `Tried six moves around the pose; best trial score ${bestScore.toFixed(6)}.`,
            5,
            {
                bestScore: Number(bestScore.toFixed(9)),
            },
        );

        if (bestScore > score) {
            pose = bestPose;
            score = bestScore;
            yield snap(
                `Accept the move to (${pose.x.toFixed(3)}, ${pose.y.toFixed(3)}, ${pose.theta.toFixed(3)}).`,
                6,
            );
        } else {
            stepScale /= 2;
            yield snap(`No move helped; halve the step scale to ${stepScale.toFixed(4)}.`, 7);
        }
        iteration += 1;
    }

    yield snap(
        `Done: pose (${pose.x.toFixed(3)}, ${pose.y.toFixed(3)}, ${pose.theta.toFixed(3)}) with score ${score.toFixed(6)}.`,
        8,
        { finalPose: [pose.x, pose.y, pose.theta], finalScore: Number(score.toFixed(9)) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Matching two point clouds by nearest neighbors is brittle: the pairing flips as the pose moves. NDT instead turns the target into a smooth field of Gaussians, one per grid cell. A source point just asks how likely it is under the Gaussian of the cell it lands in. Sliding the source over that field, the pose that puts the most points into high-probability cells wins, and the field is smooth enough for local search.",
        invariants: [
            "Every occupied cell has a positive-definite regularized covariance.",
            "The score is a sum of terms in [0, 1], so it lies in [0, source points].",
            "The accepted pose never decreases the score.",
        ],
        correctness:
            "Each cell's mean and covariance are the maximum-likelihood Gaussian fit to its points, and adding a small multiple of the identity keeps it invertible even for a single point. For a fixed pose the score is exactly the sum of the Gaussian densities at the transformed source points, so maximizing it maximizes the data likelihood of the registration. Coordinate descent accepts a move only when the score strictly increases; the score is bounded above, so the sequence terminates, and it stops at a local optimum of the NDT likelihood.",
        complexityRationale:
            "Building the grid touches each target point once, O(C + T). Each score evaluation transforms S source points and looks up a hash entry, O(S). Coordinate descent tries six moves per iteration for I iterations, giving O(I·S), and only the grid and current points are stored, O(C + S).",
        uses: [
            "LiDAR scan matching for mobile robots and autonomous vehicles",
            "3D and 2D point-cloud registration in mapping pipelines",
            "Initial alignment before ICP refinement",
        ],
        references: [
            "P. Biber and W. Straßer, 'The Normal Distributions Transform: A New Approach to Laser Scan Matching', IROS 2003",
            "M. Magnusson, A. Lilienthal, and T. Duckett, 'Scan Registration for Autonomous Mining Vehicles Using 3D-NDT', Journal of Field Robotics, 2007",
            "Thrun, Burgard, and Fox, Probabilistic Robotics, Chapter on scan matching",
        ],
        workedExample:
            "A source cloud is the target shifted by (0.7, -0.4) and rotated by 0.15 radians. At the identity pose many source points land in the wrong cells and the score is low. Moving x by half a unit first, then y, then rotating slightly, each accepted move raises the score until the source sits back on the target and the recovered pose is close to the true offset.",
    },
    id: "ndt-scan-matching",
    name: "NDT Scan Matching",
    category: "robotics",
    complexity: { time: "O(C + I·M·S)", space: "O(C + S)" },
    defaultInput: {
        target: DEFAULT_TARGET.map((point) => [point.x, point.y]),
        source: DEFAULT_SOURCE.map((point) => [point.x, point.y]),
        initialPose: [0, 0, 0],
        cellSize: 1,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the target and source point sets and the initial pose",
        "build the NDT grid cells over the target points",
        "for each occupied cell, compute the mean of its points",
        "regularize the covariance and invert it",
        "transform every source point by the current pose; score <- sum over source points of the Gaussian likelihood at its cell",
        "for each pose dimension, try a step in both directions",
        "keep the step that increases the score the most",
        "halve the step size when no direction improves the score",
        "done: report the final pose and score",
    ],
};

export default module;
