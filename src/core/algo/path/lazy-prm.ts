/**
 * lazy-prm.ts - Lazy Probabilistic Roadmap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A classic PRM tests every candidate edge for collisions while it builds the
 * roadmap, which is wasteful because most edges are never used. Lazy PRM
 * builds the roadmap first, ignoring obstacles, then repeats a cheap loop:
 * find the shortest start-goal path, check only the edges on that path, and
 * delete the ones that collide. Each round either certifies the path or
 * removes at least one edge, so the loop terminates with a collision-free
 * shortest path in the surviving roadmap, or reports that none exists.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * (V^2 + E + P)) with array-based Dijkstra
 *   Space: O(V + E) for the roadmap and the path
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles are red CELL rectangles.
 *   - Roadmap vertices are POINT nodes and edges are thin connections.
 *   - The candidate shortest path is CYAN (path).
 *   - A colliding edge on it turns RED (error) and is removed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic sampling from a seeded generator.
 *   - Every edge of the returned path has been collision checked.
 *   - The returned path is shortest among the edges that survived.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Rect = [number, number, number, number];

interface RoadNode {
    id: number;
    x: number;
    y: number;
}

interface RoadEdge {
    id: number;
    a: number;
    b: number;
    length: number;
    removed: boolean;
}

const DEFAULT_OBSTACLES: Rect[] = [
    [30, 0, 12, 42],
    [30, 58, 12, 42],
    [62, 34, 10, 32],
];

function segmentHitsRect(ax: number, ay: number, bx: number, by: number, rect: Rect): boolean {
    const [x, y, w, h] = rect;
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [ax - x, x + w - ax, ay - y, y + h - ay];
    for (let i = 0; i < 4; i += 1) {
        const pi = p[i] as number;
        const qi = q[i] as number;
        if (Math.abs(pi) < 1e-12) {
            if (qi < 0) return false;
        } else {
            const r = qi / pi;
            if (pi < 0) {
                if (r > t1) return false;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return false;
                if (r < t1) t1 = r;
            }
        }
    }
    return true;
}

function collides(ax: number, ay: number, bx: number, by: number, obstacles: Rect[]): boolean {
    return obstacles.some((rect) => segmentHitsRect(ax, ay, bx, by, rect));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bounds?: [number, number];
            start?: [number, number];
            goal?: [number, number];
            obstacles?: Rect[];
            samples?: number;
            k?: number;
            seed?: number;
            maxRounds?: number;
        } | null) ?? {};
    const bounds = task.bounds ?? [100, 100];
    const width = Number.isFinite(bounds[0]) ? (bounds[0] as number) : 100;
    const height = Number.isFinite(bounds[1]) ? (bounds[1] as number) : 100;
    const start = task.start ?? [5, 5];
    const goal = task.goal ?? [95, 95];
    const obstacles = task.obstacles ?? DEFAULT_OBSTACLES;
    const sampleCount = Math.max(2, Math.min(80, task.samples ?? 32));
    const k = Math.max(1, Math.min(8, task.k ?? 4));
    let seed = (task.seed ?? 11) >>> 0;
    const random = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const maxRounds = Math.max(1, Math.min(200, task.maxRounds ?? 40));

    const nodes: RoadNode[] = [
        { id: 0, x: start[0], y: start[1] },
        { id: 1, x: goal[0], y: goal[1] },
    ];
    for (let i = 0; i < sampleCount; i += 1) {
        nodes.push({ id: nodes.length, x: random() * width, y: random() * height });
    }

    const edges: RoadEdge[] = [];
    const edgeKeys = new Set<string>();
    for (const node of nodes) {
        const nearest = nodes
            .filter((other) => other.id !== node.id)
            .map((other) => ({ other, d: Math.hypot(node.x - other.x, node.y - other.y) }))
            .sort((a, b) => a.d - b.d || a.other.id - b.other.id)
            .slice(0, k);
        for (const { other, d } of nearest) {
            const key = node.id < other.id ? `${node.id}|${other.id}` : `${other.id}|${node.id}`;
            if (edgeKeys.has(key)) continue;
            edgeKeys.add(key);
            edges.push({ id: edges.length, a: node.id, b: other.id, length: d, removed: false });
        }
    }

    const adjacency = (): Map<number, number[]> => {
        const map = new Map<number, number[]>(nodes.map((n) => [n.id, []]));
        for (const edge of edges) {
            if (edge.removed) continue;
            map.get(edge.a)?.push(edge.id);
            map.get(edge.b)?.push(edge.id);
        }
        return map;
    };

    const dijkstra = (): { dist: number[]; prevEdge: number[]; prevNode: number[] } => {
        const adj = adjacency();
        const dist = nodes.map(() => Infinity);
        const prevEdge = nodes.map(() => -1);
        const prevNode = nodes.map(() => -1);
        const done = nodes.map(() => false);
        dist[0] = 0;
        for (let round = 0; round < nodes.length; round += 1) {
            let u = -1;
            for (let i = 0; i < nodes.length; i += 1) {
                if (!done[i] && (u === -1 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
            }
            if (u === -1 || (dist[u] ?? Infinity) === Infinity) break;
            done[u] = true;
            for (const edgeId of adj.get(u) ?? []) {
                const edge = edges[edgeId];
                if (!edge) continue;
                const v = edge.a === u ? edge.b : edge.a;
                const candidate = (dist[u] ?? 0) + edge.length;
                if (candidate < (dist[v] ?? Infinity) - 1e-12) {
                    dist[v] = candidate;
                    prevEdge[v] = edgeId;
                    prevNode[v] = u;
                }
            }
        }
        return { dist, prevEdge, prevNode };
    };

    let step = 0;
    let round = 0;
    let removedTotal = 0;
    let success = false;
    let finalPath: number[] = [];
    let finalCost = -1;

    const snap = (
        description: string,
        line: number,
        pathNodes: number[],
        pathEdges: number[],
        invalid: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const pathSet = new Set(pathEdges);
        const invalidSet = new Set(invalid);
        const entities: VisualEntity[] = [];
        obstacles.forEach(([x, y, w, h], index) => {
            entities.push({
                id: `obstacle-${index}`,
                type: "cell",
                label: "",
                value: "obstacle",
                state: "error",
                x,
                y,
                width: w,
                height: h,
                metadata: { obstacle: true },
            });
        });
        const pathSetNodes = new Set(pathNodes);
        for (const node of nodes) {
            const isStart = node.id === 0;
            const isGoal = node.id === 1;
            entities.push({
                id: `node-${node.id}`,
                type: "node",
                label: isStart ? "S" : isGoal ? "G" : "",
                value: node.id,
                state:
                    isStart || isGoal
                        ? "highlight"
                        : pathSetNodes.has(node.id)
                          ? "path"
                          : "visited",
                x: node.x,
                y: node.y,
                width: 0,
                height: 0,
                metadata: { node: node.id },
            });
        }
        const visualEdges: VisualEdge[] = edges.map((edge) => ({
            id: `edge-${edge.id}`,
            sourceId: `node-${edge.a}`,
            targetId: `node-${edge.b}`,
            label: "",
            state: edge.removed
                ? "idle"
                : invalidSet.has(edge.id)
                  ? "error"
                  : pathSet.has(edge.id)
                    ? "path"
                    : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                round,
                roadmapEdges: edges.filter((edge) => !edge.removed).length,
                removed: removedTotal,
                cost: finalCost,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Sampled ${sampleCount} points plus start and goal; connected each to ${k} nearest neighbors without collision checks.`,
        0,
        [],
        [],
        [],
    );

    while (round < maxRounds) {
        round += 1;
        const { dist, prevEdge, prevNode } = dijkstra();
        if ((dist[1] ?? Infinity) === Infinity) {
            yield snap("No start-goal path in the surviving roadmap.", 1, [], [], []);
            break;
        }
        const pathEdges: number[] = [];
        const pathNodes: number[] = [];
        let cursor = 1;
        for (let guard = 0; cursor !== -1 && guard <= nodes.length; guard += 1) {
            pathNodes.push(cursor);
            const edgeId = prevEdge[cursor] ?? -1;
            if (edgeId < 0) break;
            pathEdges.push(edgeId);
            cursor = prevNode[cursor] ?? -1;
        }
        pathNodes.reverse();
        pathEdges.reverse();
        yield snap(
            `Round ${round}: the shortest candidate path costs ${(dist[1] ?? 0).toFixed(2)} over ${pathEdges.length} edge(s).`,
            1,
            pathNodes,
            pathEdges,
            [],
        );

        const invalid: number[] = [];
        for (const edgeId of pathEdges) {
            const edge = edges[edgeId];
            if (!edge) continue;
            const a = nodes[edge.a]!;
            const b = nodes[edge.b]!;
            const hit = collides(a.x, a.y, b.x, b.y, obstacles);
            if (hit) invalid.push(edgeId);
            yield snap(
                hit
                    ? `Edge ${edge.a}-${edge.b} crosses an obstacle.`
                    : `Edge ${edge.a}-${edge.b} is collision free.`,
                2,
                pathNodes,
                pathEdges,
                hit ? [...invalid] : [...invalid],
            );
        }

        if (invalid.length === 0) {
            success = true;
            finalPath = pathNodes;
            finalCost = Number((dist[1] ?? 0).toFixed(3));
            break;
        }

        for (const edgeId of invalid) {
            const edge = edges[edgeId];
            if (edge) edge.removed = true;
        }
        removedTotal += invalid.length;
        yield snap(
            `Removed ${invalid.length} colliding edge(s); ${edges.filter((edge) => !edge.removed).length} remain.`,
            3,
            pathNodes,
            pathEdges,
            invalid,
        );
        yield snap(`Round ${round} finished; repeat the lazy loop.`, 4, pathNodes, pathEdges, []);
    }

    yield snap(
        success
            ? `Done: collision-free path ${finalPath.join(" -> ")} costs ${finalCost}.`
            : "Done: no collision-free path was found in the roadmap.",
        5,
        finalPath,
        [],
        [],
        {
            success,
            path: finalPath,
            pathCost: finalCost,
            roadmap: edges.filter((edge) => !edge.removed).map((edge) => `${edge.a}-${edge.b}`),
            coordinates: nodes.map((node) => `${node.id}:${node.x}:${node.y}`),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Checking collisions is the expensive part of a roadmap planner, and most roadmap edges are never used. Lazy PRM defers the checks: it builds the roadmap as if space were empty, finds the shortest path, and only then tests the edges on that path. Colliding edges are deleted and the process repeats, so effort is spent exactly on the edges that matter.",
        invariants: [
            "Every edge ever removed is known to collide with an obstacle.",
            "The candidate path is a shortest path in the current roadmap.",
            "The number of surviving edges strictly decreases whenever a round is not successful.",
        ],
        correctness:
            "If a round returns a path whose edges are all collision free, that path is valid and, being shortest in the roadmap, is the best the roadmap offers. If some edge collides, no valid path can use it, so deleting it cannot remove any valid solution. The roadmap shrinks each round, so the loop terminates either with a certified path or with no path at all. This is the standard lazy-evaluation argument: postponed checks do not change which edges are valid, only when we learn it.",
        complexityRationale:
            "Each round runs an O(V^2) array-based Dijkstra plus O(E) bookkeeping and collision checks on at most V path edges, giving O(rounds * (V^2 + E + P)) time with P the cost of one collision test. The roadmap stores V nodes and E edges, so space is O(V + E).",
        uses: [
            "Motion planning in high-dimensional configuration spaces where collision tests dominate",
            "Robot arm and vehicle routing when edge validity is expensive to evaluate",
            "Teaching lazy evaluation of expensive predicates",
        ],
        references: [
            "Bohlin and Kavraki, Path Planning Using Lazy PRM, IEEE ICRA (2000)",
            "Kavraki, Svestka, Latombe, and Overmars, Probabilistic Roadmaps for Path Planning in High-Dimensional Configuration Spaces, IEEE Transactions on Robotics and Automation (1996)",
            "LaValle, Planning Algorithms (2006)",
        ],
        workedExample:
            "With 32 samples, k = 4, and three rectangular obstacles, the first roadmap shortest path usually cuts through an obstacle. Each colliding edge is deleted, and within a few rounds the shortest surviving path threads the gaps. The final cost is a Euclidean path length that is never below the true continuous shortest path, because the roadmap only contains straight segments.",
    },
    id: "lazy-prm",
    name: "Lazy Probabilistic Roadmap",
    category: "shortest-path",
    complexity: { time: "O(rounds * (V^2 + E))", space: "O(V + E)" },
    defaultInput: {
        bounds: [100, 100],
        start: [5, 5],
        goal: [95, 95],
        obstacles: DEFAULT_OBSTACLES,
        samples: 80,
        k: 7,
        seed: 11,
        maxRounds: 40,
    },
    visualType: "point",
    run,
    pseudocode: [
        "sample points and connect each to its k nearest neighbors without checking collisions",
        "compute the shortest start-goal path in the roadmap",
        "check every edge on that path for collisions",
        "delete the colliding edges and keep the rest",
        "repeat until the path is collision free or no path remains",
        "done: return the collision-free path",
    ],
};

export default module;
