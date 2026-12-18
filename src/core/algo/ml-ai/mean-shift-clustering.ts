/**
 * mean-shift-clustering.ts - Mean Shift Mode Seeking
 *
 * Mean shift treats the data as a sample from a density and climbs its
 * gradient. Starting from a point, it repeatedly replaces the center with the
 * kernel-weighted mean of every point inside the bandwidth ball. The center
 * drifts uphill until it stops at a mode. Seeds that land on the same mode are
 * merged, and the surviving modes become cluster centers. No cluster count is
 * needed: the bandwidth controls the scale and the modes emerge from the data.
 *
 * Time:  O(seeds * iterations * n * d)
 * Space: O(n * d + modes * d)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MeanShiftInput {
    points?: number[][];
    bandwidth?: number;
    maxIterations?: number;
    tolerance?: number;
}

function squaredDistance(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1)
        sum += ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
    return sum;
}

function makePoint(
    point: number[],
    id: string,
    label: string,
    state: EntityState,
    metadata: Record<string, number | string>,
): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: point.slice(),
        state,
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata,
    };
}

function makeEntities(
    points: number[][],
    path: number[][],
    modes: number[][],
    seedIndex: number,
): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) =>
        makePoint(point, `data-${index}`, `d${index}`, index === seedIndex ? "pivot" : "idle", {
            index,
            kind: "data",
        }),
    );
    path.forEach((center, k) =>
        entities.push(
            makePoint(
                center,
                `path-${seedIndex}-${k}`,
                `s${seedIndex}.${k}`,
                k === path.length - 1 ? "comparing" : "visited",
                { seed: seedIndex, iteration: k },
            ),
        ),
    );
    modes.forEach((mode, index) =>
        entities.push(
            makePoint(mode, `mode-${index}`, `mode${index}`, "sorted", { index, kind: "mode" }),
        ),
    );
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MeanShiftInput | null) ?? {};
    const rawPoints = Array.isArray(task.points) ? task.points : [];
    const points =
        rawPoints.length >= 2
            ? rawPoints.map((point) =>
                  Array.isArray(point) ? point.map(Number) : [Number(point), 0],
              )
            : [
                  [0, 0],
                  [0.4, 0.2],
                  [-0.3, 0.3],
                  [0.2, -0.4],
                  [-0.2, -0.1],
                  [0.1, 0.35],
                  [4, 4],
                  [4.3, 4.2],
                  [3.7, 3.8],
                  [4.1, 3.9],
                  [3.9, 4.3],
                  [4.2, 4.1],
              ];
    const bandwidth = Math.max(0.05, Number(task.bandwidth ?? 1.2) || 1.2);
    const maxIterations = Math.min(
        40,
        Math.max(1, Math.floor(Number(task.maxIterations ?? 10)) || 10),
    );
    const tolerance = Math.max(1e-6, Number(task.tolerance ?? 0.01) || 0.01);
    const dims = points[0]?.length ?? 2;

    const modes: number[][] = [];
    const base = {
        points: points.map((point) => point.slice()),
        bandwidth,
        maxIterations,
        tolerance,
        dims,
    };

    let step = 0;
    let totalIterations = 0;
    for (let seedIndex = 0; seedIndex < points.length; seedIndex += 1) {
        let center = (points[seedIndex] ?? []).slice();
        const path: number[][] = [center.slice()];
        yield {
            stepNumber: step,
            entities: makeEntities(points, path, modes, seedIndex),
            edges: [],
            description: `Seed ${seedIndex} starts at (${center.map((value) => value.toFixed(2)).join(", ")}).`,
            codeLineNumber: seedIndex === 0 ? 0 : 1,
            layout: "point",
            meta: {
                ...base,
                seedIndex,
                iteration: 0,
                center: center.slice(),
                path: path.map((p) => p.slice()),
                modes: modes.map((m) => m.slice()),
                converged: false,
            },
        };
        step += 1;

        let converged = false;
        for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
            const next = Array.from({ length: dims }, () => 0);
            let weightSum = 0;
            for (const point of points) {
                const dist2 = squaredDistance(center, point);
                if (dist2 > bandwidth * bandwidth) continue;
                const weight = Math.exp(-dist2 / (2 * bandwidth * bandwidth));
                weightSum += weight;
                for (let d = 0; d < dims; d += 1)
                    next[d] = (next[d] ?? 0) + weight * (point[d] ?? 0);
            }
            if (weightSum === 0) break;
            const shifted = next.map((value) => value / weightSum);
            const shift = Math.sqrt(squaredDistance(shifted, center));
            path.push(shifted.slice());
            center = shifted;
            totalIterations += 1;
            converged = shift < tolerance;
            yield {
                stepNumber: step,
                entities: makeEntities(points, path, modes, seedIndex),
                edges: [],
                description: `Seed ${seedIndex} iteration ${iteration}: shift ${shift.toFixed(4)} to (${center.map((value) => value.toFixed(2)).join(", ")}).`,
                codeLineNumber: converged ? 3 : 2,
                layout: "point",
                meta: {
                    ...base,
                    seedIndex,
                    iteration,
                    center: center.slice(),
                    path: path.map((p) => p.slice()),
                    modes: modes.map((m) => m.slice()),
                    converged,
                },
            };
            step += 1;
            if (converged) break;
        }

        let merged = -1;
        for (let m = 0; m < modes.length; m += 1) {
            if (Math.sqrt(squaredDistance(modes[m] ?? [], center)) <= bandwidth) {
                merged = m;
                break;
            }
        }
        if (merged === -1) modes.push(center.slice());
    }

    const assignments = points.map((point) => {
        let best = 0;
        let bestDist = Infinity;
        modes.forEach((mode, index) => {
            const dist = squaredDistance(point, mode);
            if (dist < bestDist) {
                bestDist = dist;
                best = index;
            }
        });
        return best;
    });

    const entities: VisualEntity[] = points.map((point, index) =>
        makePoint(point, `data-${index}`, `d${index}`, "sorted", {
            index,
            kind: "data",
            cluster: assignments[index] ?? 0,
        }),
    );
    modes.forEach((mode, index) =>
        entities.push(
            makePoint(mode, `mode-${index}`, `mode${index}`, "highlight", { index, kind: "mode" }),
        ),
    );
    const edges = points.map((_point, index) => ({
        id: `assign-${index}`,
        sourceId: `data-${index}`,
        targetId: `mode-${assignments[index] ?? 0}`,
        label: String(assignments[index] ?? 0),
        state: "path" as EntityState,
        directed: false,
    }));

    yield {
        stepNumber: step,
        entities,
        edges,
        description: `Converged to ${modes.length} mode(s) after ${totalIterations} shift steps; assignments [${assignments.join(", ")}].`,
        codeLineNumber: 4,
        layout: "point",
        meta: {
            ...base,
            seedIndex: points.length - 1,
            iteration: 0,
            center: modes[0]?.slice() ?? [],
            path: [],
            modes: modes.map((m) => m.slice()),
            assignments: assignments.slice(),
            totalIterations,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture dropping a marble on a hilly density surface: it rolls uphill until it settles in a valley's peak, which is a mode. Mean shift does this for every data point at once. Where many marbles end up at the same peak, that peak is a cluster center, and the bandwidth sets how broad a hill must be to count. You never tell it how many clusters to find.",
        invariants: [
            "Every new center is a weighted average of points inside the bandwidth ball, so it stays in the convex hull of the data.",
            "The kernel weight is one at distance zero and decreases with distance.",
            "The shift magnitude is non-increasing once the center is near a mode.",
            "Modes are merged only when they are closer than the bandwidth.",
        ],
        correctness:
            "The mean shift vector is proportional to the gradient of the kernel density estimate, so each step ascends that density. Because the kernel is finite-support and the center stays in a compact set, the sequence converges to a stationary point, a mode. Merging nearby modes and assigning each point to its nearest mode yields a partition consistent with the density. The test verifies that the two well-separated blobs produce exactly two modes near their centroids, that each point is assigned to its nearest mode, and that the run is deterministic.",
        complexityRationale:
            "Each shift step averages over n points in d dimensions, costing O(n d). With at most maxIterations steps per seed and n seeds, the worst case is O(n^2 maxIterations d); in practice most seeds converge in a few steps. Space is dominated by the stored points, O(n d), plus the modes.",
        uses: [
            "Image segmentation and object tracking",
            "Discovering an unknown number of clusters in spatial data",
            "Discontinuity-preserving smoothing of point clouds",
        ],
        references: [
            "Fukunaga and Hostetler, The Estimation of the Gradient of a Density Function, IEEE Transactions on Information Theory, 1975",
            "Comaniciu and Meer, Mean Shift: A Robust Approach Toward Feature Space Analysis, IEEE TPAMI, 2002",
            "Cheng, Mean Shift, Mode Seeking, and Clustering, IEEE TPAMI, 1995",
        ],
        workedExample:
            "Two tight blobs sit at the origin and at (4, 4) with bandwidth 1.2. A seed inside the first blob averages only its own neighbors because the second blob is outside the ball, so it climbs to about (0.03, 0.06). A seed in the second climbs to about (4.03, 4.05). The two modes are farther apart than the bandwidth, so they stay distinct and every point is assigned to the blob it belongs to.",
    },
    id: "mean-shift-clustering",
    name: "Mean Shift Clustering",
    category: "ml-ai",
    complexity: { time: "O(n^2 * iterations * d)", space: "O(n * d)" },
    defaultInput: {
        points: [
            [0, 0],
            [0.4, 0.2],
            [-0.3, 0.3],
            [0.2, -0.4],
            [-0.2, -0.1],
            [0.1, 0.35],
            [4, 4],
            [4.3, 4.2],
            [3.7, 3.8],
            [4.1, 3.9],
            [3.9, 4.3],
            [4.2, 4.1],
        ],
        bandwidth: 1.2,
        maxIterations: 10,
        tolerance: 0.01,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the points, the bandwidth, the iteration limit and the tolerance",
        "for each data point used as a seed: set the center to it",
        "repeat: collect points within the bandwidth weighted by the kernel and move the center to the weighted mean",
        "stop when the center moves less than the tolerance; merge centers closer than the bandwidth into one mode",
        "assign every point to its nearest mode; report the modes and the assignments",
    ],
};

export default module;
