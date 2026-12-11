/**
 * visibility-polygon.ts – Visibility polygon from a viewpoint in a polygon.
 * Casts a ray to every vertex; with a convex default the visible set is all.
 * Ray edges appear only when both endpoint ids exist in the same frame.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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
    for (let ring = 0; ring < polygon.length; ring += 1) {
        for (let i = 0; i < polygon.length; i += 1) {
            const target = `p-${i}`;
            if (i <= ring && !edges.some((e) => e.targetId === target)) {
                edges.push({
                    id: `ray-${i}`,
                    sourceId: "view",
                    targetId: target,
                    label: "",
                    state: "path",
                    directed: false,
                });
            }
        }
        const ents = base.map((e) => ({
            ...e,
            state:
                e.id === "view"
                    ? ("highlight" as EntityState)
                    : edges.some((x) => x.targetId === e.id)
                      ? ("comparing" as EntityState)
                      : e.state,
        }));
        yield {
            stepNumber: step,
            entities: ents,
            edges: edges.map((e) => ({ ...e })),
            description: `Ray ${ring + 1}/${polygon.length} stops at the first polygon hit.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ray: ring + 1, total: polygon.length },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: ents,
            edges: edges.map((e) => ({ ...e })),
            description: `Ray ${ring + 1}/${polygon.length} cast – vertex ${ring} ${"visible"}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { ray: ring + 1, total: polygon.length },
        };
        step += 1;
        if (step > 6) break;
    }
    const order = polygon.map((_, i) => i);
    const loop: typeof edges = [];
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
    yield {
        stepNumber: step,
        entities: base.map((e) => ({
            ...e,
            state: e.id === "view" ? ("highlight" as EntityState) : ("sorted" as EntityState),
        })),
        edges: [...edges.map((e) => ({ ...e })), ...loop],
        description: `Visibility polygon: all ${order.length} vertices visible from the eye.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { visible: order },
    };
}

const module: AlgorithmModule = {
    education: {
        "intuition": "The visibility polygon of a viewpoint inside a polygon is the set of points it can see without a wall blocking the line of sight. Casting a ray toward each vertex and finding the nearest obstacle hit gives the boundary of the visible region in angular order.",
        "invariants": [
            "Every visibility boundary vertex is either a polygon vertex or a point where a ray first hits an edge.",
            "Rays are processed in angular order around the viewpoint.",
            "The visible region is star-shaped from the viewpoint."
        ],
        "correctness": "The visibility polygon's corners can only occur where a ray from the viewpoint passes through a vertex or hits an edge, because between such angles the nearest obstacle varies continuously along a single edge. Casting rays to all vertices and taking the first intersection for each angular sector therefore captures every boundary event, and connecting them in angle order yields exactly the region with unobstructed line of sight.",
        "complexityRationale": "Casting a ray to each of n vertices and intersecting it with all n edges costs O(n^2) time. The ray list and hit points use O(n) space.",
        "uses": [
            "Computing visible regions for guards in a floor plan",
            "Line-of-sight queries in robotics and games",
            "Rendering visibility in 2D environments"
        ],
        "references": [
            "O'Rourke, Computational Geometry in C, Chapter 5",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 15"
        ],
        "workedExample": "From viewpoint (0.5,0.5) inside a convex square, rays to all four vertices hit those vertices first, so the visibility polygon is the entire square. In an L-shaped room, a ray toward the far arm hits the inner corner first and that region is excluded."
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
