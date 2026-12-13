/**
 * planar-dual-mst.ts - Minimum Spanning Tree via Planar Duality
 *
 * For a connected planar graph G with dual G*, a set of edges T is a spanning
 * tree of G exactly when its complement is a spanning tree of G*. The cycle
 * and cut properties swap under duality, so T is a minimum spanning tree of G
 * exactly when the complement is a maximum spanning tree of G*. This module
 * builds the dual from an explicit face list, runs maximum Kruskal there, and
 * reads the MST off as the complement.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type EdgeSpec = [string, string, number];
interface DualEdge {
    id: string;
    a: number;
    b: number;
    weight: number;
    primal: number;
}

const nodeEntity = (id: string, label: string, state: EntityState): VisualEntity => ({
    id,
    type: "node" as const,
    label,
    value: label,
    state,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    metadata: { label },
});

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: EdgeSpec[];
            faces?: string[][];
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edgeList: EdgeSpec[] = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["C", "D", 3],
        ["D", "A", 4],
        ["A", "C", 5],
    ];
    const faces: string[][] = task.faces ?? [
        ["A", "D", "C", "B"],
        ["A", "B", "C"],
        ["A", "C", "D"],
    ];

    let step = 0;
    const dualEdges: DualEdge[] = [];

    const primalFrame = (
        description: string,
        codeLineNumber: number,
        edgeStates: Map<number, EntityState> = new Map(),
        nodeStates: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = vertices.map((v) =>
            nodeEntity(`node-${v}`, v, nodeStates.get(v) ?? "unvisited"),
        );
        const edges: VisualEdge[] = edgeList.map(([a, b, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: edgeStates.get(index) ?? "idle",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const dualFrame = (
        description: string,
        codeLineNumber: number,
        shown: number,
        edgeStates: Map<number, EntityState> = new Map(),
        faceStates: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = faces.map((_, f) =>
            nodeEntity(`face-${f}`, `F${f}`, faceStates.get(f) ?? "unvisited"),
        );
        const edges: VisualEdge[] = dualEdges.slice(0, shown).map((edge, index) => ({
            id: edge.id,
            sourceId: `face-${edge.a}`,
            targetId: `face-${edge.b}`,
            label: String(edge.weight),
            state: edgeStates.get(index) ?? "idle",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield primalFrame(
        `Planar graph with ${vertices.length} vertices, ${edgeList.length} edges, and ${faces.length} faces.`,
        0,
    );
    step += 1;

    yield dualFrame(
        `Create one dual vertex per face: ${faces.map((_, f) => `F${f}`).join(", ")}.`,
        1,
        0,
    );
    step += 1;

    for (let index = 0; index < edgeList.length; index += 1) {
        const [u, v, weight] = edgeList[index] as EdgeSpec;
        const incident: number[] = [];
        faces.forEach((cycle, f) => {
            for (let i = 0; i < cycle.length; i += 1) {
                const a = cycle[i];
                const b = cycle[(i + 1) % cycle.length];
                if ((a === u && b === v) || (a === v && b === u)) {
                    incident.push(f);
                    break;
                }
            }
        });
        const a = incident[0] ?? 0;
        const b = incident[1] ?? a;
        dualEdges.push({ id: `dual-${index}`, a, b, weight, primal: index });
        yield dualFrame(
            `Primal edge ${u}–${v} (${weight}) separates F${a} and F${b} – add the dual edge.`,
            2,
            dualEdges.length,
            new Map([[dualEdges.length - 1, "active"]]),
            new Map([
                [a, "comparing"],
                [b, "comparing"],
            ]),
        );
        step += 1;
    }

    const order = dualEdges
        .map((_, i) => i)
        .sort((i, j) => (dualEdges[j]?.weight ?? 0) - (dualEdges[i]?.weight ?? 0) || i - j);
    yield dualFrame(
        `Sort dual edges by decreasing weight: ${order.map((i) => dualEdges[i]?.weight).join(", ")}.`,
        3,
        dualEdges.length,
    );
    step += 1;

    const parent = faces.map((_, f) => f);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        return root;
    };
    const dualTree = new Set<number>();
    for (const index of order) {
        const edge = dualEdges[index] as DualEdge;
        const ra = find(edge.a);
        const rb = find(edge.b);
        if (ra === rb) {
            yield dualFrame(
                `Dual edge ${edge.id} (weight ${edge.weight}) closes a cycle in F${ra} – reject it.`,
                4,
                dualEdges.length,
                new Map([[index, "swapped"]]),
                new Map([[ra, "swapped"]]),
            );
            step += 1;
            continue;
        }
        parent[ra] = rb;
        dualTree.add(edge.primal);
        yield dualFrame(
            `Dual edge ${edge.id} (weight ${edge.weight}) joins F${ra} and F${rb} – keep it.`,
            4,
            dualEdges.length,
            new Map([[index, "sorted"]]),
            new Map([
                [ra, "sorted"],
                [rb, "sorted"],
            ]),
        );
        step += 1;
    }

    const complement = edgeList
        .map((_, i) => i)
        .filter((i) => !dualTree.has(i));
    const weight = complement.reduce((sum, i) => sum + (edgeList[i]?.[2] ?? 0), 0);
    yield primalFrame(
        `Complement of the dual tree: ${complement.map((i) => `${edgeList[i]?.[0]}–${edgeList[i]?.[1]}`).join(", ")}.`,
        5,
        new Map(complement.map((i) => [i, "sorted"] as [number, EntityState])),
    );
    step += 1;

    // Verify the complement is connected and acyclic on the primal graph.
    const check = new Map<string, string>(vertices.map((v) => [v, v]));
    const findPrimal = (x: string): string => {
        let root = x;
        while (check.get(root) !== root) root = check.get(root) as string;
        return root;
    };
    let cycles = 0;
    for (const i of complement) {
        const [a, b] = edgeList[i] as EdgeSpec;
        const ra = findPrimal(a);
        const rb = findPrimal(b);
        if (ra === rb) cycles += 1;
        else check.set(ra, rb);
    }
    const roots = new Set(vertices.map((v) => findPrimal(v)));
    yield primalFrame(
        `Verification: ${complement.length} edges, ${cycles} cycle(s), ${roots.size} component(s).`,
        6,
        new Map(complement.map((i) => [i, "sorted"] as [number, EntityState])),
        new Map(vertices.map((v) => [v, "visited"] as [string, EntityState])),
        { weight, components: roots.size },
    );
    step += 1;

    yield primalFrame(
        `Done: the complement is a minimum spanning tree of total weight ${weight}.`,
        7,
        new Map(complement.map((i) => [i, "sorted"] as [number, EntityState])),
        new Map(),
        { weight, mstEdges: complement.join(","), components: roots.size },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Draw a connected planar graph on paper. Its faces become the vertices of a dual graph, and every original edge crosses exactly one dual edge. A spanning tree of the original leaves a spanning tree in the dual, because the edges you did not use connect all faces without loops. Minimizing the original tree's weight is the same as maximizing the leftover dual tree's weight, so run ordinary Kruskal in the dual and take the complement.",
        invariants: [
            "Every primal edge corresponds to exactly one dual edge between the faces on its two sides.",
            "A set of primal edges is a spanning tree exactly when its complement is a spanning tree of the dual.",
            "The dual forest built by maximum Kruskal is a maximum spanning tree when it has F minus 1 edges.",
        ],
        correctness:
            "The cycle-cut duality states that T is a spanning tree of G iff E minus T is a spanning tree of G*. For a tree T, exchanging a tree edge for a non-tree edge trades a cut edge for a cycle edge. By the cut and cycle properties, T is an MST of G iff E minus T is a maximum spanning tree of G*. Maximum Kruskal is correct for the dual by the cut property, so its complement is an MST of the primal.",
        complexityRationale:
            "Building the dual scans every edge against every face, O(E F). Sorting the dual edges costs O(E log E) and Kruskal is near linear with union-find. The verification pass is O(E alpha(V)). Faces and dual edges use O(F + E) space.",
        uses: [
            "Computing cuts and MSTs in planar networks faster by working on the dual",
            "Mesh and terrain processing where the dual has fewer vertices",
            "Teaching the cycle-cut duality behind planar graph algorithms",
        ],
        references: [
            "J. A. Bondy and U. S. R. Murty, Graph Theory, Chapter 10 (planar graphs and duality)",
            "T. H. Cormen, C. E. Leiserson, R. L. Rivest, and C. Stein, Introduction to Algorithms, MST and planar graph sections",
        ],
        workedExample:
            "The square A-B-C-D with diagonal A-C has faces F0 (outer), F1 (A-B-C), and F2 (A-C-D). Weights are AB 1, BC 2, CD 3, DA 4, AC 5. Maximum Kruskal on the dual takes AC 5 then DA 4. The complement is AB, BC, CD with weight 6, which is exactly the primal MST.",
    },
    id: "planar-dual-mst",
    name: "Planar Dual MST",
    category: "mst",
    complexity: { time: "O(E F + E log E)", space: "O(F + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["C", "D", 3],
            ["D", "A", 4],
            ["A", "C", 5],
        ],
        faces: [
            ["A", "D", "C", "B"],
            ["A", "B", "C"],
            ["A", "C", "D"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the planar embedding: vertices, weighted edges, and face cycles",
        "create one dual vertex for each face",
        "for every primal edge, connect the two faces on its sides in the dual",
        "sort the dual edges by decreasing weight",
        "run Kruskal on the dual, keeping the heaviest acyclic edges",
        "the primal edges not in the dual tree form a minimum spanning tree",
        "verify the result is connected and acyclic on the primal graph",
        "done: report the MST edges and total weight",
    ],
};

export default module;
