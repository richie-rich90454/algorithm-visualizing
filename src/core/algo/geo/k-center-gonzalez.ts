/**
 * k-center-gonzalez.ts – Greedy k-center clustering (Gonzalez)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The k-center problem asks for k centers that minimize the largest distance
 * from any point to its nearest center. Gonzalez's greedy rule is simple:
 * start from one center, repeatedly add the point that is currently farthest
 * from every center. This 2-approximation runs in O(k · n) distance checks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k · n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Centers are PINK (pivot) while chosen and GREEN (sorted) at the end.
 *   - Each point links to its nearest center with a CYAN edge (path).
 *   - The point chosen next is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The radius never exceeds twice the optimal k-center radius.
 *   - Every point is assigned to exactly one center.
 *   - The first center is point 0, so the result is deterministic.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 0],
    [0, 1],
    [6, 0],
    [7, 0],
    [6, 1],
    [3, 4],
    [4, 4],
    [3, 5],
];

const SCALE = 30;

function distance2(a: Pt, b: Pt): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return dx * dx + dy * dy;
}

/**
 * Assign every point to its nearest center.
 *
 * @param points The point set.
 * @param centers Indices of the current centers.
 * @returns For each point, the index of its nearest center.
 */
function assign(points: Pt[], centers: number[]): number[] {
    return points.map((point, index) => {
        let best = centers[0] ?? 0;
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const center of centers) {
            const candidate = points[center] ?? [0, 0];
            const d = distance2(point, candidate);
            if (d < bestDistance || (d === bestDistance && center < best)) {
                bestDistance = d;
                best = center;
            }
        }
        return best;
    });
}

/**
 * The greedy k-center generator.
 *
 * @param input `{ points, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; k?: number } | null) ?? {};
    const points: Pt[] = (task.points ?? DEFAULT_POINTS).map(
        ([x, y]) => [Number(x), Number(y)] as Pt,
    );
    const n = points.length;
    const k = Math.max(1, Math.min(n, Math.round(Number(task.k ?? 3))));

    let step = 0;
    const centers: number[] = [];
    let assigned: number[] = new Array<number>(n).fill(-1);
    let farthest = -1;

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState>,
        showAssignments: boolean,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map(([x, y], index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: [x, y],
            state: states.get(index) ?? "unvisited",
            x: x * SCALE,
            y: -y * SCALE,
            width: 0,
            height: 0,
            metadata: { index },
        }));
        const edges: VisualEdge[] = [];
        if (showAssignments) {
            assigned.forEach((center, index) => {
                if (center < 0 || center === index) {
                    return;
                }
                const from = points[index] ?? [0, 0];
                const to = points[center] ?? [0, 0];
                edges.push({
                    id: `assign-${index}`,
                    sourceId: `p-${index}`,
                    targetId: `p-${center}`,
                    label: Math.hypot(from[0] - to[0], from[1] - to[1]).toFixed(2),
                    state: "path",
                    directed: false,
                });
            });
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    const radiusOf = (): number => {
        let radius = 0;
        assigned.forEach((center, index) => {
            if (center < 0) {
                return;
            }
            const point = points[index] ?? [0, 0];
            const target = points[center] ?? [0, 0];
            radius = Math.max(radius, Math.hypot(point[0] - target[0], point[1] - target[1]));
        });
        return radius;
    };

    yield frame(0, `Greedy k-center over ${n} points with k = ${k}.`, new Map(), false, {
        points: n,
        k,
    });
    step += 1;

    centers.push(0);
    yield frame(1, "Pick point 0 as the first center.", new Map([[0, "pivot"]]), false, {
        centers: [0],
    });
    step += 1;

    while (centers.length < k) {
        assigned = assign(points, centers);
        const centerStates = new Map<number, EntityState>();
        for (const center of centers) {
            centerStates.set(center, "pivot");
        }
        yield frame(
            2,
            `Assign every point to its nearest of ${centers.length} center(s).`,
            centerStates,
            true,
            { centers: [...centers], radius: radiusOf() },
        );
        step += 1;

        farthest = -1;
        let farthestDistance = -1;
        assigned.forEach((center, index) => {
            if (centers.includes(index)) {
                return;
            }
            const point = points[index] ?? [0, 0];
            const target = points[center] ?? [0, 0];
            const d = Math.hypot(point[0] - target[0], point[1] - target[1]);
            if (d > farthestDistance) {
                farthestDistance = d;
                farthest = index;
            }
        });
        const compareStates = new Map(centerStates);
        if (farthest >= 0) {
            compareStates.set(farthest, "comparing");
        }
        yield frame(
            3,
            farthest >= 0
                ? `Point ${farthest} is farthest from its center at ${farthestDistance.toFixed(2)}.`
                : "Every point already coincides with a center.",
            compareStates,
            true,
            { farthest, distance: Math.max(0, farthestDistance) },
        );
        step += 1;

        if (farthest < 0 || farthestDistance <= 0) {
            break;
        }
        centers.push(farthest);
        const addedStates = new Map<number, EntityState>();
        for (const center of centers) {
            addedStates.set(center, "pivot");
        }
        yield frame(4, `Add point ${farthest} as center ${centers.length}.`, addedStates, true, {
            centers: [...centers],
        });
        step += 1;

        yield frame(5, `Have ${centers.length} of ${k} centers; continue the loop.`, addedStates, true, {
            centers: [...centers],
            remaining: k - centers.length,
        });
        step += 1;
    }

    assigned = assign(points, centers);
    const finalStates = new Map<number, EntityState>();
    for (const center of centers) {
        finalStates.set(center, "sorted");
    }
    const radius = radiusOf();
    yield frame(6, `Done: ${centers.length} centers, covering radius ${radius.toFixed(2)}.`, finalStates, true, {
        centers: [...centers],
        radius,
    });
}

/** The greedy k-center module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Spread the centers as far apart as possible. After each choice, the worst-covered point is the one most worth turning into a new center, so the greedy rule adds exactly that point. Despite its simplicity the resulting radius is never more than twice the best possible.",
        invariants: [
            "Every point is assigned to its nearest chosen center.",
            "Each new center is the point with the largest nearest-center distance.",
            "The covered radius is non-increasing as centers are added.",
        ],
        correctness:
            "Let r* be the optimal radius and R the greedy radius. When the greedy rule picks a point at distance R from all earlier centers, those earlier centers and the new point are pairwise more than R apart; otherwise one of them would have been within R of another center. Any solution with radius r* must place a center within r* of each member of that R-separated set, so each center can cover at most one member when R > 2·r*. Hence R ≤ 2·r*, and the greedy radius also cannot be smaller than the optimum.",
        complexityRationale:
            "Each of the k rounds scans all n points to reassign them and find the farthest one, giving O(k·n) distance evaluations. Storing the assignment and the center list takes O(n) space.",
        uses: [
            "Placing a fixed number of sensors or warehouses",
            "Initializing clustering when a worst-case guarantee matters",
            "Compressing a point set into a small set of representatives",
        ],
        references: [
            "Gonzalez, Clustering to Minimize the Maximum Intercluster Distance, Theoretical Computer Science 38 (1985)",
            "Hochbaum and Shmoys, A Best Possible Heuristic for the k-Center Problem, Mathematics of Operations Research 10 (1985)",
        ],
        workedExample:
            "For the points 0, 2, 5 and 9 on a line with k = 2, the first center is 0. The farthest point is 9, so the second center is 9. The radius is 5, because 5 is five units from 0. The optimum would place centers at 2 and 9 for radius 3, and indeed 5 ≤ 2 · 3.",
    },

    id: "k-center-gonzalez",
    name: "Greedy k-Center (Gonzalez)",
    category: "geometry",
    complexity: { time: "O(k·n)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, k: 3 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the points and k",
        "choose the first center",
        "assign every point to its nearest center",
        "find the point farthest from its center",
        "add it as the next center",
        "repeat until k centers are chosen",
        "done: the largest assignment distance is the radius",
    ],
};

export default module;
