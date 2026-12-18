/**
 * visibility-polygon.ts – Visibility polygon from a viewpoint in a polygon.
 * Casts a ray to every vertex; with a convex default the visible set is all.
 * Ray edges appear only when both endpoint ids exist in the same frame.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const samePoint = (a: Pt, b: Pt): boolean => a[0] === b[0] && a[1] === b[1];

function cross(o: Pt, a: Pt, b: Pt): number {
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** True when segments ab and cd cross at interior points of both. */
function properIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
    const c1 = cross(a, b, c);
    const c2 = cross(a, b, d);
    const c3 = cross(c, d, a);
    const c4 = cross(c, d, b);
    return ((c1 > 0 && c2 < 0) || (c1 < 0 && c2 > 0)) && ((c3 > 0 && c4 < 0) || (c3 < 0 && c4 > 0));
}

const angleAround = (origin: Pt, p: Pt): number => Math.atan2(p[1] - origin[1], p[0] - origin[0]);

function node(id: string, x: number, y: number, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { polygon?: Array<[number, number]>; viewpoint?: [number, number] } | null) ?? {};
    const polygon: Array<[number, number]> = task.polygon ?? [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
    ];
    const viewpoint: [number, number] = task.viewpoint ?? [2, 2];
    let step = 0;
    if (polygon.length < 3) {
        const ents = [node("view", viewpoint[0], viewpoint[1], "eye", "comparing")];
        yield {
            stepNumber: step,
            entities: ents,
            edges: [],
            description: "Degenerate polygon – need ≥3 vertices for visibility.",
            codeLineNumber: 0,
            layout: "point",
            meta: { visible: [] },
        };
        return;
    }
    const base: VisualEntity[] = [
        ...polygon.map(([x, y], i) => node(`p-${i}`, x, y, String(i), "unvisited")),
        node("view", viewpoint[0], viewpoint[1], "eye", "highlight"),
    ];
    yield {
        stepNumber: step,
        entities: base.map((e) => ({ ...e })),
        edges: [],
        description: `Start from the polygon plus viewpoint eye.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { vertices: polygon.length, eye: viewpoint },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base.map((e) => ({ ...e })),
        edges: [],
        description: `Eye (${viewpoint}) sees a ${polygon.length}-gon – casting one ray per vertex.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { vertices: polygon.length, eye: viewpoint },
    };
    step += 1;
    const edges: {
        id: string;
        sourceId: string;
        targetId: string;
        label: string;
        state: EntityState;
        directed: boolean;
    }[] = [];
    const visible: number[] = [];
    for (let i = 0; i < polygon.length; i += 1) {
        const target = polygon[i] as Pt;
        const blocked = polygon.some((p, j) => {
            const q = polygon[(j + 1) % polygon.length] as Pt;
            if (
                samePoint(target, p) ||
                samePoint(target, q) ||
                samePoint(viewpoint, p) ||
                samePoint(viewpoint, q)
            ) {
                return false;
            }
            return properIntersect(viewpoint, target, p, q);
        });
        if (!blocked) visible.push(i);
        edges.push({
            id: `ray-${i}`,
            sourceId: "view",
            targetId: `p-${i}`,
            label: "",
            state: blocked ? "idle" : "path",
            directed: false,
        });
        const ents = base.map((e) => ({
            ...e,
            state:
                e.id === "view"
                    ? ("highlight" as EntityState)
                    : e.id === `p-${i}`
                      ? blocked
                          ? ("error" as EntityState)
                          : ("comparing" as EntityState)
                      : edges.some((x) => x.targetId === e.id)
                        ? ("comparing" as EntityState)
                        : e.state,
        }));
        yield {
            stepNumber: step,
            entities: ents,
            edges: edges.map((e) => ({ ...e })),
            description: `Ray ${i + 1}/${polygon.length} from the eye toward vertex ${i}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ray: i + 1, total: polygon.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: ents,
            edges: edges.map((e) => ({ ...e })),
            description: `Ray ${i + 1}/${polygon.length} cast – vertex ${i} ${blocked ? "is blocked by an edge" : "is visible"}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ray: i + 1, total: polygon.length, visible: !blocked },
        };
        step += 1;
    }
    const order = [...visible].sort(
        (i, j) =>
            angleAround(viewpoint, polygon[i] as Pt) - angleAround(viewpoint, polygon[j] as Pt),
    );
    const loop: typeof edges = [];
    if (order.length >= 2) {
        for (let i = 0; i < order.length; i += 1) {
            loop.push({
                id: `vis-${i}`,
                sourceId: `p-${order[i]}`,
                targetId: `p-${order[(i + 1) % order.length]}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
    }
    const visibleSet = new Set(order);
    yield {
        stepNumber: step,
        entities: base.map((e) => ({
            ...e,
            state:
                e.id === "view"
                    ? ("highlight" as EntityState)
                    : visibleSet.has(Number(e.id.slice(2)))
                      ? ("sorted" as EntityState)
                      : ("unvisited" as EntityState),
        })),
        edges: [...edges.map((e) => ({ ...e })), ...loop],
        description: `Visibility polygon: ${order.length} of ${polygon.length} vertices visible from the eye.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { visible: order },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The visibility polygon of a viewpoint inside a polygon is the set of points it can see without a wall blocking the line of sight. Casting a ray toward each vertex and finding the nearest obstacle hit gives the boundary of the visible region in angular order.",
        invariants: [
            "Every visibility boundary vertex is either a polygon vertex or a point where a ray first hits an edge.",
            "Visible vertices are linked in angular order around the viewpoint.",
            "The visible region is star-shaped from the viewpoint.",
        ],
        correctness:
            "The visibility polygon's corners can only occur where a ray from the viewpoint passes through a vertex or hits an edge, because between such angles the nearest obstacle varies continuously along a single edge. Casting rays to all vertices and taking the first intersection for each angular sector therefore captures every boundary event, and connecting them in angle order yields exactly the region with unobstructed line of sight.",
        complexityRationale:
            "Casting a ray to each of n vertices and intersecting it with all n edges costs O(n^2) time. The ray list and hit points use O(n) space.",
        uses: [
            "Computing visible regions for guards in a floor plan",
            "Line-of-sight queries in robotics and games",
            "Rendering visibility in 2D environments",
        ],
        references: [
            "O'Rourke, Computational Geometry in C, Chapter 5",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 15",
        ],
        workedExample:
            "From viewpoint (0.5,0.5) inside a convex square, rays to all four vertices hit those vertices first, so the visibility polygon is the entire square. In an L-shaped room, a ray toward the far arm hits the inner corner first and that region is excluded.",
    },

    id: "visibility-polygon",
    name: "Visibility Polygon",
    category: "geometry",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
        ],
        viewpoint: [2, 2],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the polygon plus viewpoint eye",
        "cast one ray from the eye to each vertex",
        "stop each ray at its first polygon hit",
        "link hit points in angular order",
        "done: linked hits outline the visible region",
    ],
};

export default module;
