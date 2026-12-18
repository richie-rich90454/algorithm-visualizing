/**
 * probabilistic-roadmap.ts – Probabilistic Roadmap (PRM) Planner
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * PRM turns a continuous motion-planning problem into a graph problem in two
 * phases:
 *
 *   1. *Construction*: scatter random collision-free samples in the free
 *      space and connect each one to its k nearest visible neighbors.
 *   2. *Query*: insert the start and goal, connect them the same way, and run
 *      Dijkstra on the roadmap.
 *
 * The roadmap is built once and can answer many queries, which is what makes
 * PRM attractive in static environments. Samples and neighbor order come from
 * a seeded generator, so the whole run is deterministic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N² + E) for construction, O(E log V) per query
 *   Space: O(N + E) for the roadmap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Obstacles are RED cells (error).
 *   - Roadmap vertices are circles; the active one is YELLOW (comparing).
 *   - Settled vertices are GREEN (sorted), the final route CYAN (path).
 *   - Roadmap edges are drawn as undirected segments.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every roadmap edge is collision-free.
 *   - Probabilistically complete as the number of samples grows.
 *   - The query is exact on the roadmap, not in the continuous space.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Rect = [number, number, number, number];

function distance(ax: number, ay: number, bx: number, by: number): number {
    return Math.hypot(ax - bx, ay - by);
}

/**
 * Liang-Barsky segment/rectangle overlap test.
 *
 * @returns true when the closed segment touches the closed rectangle.
 */
function segmentHitsRect(ax: number, ay: number, bx: number, by: number, rect: Rect): boolean {
    const [x, y, w, h] = rect;
    const dx = bx - ax;
    const dy = by - ay;
    let t0 = 0;
    let t1 = 1;
    const clip = (p: number, q: number): boolean => {
        if (p === 0) return q >= 0;
        const r = q / p;
        if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
        } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
        }
        return true;
    };
    return clip(-dx, ax - x) && clip(dx, x + w - ax) && clip(-dy, ay - y) && clip(dy, y + h - ay);
}

/** True when the segment avoids every obstacle. */
export function segmentFree(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    obstacles: Rect[],
): boolean {
    return obstacles.every((rect) => !segmentHitsRect(ax, ay, bx, by, rect));
}

interface Vertex {
    id: string;
    x: number;
    y: number;
}

interface RoadEdge {
    id: string;
    a: string;
    b: string;
    length: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            bounds?: [number, number];
            obstacles?: Rect[];
            samples?: number;
            k?: number;
            seed?: number;
            start?: [number, number];
            goal?: [number, number];
        } | null) ?? {};
    const bounds = task.bounds ?? [100, 100];
    const obstacles: Rect[] = task.obstacles ?? [
        [35, 20, 30, 25],
        [40, 60, 20, 25],
    ];
    const sampleCount = task.samples ?? 24;
    const k = task.k ?? 4;
    let seed = (task.seed ?? 11) >>> 0;
    const random = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const start = task.start ?? [8, 8];
    const goal = task.goal ?? [92, 92];
    const width = Number.isFinite(bounds[0]) ? (bounds[0] as number) : 100;
    const height = Number.isFinite(bounds[1]) ? (bounds[1] as number) : 100;

    const vertices: Vertex[] = [];
    const roadEdges: RoadEdge[] = [];
    const adjacency = new Map<string, Array<{ to: string; edgeId: string; length: number }>>();
    const vertexById = new Map<string, Vertex>();

    const addVertex = (id: string, x: number, y: number): Vertex => {
        const vertex = { id, x, y };
        vertices.push(vertex);
        vertexById.set(id, vertex);
        adjacency.set(id, []);
        return vertex;
    };

    const addEdge = (a: Vertex, b: Vertex): RoadEdge => {
        const edge: RoadEdge = {
            id: `edge-${roadEdges.length}`,
            a: a.id,
            b: b.id,
            length: distance(a.x, a.y, b.x, b.y),
        };
        roadEdges.push(edge);
        adjacency.get(a.id)?.push({ to: b.id, edgeId: edge.id, length: edge.length });
        adjacency.get(b.id)?.push({ to: a.id, edgeId: edge.id, length: edge.length });
        return edge;
    };

    const connect = (vertex: Vertex, limit: number): number => {
        const nearest = vertices
            .filter((other) => other.id !== vertex.id)
            .map((other) => ({ other, d: distance(vertex.x, vertex.y, other.x, other.y) }))
            .sort((p, q) => p.d - q.d || p.other.id.localeCompare(q.other.id))
            .slice(0, limit);
        let added = 0;
        for (const { other } of nearest) {
            if (segmentFree(vertex.x, vertex.y, other.x, other.y, obstacles)) {
                addEdge(vertex, other);
                added += 1;
            }
        }
        return added;
    };

    let step = 0;
    const settled = new Set<string>();
    const pathIds = new Set<string>();

    const snap = (
        description: string,
        line: number,
        current: string | null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = obstacles.map(([x, y, w, h], index) => ({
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
        }));
        for (const vertex of vertices) {
            entities.push({
                id: `node-${vertex.id}`,
                type: "node",
                label: vertex.id,
                value: vertex.id,
                state: pathIds.has(vertex.id)
                    ? "path"
                    : vertex.id === current
                      ? "comparing"
                      : settled.has(vertex.id)
                        ? "sorted"
                        : "unvisited",
                x: vertex.x,
                y: vertex.y,
                width: 0,
                height: 0,
                metadata: { x: Number(vertex.x.toFixed(1)), y: Number(vertex.y.toFixed(1)) },
            });
        }
        const edges: VisualEdge[] = roadEdges.map((edge) => ({
            id: edge.id,
            sourceId: `node-${edge.a}`,
            targetId: `node-${edge.b}`,
            label: edge.length.toFixed(1),
            state: pathIds.has(edge.a) && pathIds.has(edge.b) ? "path" : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                vertices: vertices.length,
                edges: roadEdges.length,
                cost: extra.cost ?? -1,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `PRM in a ${width}×${height} space with ${obstacles.length} obstacle(s), start (${start[0]},${start[1]}) and goal (${goal[0]},${goal[1]}).`,
        0,
        null,
    );

    for (let i = 0; i < sampleCount; i += 1) {
        const x = random() * width;
        const y = random() * height;
        yield snap(`Sample ${i + 1}: (${x.toFixed(1)}, ${y.toFixed(1)}).`, 1, null);

        const clear = !obstacles.some(
            (rect) =>
                x >= rect[0] && x <= rect[0] + rect[2] && y >= rect[1] && y <= rect[1] + rect[3],
        );
        if (!clear) {
            yield snap(`Sample ${i + 1} lies inside an obstacle – discarded.`, 2, null);
            continue;
        }
        const vertex = addVertex(`v${i}`, x, y);
        yield snap(`Sample ${i + 1} is free – added as roadmap vertex v${i}.`, 2, vertex.id);
        const added = connect(vertex, k);
        yield snap(
            `Connected v${i} to ${added} visible neighbor(s) among its ${k} nearest.`,
            3,
            vertex.id,
        );
    }

    const startVertex = addVertex("start", start[0], start[1]);
    yield snap(`Start inserted at (${start[0]},${start[1]}).`, 4, startVertex.id);
    const goalVertex = addVertex("goal", goal[0], goal[1]);
    const startLinks = connect(startVertex, k);
    const goalLinks = connect(goalVertex, k);
    yield snap(
        `Goal inserted at (${goal[0]},${goal[1]}); start has ${startLinks} link(s), goal has ${goalLinks}.`,
        4,
        goalVertex.id,
    );

    // Dijkstra on the roadmap.
    const dist = new Map<string, number>(vertices.map((v) => [v.id, Infinity]));
    const prev = new Map<string, { vertex: string; edge: string }>();
    dist.set("start", 0);
    const done = new Set<string>();
    while (done.size < vertices.length) {
        let u = "";
        let bestDist = Infinity;
        for (const vertex of vertices) {
            if (!done.has(vertex.id) && (dist.get(vertex.id) ?? Infinity) < bestDist) {
                bestDist = dist.get(vertex.id) ?? Infinity;
                u = vertex.id;
            }
        }
        if (u === "") break;
        done.add(u);
        settled.add(u);
        yield snap(
            `Dijkstra settles ${u} at distance ${bestDist === Infinity ? "∞" : bestDist.toFixed(2)}.`,
            5,
            u,
            { settledCount: done.size },
        );
        for (const { to, edgeId, length } of adjacency.get(u) ?? []) {
            const alt = bestDist + length;
            if (alt < (dist.get(to) ?? Infinity)) {
                dist.set(to, alt);
                prev.set(to, { vertex: u, edge: edgeId });
            }
        }
    }

    const cost = dist.get("goal") ?? Infinity;
    if (Number.isFinite(cost)) {
        let cursor = "goal";
        for (let guard = 0; cursor !== "start" && guard <= vertices.length; guard += 1) {
            pathIds.add(cursor);
            cursor = prev.get(cursor)?.vertex ?? "start";
        }
        pathIds.add("start");
        yield snap(`Goal reachable – shortest roadmap path has cost ${cost.toFixed(2)}.`, 6, null, {
            cost,
        });
    } else {
        yield snap(`Goal is not reachable with this roadmap – increase samples or k.`, 6, null);
    }

    yield snap(
        Number.isFinite(cost)
            ? `Done: path ${[...pathIds].reverse().join(" → ")} with cost ${cost.toFixed(2)}.`
            : `Done: no roadmap path found after ${vertices.length} vertices and ${roadEdges.length} edges.`,
        7,
        null,
        {
            cost: Number.isFinite(cost) ? cost : -1,
            path: [...pathIds].reverse().join(">"),
        },
    );
}

const module: AlgorithmModule = {
    id: "probabilistic-roadmap",
    name: "Probabilistic Roadmap",
    category: "shortest-path",
    complexity: { time: "O(N² + E log V)", space: "O(N + E)" },
    defaultInput: {
        bounds: [100, 100],
        obstacles: [
            [35, 20, 30, 25],
            [40, 60, 20, 25],
        ],
        samples: 24,
        k: 4,
        seed: 11,
        start: [8, 8],
        goal: [92, 92],
    },
    visualType: "point",
    run,
    pseudocode: [
        "define the free space, the start and the goal",
        "repeat N times: draw a deterministic pseudorandom sample",
        "if the sample is collision-free, add it to the roadmap",
        "for each of its k nearest neighbors: connect when the segment is free",
        "insert start and goal and connect them the same way",
        "run Dijkstra on the roadmap from start to goal",
        "if the goal is reachable, return the shortest roadmap path",
        "done: report the path cost or that no path was found",
    ],
    education: {
        intuition:
            "Random samples turn a continuous space into a graph. If enough samples land in every corridor, shortest paths in the roadmap approximate shortest paths in the space, and the roadmap can be reused for many queries.",
        invariants: [
            "Every roadmap edge is a collision-free straight segment.",
            "Dijkstra distances are exact shortest-path distances on the roadmap.",
            "The final route alternates roadmap vertices and roadmap edges.",
        ],
        correctness:
            "Roadmap edges are accepted only after the exact segment-rectangle test, so any roadmap path is physically feasible. Dijkstra returns the minimum-length such path. Completeness is probabilistic: as samples grow dense, with probability one every corridor contains samples, so the roadmap path converges to the true optimum.",
        complexityRationale:
            "Connecting N samples to their k nearest neighbors costs O(N²) with a linear scan, and the query runs Dijkstra in O(E log V). Storing vertices, edges, and adjacency lists is O(N+E).",
        uses: [
            "Arm and mobile-robot motion planning in static maps",
            "Multi-query planning where the roadmap is reused",
            "A base for PRM*, which adds asymptotically optimal rewiring",
        ],
        references: [
            "Kavraki, Svestka, Latombe, and Overmars, Probabilistic Roadmaps for Path Planning in High-Dimensional Configuration Spaces, IEEE Trans. Robotics 1996",
            "Karaman and Frazzoli, Sampling-based Algorithms for Optimal Motion Planning, IJRR 2011",
        ],
        workedExample:
            "Two rooms joined by a door. Samples inside each room connect locally, and any sample that lands in the doorway bridges the two clusters, so the roadmap suddenly contains a start-to-goal route.",
    },
};

export default module;
