/**
 * shortest-path-in-polygon-funnel.ts – Funnel algorithm for start→goal inside
 * a simple polygon. The polygon is ear-clipped into triangles, the dual walk
 * from the start triangle to the goal triangle gives the sleeve, and the
 * funnel is tightened over the sleeve's portals.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

const cross = (o: Point, a: Point, b: Point): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

const inTriangle = (p: Point, a: Point, b: Point, c: Point, eps = 1e-9): boolean => {
    const d1 = cross(a, b, p);
    const d2 = cross(b, c, p);
    const d3 = cross(c, a, p);
    const hasNeg = d1 < -eps || d2 < -eps || d3 < -eps;
    const hasPos = d1 > eps || d2 > eps || d3 > eps;
    return !(hasNeg && hasPos);
};

/** Ear clipping: returns CCW triangles as triples of polygon indices. */
function triangulate(poly: Point[]): number[][] {
    const n = poly.length;
    const order = Array.from({ length: n }, (_, i) => i);
    let signed = 0;
    for (let i = 0; i < n; i += 1) {
        const a = poly[i]!;
        const b = poly[(i + 1) % n]!;
        signed += a[0] * b[1] - b[0] * a[1];
    }
    if (signed < 0) order.reverse();
    const tris: number[][] = [];
    let guard = 0;
    while (order.length > 3 && guard < n * n) {
        guard += 1;
        let clipped = false;
        for (let k = 0; k < order.length; k += 1) {
            const i1 = order[(k - 1 + order.length) % order.length]!;
            const i2 = order[k]!;
            const i3 = order[(k + 1) % order.length]!;
            const a = poly[i1]!;
            const b = poly[i2]!;
            const c = poly[i3]!;
            if (cross(a, b, c) <= 1e-9) continue;
            let ear = true;
            for (const j of order) {
                if (j === i1 || j === i2 || j === i3) continue;
                if (inTriangle(poly[j]!, a, b, c)) {
                    ear = false;
                    break;
                }
            }
            if (!ear) continue;
            tris.push([i1, i2, i3]);
            order.splice(k, 1);
            clipped = true;
            break;
        }
        if (!clipped) break;
    }
    if (order.length === 3) tris.push([...order]);
    return tris;
}

/** The shared edge of two triangles, oriented as it appears in the second. */
function sharedEdge(t1: number[], t2: number[]): [number, number] | null {
    const shared = t1.filter((v) => t2.includes(v));
    if (shared.length !== 2) return null;
    const a = shared[0]!;
    const b = shared[1]!;
    return (t2.indexOf(a) + 1) % 3 === t2.indexOf(b) ? [a, b] : [b, a];
}

/** Triangle sequence from startTri to goalTri in the dual tree. */
function sleeve(tris: number[][], startTri: number, goalTri: number): number[] | null {
    const adj = new Map<number, number[]>();
    for (let i = 0; i < tris.length; i += 1) adj.set(i, []);
    for (let i = 0; i < tris.length; i += 1) {
        for (let j = i + 1; j < tris.length; j += 1) {
            if (tris[i]!.filter((v) => tris[j]!.includes(v)).length === 2) {
                adj.get(i)!.push(j);
                adj.get(j)!.push(i);
            }
        }
    }
    const parent = new Map<number, number>();
    parent.set(startTri, -1);
    const queue = [startTri];
    while (queue.length > 0) {
        const cur = queue.shift()!;
        if (cur === goalTri) break;
        for (const nb of adj.get(cur) ?? []) {
            if (!parent.has(nb)) {
                parent.set(nb, cur);
                queue.push(nb);
            }
        }
    }
    if (!parent.has(goalTri)) return null;
    const seq: number[] = [];
    for (let cur = goalTri; cur !== -1; cur = parent.get(cur) ?? -1) seq.push(cur);
    return seq.reverse();
}

interface FunnelEvent {
    line: number;
    apex: number;
    left: number;
    right: number;
    portal: number;
    pinched?: number;
}

/** Tighten the funnel over portals; points are indices into `pts`. */
function funnel(
    start: number,
    portals: Array<[number, number]>,
    goal: number,
    pts: Point[],
): { path: number[]; events: FunnelEvent[] } {
    const path: number[] = [start];
    const push = (v: number): void => {
        if (path[path.length - 1] !== v) path.push(v);
    };
    const events: FunnelEvent[] = [];
    let apex = start;
    let left = start;
    let right = start;
    let apexIndex = 0;
    let leftIndex = 0;
    let rightIndex = 0;
    // Each restart moves the apex on; the cap only ends a degenerate funnel loop.
    let restarts = portals.length * 2 + 16;
    // Negated cross product: the funnel recurrence tests "b clockwise of c" with it.
    const area2 = (a: number, b: number, c: number): number => -cross(pts[a]!, pts[b]!, pts[c]!);
    for (let i = 0; i < portals.length; i += 1) {
        const [pl, pr] = portals[i]!;
        if (area2(apex, right, pr) <= 0) {
            if (apex === right || area2(apex, left, pr) > 0) {
                right = pr;
                rightIndex = i;
            } else {
                push(left);
                events.push({ line: 5, apex, left, right, portal: i, pinched: left });
                apex = left;
                apexIndex = leftIndex;
                left = apex;
                right = apex;
                leftIndex = rightIndex = apexIndex;
                i = apexIndex;
                if (restarts-- <= 0) break;
                continue;
            }
        }
        if (area2(apex, left, pl) >= 0) {
            if (apex === left || area2(apex, right, pl) < 0) {
                left = pl;
                leftIndex = i;
            } else {
                push(right);
                events.push({ line: 5, apex, left, right, portal: i, pinched: right });
                apex = right;
                apexIndex = rightIndex;
                left = apex;
                right = apex;
                leftIndex = rightIndex = apexIndex;
                i = apexIndex;
                if (restarts-- <= 0) break;
                continue;
            }
        }
        events.push({ line: 4, apex, left, right, portal: i });
    }
    push(goal);
    return { path, events };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            polygon?: Array<[number, number]>;
            start?: [number, number];
            goal?: [number, number];
        } | null) ?? {};
    const polygon: Point[] = task.polygon ?? [
        [0, 0],
        [4, 0],
        [4, 4],
        [2, 4],
        [2, 2],
        [0, 2],
    ];
    const start: Point = task.start ?? [0.5, 0.5];
    const goal: Point = task.goal ?? [2.5, 3.5];
    let step = 0;
    if (polygon.length < 3) {
        yield {
            stepNumber: step,
            entities: [
                {
                    id: "s",
                    type: "node",
                    label: "s",
                    value: start,
                    state: "comparing",
                    x: start[0],
                    y: start[1],
                    width: 0,
                    height: 0,
                    metadata: {},
                },
                {
                    id: "g",
                    type: "node",
                    label: "g",
                    value: goal,
                    state: "comparing",
                    x: goal[0],
                    y: goal[1],
                    width: 0,
                    height: 0,
                    metadata: {},
                },
            ],
            edges: [],
            description: "Degenerate polygon – need at least 3 vertices.",
            codeLineNumber: 0,
            layout: "point",
            meta: { path: [] },
        };
        return;
    }
    const n = polygon.length;
    const pts: Point[] = [...polygon, start, goal];
    const S = n;
    const G = n + 1;
    const ids = [...polygon.map((_, i) => `p-${i}`), "s", "g"];
    const boundary = polygon.map((_, i) => ({
        id: `b-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % n}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));
    const diag: VisualFrame["edges"] = [];
    const diagKeys = new Set<string>();
    const addTriangleEdges = (tri: number[]): void => {
        for (let e = 0; e < 3; e += 1) {
            const u = tri[e]!;
            const v = tri[(e + 1) % 3]!;
            const isBoundary =
                Math.abs(u - v) === 1 || (Math.min(u, v) === 0 && Math.max(u, v) === n - 1);
            if (isBoundary) continue;
            const key = [u, v].sort((a, b) => a - b).join("-");
            if (diagKeys.has(key)) continue;
            diagKeys.add(key);
            diag.push({
                id: `t-${diag.length}`,
                sourceId: `p-${u}`,
                targetId: `p-${v}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    };
    const entities = (states: Map<string, EntityState>): VisualEntity[] =>
        pts.map((p, i) => ({
            id: ids[i]!,
            type: "node" as const,
            label: i < n ? String(i) : (ids[i] as string),
            value: [p[0], p[1]],
            state: states.get(ids[i]!) ?? "unvisited",
            x: p[0],
            y: p[1],
            width: 0,
            height: 0,
            metadata: { index: i },
        }));
    const F = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"],
        extraEdges: VisualFrame["edges"] = [],
    ): VisualFrame => ({
        stepNumber: step,
        entities: entities(states),
        edges: [...boundary, ...diag, ...extraEdges].map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });
    const located = (states: Map<string, EntityState>, tri: number[], state: EntityState) => {
        for (const v of tri) states.set(`p-${v}`, state);
    };

    yield F(
        new Map([
            ["s", "highlight" as EntityState],
            ["g", "highlight" as EntityState],
        ]),
        `Polygon (${n} vertices) with start (${start}) and goal (${goal}) inside.`,
        0,
        { vertices: n, start, goal },
    );
    step += 1;

    const tris = triangulate(polygon);
    const cap = 80;
    for (let t = 0; t < tris.length; t += 1) {
        addTriangleEdges(tris[t]!);
        if (t >= cap) continue;
        const states = new Map<string, EntityState>([
            ["s", "highlight"],
            ["g", "highlight"],
        ]);
        located(states, tris[t]!, "comparing");
        yield F(
            states,
            `Clip ear (${tris[t]!.join(", ")}) – ${t + 1} of ${tris.length} triangles.`,
            1,
            { triangle: t, triangles: tris.length },
        );
        step += 1;
    }
    if (tris.length !== n - 2) {
        yield F(
            new Map([
                ["s", "highlight" as EntityState],
                ["g", "highlight" as EntityState],
            ]),
            "Triangulation could not complete – the polygon must be simple.",
            1,
            { triangles: tris.length },
        );
        return;
    }

    const locate = (p: Point): number => {
        for (let t = 0; t < tris.length; t += 1) {
            const [a, b, c] = tris[t]!;
            if (inTriangle(p, polygon[a]!, polygon[b]!, polygon[c]!, 1e-6)) return t;
        }
        let best = 0;
        let bestD = Infinity;
        for (let t = 0; t < tris.length; t += 1) {
            const [a, b, c] = tris[t]!;
            const cx = (polygon[a]![0] + polygon[b]![0] + polygon[c]![0]) / 3;
            const cy = (polygon[a]![1] + polygon[b]![1] + polygon[c]![1]) / 3;
            const d = Math.hypot(cx - p[0], cy - p[1]);
            if (d < bestD) {
                bestD = d;
                best = t;
            }
        }
        return best;
    };
    const startTri = locate(start);
    const goalTri = locate(goal);
    {
        const states = new Map<string, EntityState>([
            ["s", "highlight"],
            ["g", "highlight"],
        ]);
        located(states, tris[startTri]!, "active");
        located(states, tris[goalTri]!, "comparing");
        yield F(states, `Locate s in triangle ${startTri} and g in triangle ${goalTri}.`, 2, {
            startTriangle: startTri,
            goalTriangle: goalTri,
        });
        step += 1;
    }

    const seq = sleeve(tris, startTri, goalTri);
    if (!seq) {
        yield F(
            new Map([
                ["s", "highlight" as EntityState],
                ["g", "highlight" as EntityState],
            ]),
            "No triangle sleeve connects s and g.",
            3,
            { sleeve: [] },
        );
        return;
    }
    {
        const states = new Map<string, EntityState>([
            ["s", "highlight"],
            ["g", "highlight"],
        ]);
        for (const t of seq) located(states, tris[t]!, "path");
        yield F(states, `Sleeve of ${seq.length} triangle(s) from s to g.`, 3, { sleeve: seq });
        step += 1;
    }

    const portals: Array<[number, number]> = [];
    for (let k = 0; k + 1 < seq.length; k += 1) {
        const edge = sharedEdge(tris[seq[k]!]!, tris[seq[k + 1]!]!);
        if (edge) portals.push(edge);
    }
    // The goal enters the funnel as a degenerate final portal (left = right = g).
    const result = funnel(S, [...portals, [G, G]], G, pts);
    let pinched = false;
    for (const ev of result.events) {
        if (ev.line === 5) pinched = true;
        const states = new Map<string, EntityState>([
            ["s", "highlight"],
            ["g", "highlight"],
        ]);
        states.set(ids[ev.apex]!, "sorted");
        states.set(ids[ev.left]!, "comparing");
        states.set(ids[ev.right]!, "comparing");
        if (ev.pinched !== undefined) states.set(ids[ev.pinched]!, "active");
        yield F(
            states,
            ev.line === 5
                ? `Funnel pinches at ${ids[ev.pinched!]} – advance the apex.`
                : `Portal ${ev.portal}: apex ${ids[ev.apex]}, left ${ids[ev.left]}, right ${ids[ev.right]}.`,
            ev.line,
            { portal: ev.portal, apex: ev.apex, left: ev.left, right: ev.right },
        );
        step += 1;
    }
    if (!pinched) {
        const states = new Map<string, EntityState>([
            ["s", "highlight"],
            ["g", "highlight"],
        ]);
        states.set(ids[result.path[0]!]!, "sorted");
        yield F(states, "The funnel stays open – no pinch, so the apex never advances.", 5, {
            apex: result.path[0],
        });
        step += 1;
    }

    const pathEdges: VisualFrame["edges"] = [];
    let length = 0;
    for (let k = 0; k + 1 < result.path.length; k += 1) {
        const u = result.path[k]!;
        const v = result.path[k + 1]!;
        length += Math.hypot(pts[u]![0] - pts[v]![0], pts[u]![1] - pts[v]![1]);
        pathEdges.push({
            id: `path-${k}`,
            sourceId: ids[u]!,
            targetId: ids[v]!,
            label: "",
            state: "path",
            directed: false,
        });
    }
    const finalStates = new Map<string, EntityState>([
        ["s", "sorted"],
        ["g", "sorted"],
    ]);
    for (const v of result.path) finalStates.set(ids[v]!, "sorted");
    yield F(
        finalStates,
        result.path.length > 2
            ? `Shortest path bends at ${result.path.length - 2} vertex(es), length ${length.toFixed(2)}.`
            : `Shortest path is the direct segment, length ${length.toFixed(2)}.`,
        6,
        { path: result.path.map((v) => `${pts[v]![0]},${pts[v]![1]}`), length },
        pathEdges,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The shortest path between two points inside a simple polygon bends only at reflex vertices. The funnel algorithm maintains a sleeve of triangles between start and goal and a convex funnel whose apex is the start; as it advances, it updates the funnel with tangents to new vertices until the goal is reached.",
        invariants: [
            "The funnel is convex and its apex is the current path start.",
            "All vertices of the sleeve processed so far lie on or above the funnel chain.",
            "The shortest path to any reached vertex follows the lower chain of the funnel.",
        ],
        correctness:
            "Any shortest path in a simple polygon is a sequence of straight segments whose intermediate bend points are reflex vertices, and it lies within the sleeve of triangles between start and goal. The funnel invariant maintains the shortest path to the current front of the sweep, because extending with a tangent either keeps the old chain or replaces its tail with a shorter route around a new vertex. When the goal is added, its lower-chain path is the globally shortest path.",
        complexityRationale:
            "Given a triangulation, the sleeve is found by one dual-tree walk and the funnel processes each triangle once with constant amortized work per popped funnel vertex, so the funnel stage is O(n) time and O(n) space. This demo's ear-clipping triangulation is an O(n²) preprocessing step outside that bound.",
        uses: [
            "Pathfinding for characters in game environments",
            "Robot motion planning inside polygonal rooms",
            "Computing shortest routes in geographic corridors",
        ],
        references: [
            "Lee and Preparata, Euclidean Shortest Paths in the Presence of Rectilinear Barriers, Networks 14 (1984)",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 15",
        ],
        workedExample:
            "Inside the L-shaped polygon (0,0), (4,0), (4,4), (2,4), (2,2), (0,2), the straight segment from (0.5,0.5) to (2.5,3.5) leaves the polygon across the missing upper-left square. Triangulation gives a sleeve through the reflex corner (2,2), the funnel pinches there, and the shortest path is (0.5,0.5) → (2,2) → (2.5,3.5).",
    },

    id: "shortest-path-in-polygon-funnel",
    name: "Shortest Path in Polygon (Funnel)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 4],
            [2, 4],
            [2, 2],
            [0, 2],
        ],
        start: [0.5, 0.5],
        goal: [2.5, 3.5],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a polygon with start s and goal g",
        "triangulate the polygon into triangles",
        "locate the triangles containing s and g",
        "walk the triangle dual from s to g to form the sleeve",
        "run the funnel, tightening left and right chains",
        "advance the apex whenever the funnel pinches",
        "done: the apex chain plus final segment is shortest",
    ],
};

export default module;
