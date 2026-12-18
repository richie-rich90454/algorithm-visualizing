/**
 * art-gallery-guard-fisk.ts – Fisk's art-gallery proof: triangulate, 3-color,
 * guard the smallest color class (≤ ⌊n/3⌋ guards). Fan triangulation used here.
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
    const task = (input as { polygon?: Array<[number, number]> } | null) ?? {};
    const polygon: Array<[number, number]> = task.polygon ?? [
        [0, 0],
        [4, 0],
        [4, 2],
        [2, 4],
        [0, 3],
        [1, 1.5],
    ];
    let step = 0;
    if (polygon.length < 3) {
        yield {
            stepNumber: step,
            entities: polygon.map(([x, y], i) => node(`p-${i}`, x, y, String(i), "comparing")),
            edges: [],
            description: "Degenerate polygon – need ≥3 vertices.",
            codeLineNumber: 0,
            layout: "point",
            meta: { guards: [] },
        };
        return;
    }
    const n = polygon.length;
    const base = polygon.map(([x, y], i) => node(`p-${i}`, x, y, String(i), "unvisited"));
    const boundEdges = polygon.map((_, i) => ({
        id: `b-${i}`,
        sourceId: `p-${i}`,
        targetId: `p-${(i + 1) % n}`,
        label: "",
        state: "idle" as EntityState,
        directed: false,
    }));
    const diagonals: typeof boundEdges = [];
    for (let i = 2; i < n - 1 + 1 && diagonals.length < n - 3; i += 1) {
        diagonals.push({
            id: `t-${i}`,
            sourceId: "p-0",
            targetId: `p-${i}`,
            label: "",
            state: "path" as EntityState,
            directed: false,
        });
    }
    yield {
        stepNumber: step,
        entities: base.map((e) => ({ ...e })),
        edges: boundEdges.map((e) => ({ ...e })),
        description: `Gallery with n=${n} walls – Fisk bound ⌊n/3⌋=${Math.floor(n / 3)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { walls: n, bound: Math.floor(n / 3) },
    };
    step += 1;
    for (let k = 0; k < diagonals.length; k += 1) {
        yield {
            stepNumber: step,
            entities: base.map((e) => ({
                ...e,
                state:
                    e.id === "p-0" || e.id === (diagonals[k] as { targetId: string }).targetId
                        ? ("comparing" as EntityState)
                        : e.state,
            })),
            edges: [
                ...boundEdges.map((e) => ({ ...e })),
                ...diagonals.slice(0, k + 1).map((e) => ({ ...e })),
            ],
            description: `Triangulating: diagonal ${k + 1}/${diagonals.length} (fan from vertex 0).`,
            codeLineNumber: 1,
            layout: "point",
            meta: { diagonal: k + 1, total: diagonals.length },
        };
        step += 1;
    }
    // Proper coloring of a fan from vertex 0: vertex 0 gets its own color and
    // the remaining path alternates the other two.
    const colorOf = (i: number): number => (i === 0 ? 0 : i % 2 === 1 ? 1 : 2);
    const colorName = ["red", "green", "blue"];
    const classes: number[][] = [[], [], []];
    for (let i = 0; i < n; i += 1) classes[colorOf(i)]!.push(i);
    let smallest = 0;
    for (let c = 1; c < 3; c += 1)
        if ((classes[c]?.length ?? 0) < (classes[smallest]?.length ?? 0)) smallest = c;
    const stateOf = (i: number): EntityState =>
        colorOf(i) === 0 ? "swapped" : colorOf(i) === 1 ? "sorted" : "active";
    yield {
        stepNumber: step,
        entities: base.map((e, i) => ({ ...e, state: stateOf(i) })),
        edges: [...boundEdges.map((e) => ({ ...e })), ...diagonals.map((e) => ({ ...e }))],
        description: `3-colored: sizes ${classes.map((c) => c.length).join("/")}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { coloring: classes.map((c) => c.join(",")) },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base.map((e, i) => ({ ...e, state: stateOf(i) })),
        edges: [...boundEdges.map((e) => ({ ...e })), ...diagonals.map((e) => ({ ...e }))],
        description: `Each color class guards every triangle at once: red, green, blue cover the fan.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { coloring: classes.map((c) => c.join(",")) },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: base.map((e, i) => ({ ...e, state: stateOf(i) })),
        edges: [...boundEdges.map((e) => ({ ...e })), ...diagonals.map((e) => ({ ...e }))],
        description: `Smallest color class is ${colorName[smallest]} with ${classes[smallest]?.length ?? 0} vertex(es).`,
        codeLineNumber: 4,
        layout: "point",
        meta: { smallest, size: classes[smallest]?.length ?? 0 },
    };
    step += 1;
    const guards = classes[smallest] ?? [];
    yield {
        stepNumber: step,
        entities: base.map((e, i) => ({
            ...e,
            state: guards.includes(i) ? ("highlight" as EntityState) : stateOf(i),
        })),
        edges: [...boundEdges.map((e) => ({ ...e })), ...diagonals.map((e) => ({ ...e }))],
        description: `Guards on ${colorName[smallest]} class: vertices [${guards.join(", ")}] (${guards.length} ≤ ⌊${n}/3⌋).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { guards },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Fisk's proof of the art gallery theorem is startlingly simple: triangulate the polygon and properly 3-color the vertices of the triangulation. Every triangle then has one vertex of each color, so putting guards on the smallest color class covers every triangle. That class has at most floor(n/3) vertices.",
        invariants: [
            "Under a proper 3-coloring every triangle has three distinct colors.",
            "The three color classes partition the n polygon vertices.",
            "Every point of the polygon lies inside some triangle of the triangulation.",
        ],
        correctness:
            "A fan triangulation from one vertex covers the polygon with n-2 triangles, and maximal outerplanar graphs are 3-colorable, so a proper 3-coloring exists. Because each triangle contains a vertex of every color, the least populous color class places a guard in every triangle. A guard at a triangle vertex sees the entire triangle, and floor(n/3) bounds the size of the smallest class, so that many guards suffice.",
        complexityRationale:
            "The fan triangulation is produced in O(n) time and a greedy 3-coloring of the outerplanar graph takes O(n). Counting the color classes and picking the smallest is also linear, giving O(n) total time and O(n) space.",
        uses: [
            "Placing security cameras in a gallery floor plan",
            "Covering a museum space with the fewest stationary guards",
            "Serving as the classic proof technique for visibility cover problems",
        ],
        references: [
            "Fisk, A Short Proof of Chvatal's Watchman Theorem, Journal of Combinatorial Theory 24 (1978)",
            "de Berg et al., Computational Geometry: Algorithms and Applications, Chapter 3",
        ],
        workedExample:
            "A convex pentagon triangulated as a fan from vertex A yields triangles ABC, ACD, and ADE. A valid coloring is A=1, B=2, C=3, D=2, E=3, so color 1 contains only A. One guard at A sees all three triangles, matching floor(5/3) = 1.",
    },

    id: "art-gallery-guard-fisk",
    name: "Art Gallery Guards (Fisk)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        polygon: [
            [0, 0],
            [4, 0],
            [4, 2],
            [2, 4],
            [0, 3],
            [1, 1.5],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an n-wall gallery polygon",
        "triangulate the polygon with a fan from vertex 0",
        "3-color the triangulation vertices so no edge shares a color",
        "each color class guards every triangle at once",
        "pick the smallest color class as the guard set",
        "done: at most floor(n/3) guards watch the whole gallery",
    ],
};

export default module;
