/**
 * farthest-point-sampling.ts - Farthest Point Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Farthest point sampling builds a well-spread subset of a point set. Starting
 * from a seed, it repeatedly adds the point whose distance to the nearest
 * already-selected point is largest. The result is deterministic, covers the
 * input domain evenly, and is the standard initialization for nearest-neighbor
 * indexes, mesh decimation, and centroidal Voronoi computations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * n) for k selections from n points
 *   Space: O(n) for the nearest-selected distances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes at their own coordinates (point layout).
 *   - Selected points are sorted; the newly chosen point is active.
 *   - Unselected points stay unvisited and carry their covering distance.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function distance(a: Point, b: Point): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function makeEntities(
    points: Point[],
    selected: number[],
    current: number,
    minDist: number[],
): VisualEntity[] {
    const chosen = new Set(selected);
    return points.map(([x, y], index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: (index === current
            ? "active"
            : chosen.has(index)
                ? "sorted"
                : "unvisited") as EntityState,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index, x, y, minDist: minDist[index] ?? 0, selected: chosen.has(index) },
    }));
}

function makeEdges(selected: number[]): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let i = 1; i < selected.length; i += 1) {
        edges.push({
            id: `chain-${i}`,
            sourceId: `point-${selected[i - 1]}`,
            targetId: `point-${selected[i]}`,
            label: String(i),
            state: "path",
            directed: false,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Point[]; count?: number; start?: number } | null) ?? {};
    const points: Point[] = Array.isArray(task.points) && task.points.length > 0
        ? task.points.map((p) => [p[0], p[1]] as Point)
        : [
              [50, 180],
              [120, 60],
              [200, 220],
              [280, 90],
              [360, 210],
              [440, 80],
              [90, 320],
              [250, 330],
              [410, 320],
              [300, 170],
          ];
    const n = points.length;
    const requested = Number.isFinite(task.count) ? Math.floor(Number(task.count)) : 5;
    const count = Math.max(1, Math.min(n, requested));
    const start = Number.isFinite(task.start)
        ? Math.max(0, Math.min(n - 1, Math.floor(Number(task.start))))
        : 0;

    const selected: number[] = [start];
    const minDist = points.map((p) => distance(p, points[start] as Point));
    let current = start;
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeEntities(points, selected, current, minDist),
        edges: makeEdges(selected),
        description: `Seed the sample with point ${start} at (${points[start]?.[0]}, ${points[start]?.[1]}).`,
        codeLineNumber: 0,
        layout: "point",
        meta: { selected: [...selected], count },
    };

    yield {
        stepNumber: step++,
        entities: makeEntities(points, selected, -1, minDist),
        edges: makeEdges(selected),
        description: "Initialize every covering distance to the distance from the seed.",
        codeLineNumber: 1,
        layout: "point",
        meta: { minDist: [...minDist] },
    };

    while (selected.length < count) {
        yield {
            stepNumber: step++,
            entities: makeEntities(points, selected, -1, minDist),
            edges: makeEdges(selected),
            description: `Select ${selected.length + 1} of ${count}: scan the covering distances.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { selected: [...selected] },
        };

        let best = -1;
        let bestDist = -1;
        for (let i = 0; i < n; i += 1) {
            if (selected.includes(i)) {
                continue;
            }
            const d = minDist[i] ?? 0;
            if (d > bestDist) {
                bestDist = d;
                best = i;
            }
        }
        if (best < 0) {
            break;
        }

        yield {
            stepNumber: step++,
            entities: makeEntities(points, selected, best, minDist),
            edges: makeEdges(selected),
            description: `Point ${best} has the largest covering distance, ${bestDist.toFixed(2)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { chosen: best, covering: bestDist },
        };

        selected.push(best);
        current = best;
        yield {
            stepNumber: step++,
            entities: makeEntities(points, selected, current, minDist),
            edges: makeEdges(selected),
            description: `Add point ${best} to the sample.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { selected: [...selected] },
        };

        for (let i = 0; i < n; i += 1) {
            const d = distance(points[i] as Point, points[best] as Point);
            minDist[i] = Math.min(minDist[i] ?? Infinity, d);
        }
        yield {
            stepNumber: step++,
            entities: makeEntities(points, selected, -1, minDist),
            edges: makeEdges(selected),
            description: `Lower every covering distance with the distance to point ${best}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { minDist: [...minDist] },
        };
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, selected, -1, minDist),
        edges: makeEdges(selected),
        description: `Return the ${selected.length} selected points in order: ${selected.join(", ")}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { selected: [...selected] },
    };
}

const module: AlgorithmModule = {
    id: "farthest-point-sampling",
    name: "Farthest Point Sampling",
    category: "geometry",
    complexity: { time: "O(k·n)", space: "O(n)" },
    defaultInput: {
        points: [
            [50, 180],
            [120, 60],
            [200, 220],
            [280, 90],
            [360, 210],
            [440, 80],
            [90, 320],
            [250, 330],
            [410, 320],
            [300, 170],
        ],
        count: 5,
        start: 0,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from a seed point s and mark it selected",
        "minDist[j] <- distance(p[j], s) for every point j",
        "repeat until k points are selected",
        "choose j with the largest minDist[j]",
        "mark j selected and record its covering distance",
        "for each point m, minDist[m] <- min(minDist[m], distance(p[m], p[j]))",
        "return the selected points in selection order",
    ],
    education: {
        intuition:
            "A good sample should have no large empty region. Farthest point sampling enforces exactly that: each new point is the one currently worst covered by the sample. The covering distance of a point is its distance to the nearest selected point, so the maximum of those distances is the radius of the largest hole.",
        invariants: [
            "minDist[j] is the distance from point j to the nearest selected point.",
            "Every selected point has covering distance zero.",
            "The next chosen point maximizes the current covering distance.",
            "The largest covering distance never increases from one round to the next.",
        ],
        correctness:
            "By induction, minDist is exact after the initialization and after every update, because adding one selected point can only lower a distance and the update takes the minimum over the new point. Choosing the maximum therefore picks the point that is farthest from the current sample, which is the greedy rule that defines farthest point sampling. The loop runs exactly k-1 times, so the returned list has k distinct points.",
        complexityRationale:
            "Each of the k-1 rounds scans n points to choose the next one and then updates n covering distances, for O(k*n) time. The minDist array and the selected list need O(n) space.",
        uses: [
            "Initializing k-means and other clustering methods",
            "Mesh decimation and point cloud simplification",
            "Constructing hierarchical nearest-neighbor structures",
            "Centroidal Voronoi tessellation and blue-noise-like distributions",
        ],
        references: [
            "Eldar, Lindenbaum, Porat, and Zeevi, The farthest point strategy for progressive image sampling, IEEE Transactions on Image Processing (1997)",
            "Gonzalez, Clustering to minimize the maximum intercluster distance, Theoretical Computer Science (1985)",
            "Hochbaum and Shmoys, A best possible heuristic for the k-center problem, Mathematics of Operations Research (1985)",
        ],
        workedExample:
            "On four points forming a square, starting from the lower-left corner, the first added point is the opposite corner. The next two choices are the remaining corners, and after that every covering distance is zero.",
    },
};

export default module;
