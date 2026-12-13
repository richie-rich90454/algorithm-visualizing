/**
 * multiobjective-spanning-tree.ts – Pareto-optimal spanning trees
 *
 * Enumerates every spanning tree of a small graph and keeps the ones that are
 * not dominated on two objectives at once: total weight and bottleneck (the
 * heaviest edge). A tree is discarded only when another tree is at least as
 * good on both objectives and strictly better on one.
 *
 * Time:  O(2^E · (V + E)) for E edges
 * Space: O(V + E + |front|)
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface Edge {
    u: number;
    v: number;
    w: number;
}

interface Pair {
    weight: number;
    bottleneck: number;
    mask: number;
}

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

function unionFind(size: number): {
    find: (x: number) => number;
    union: (a: number, b: number) => boolean;
} {
    const parent = Array.from({ length: size }, (_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) root = parent[root] as number;
        while (parent[x] !== root) {
            const next = parent[x] as number;
            parent[x] = root;
            x = next;
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent[ra] = rb;
        return true;
    };
    return { find, union };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices && task.vertices.length > 0 ? task.vertices : ["A", "B", "C", "D", "E"];
    const edgeSpec: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["A", "C", 4],
        ["C", "D", 1],
        ["D", "E", 3],
        ["B", "D", 5],
        ["A", "E", 6],
        ["C", "E", 2],
    ];
    const indexOf = new Map(vertices.map((label, index) => [label, index]));
    const edges: Edge[] = edgeSpec.map(([u, v, w]) => ({
        u: indexOf.get(u) ?? 0,
        v: indexOf.get(v) ?? 0,
        w,
    }));
    const n = vertices.length;
    const m = edges.length;

    const nodes = (): VisualEntity[] =>
        vertices.map((label, index) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const edgeList = (active: Set<number>, state: "active" | "highlight"): VisualEdge[] =>
        edges.map((edge, index) => ({
            id: `edge-${index}`,
            sourceId: `node-${vertices[edge.u]}`,
            targetId: `node-${vertices[edge.v]}`,
            label: String(edge.w),
            state: active.has(index) ? state : "idle",
            directed: false,
        }));

    const front: Pair[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        active: Set<number>,
        extra: Record<string, MetaValue> = {},
        state: "active" | "highlight" = "active",
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes(),
            edges: edgeList(active, state),
            description,
            codeLineNumber: line,
            layout: "graph" as const,
            meta: {
                candidates: 0,
                weight: -1,
                bottleneck: -1,
                frontSize: front.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Enumerate every subset of ${n - 1} edges out of ${m} and keep the nondominated (weight, bottleneck) spanning trees.`,
        0,
        new Set(),
    );

    let candidates = 0;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let rest = mask; rest > 0; rest >>= 1) bits += rest & 1;
        if (bits !== n - 1) continue;
        candidates += 1;

        const active = new Set<number>();
        for (let e = 0; e < m; e += 1) if ((mask & (1 << e)) !== 0) active.add(e);

        yield snap(`Candidate ${candidates}: edges {${[...active].join(", ")}}.`, 1, active, {
            candidates,
        });

        const dsu = unionFind(n);
        let weight = 0;
        let bottleneck = 0;
        let acyclic = true;
        for (const e of active) {
            const edge = edges[e] as Edge;
            weight += edge.w;
            bottleneck = Math.max(bottleneck, edge.w);
            if (!dsu.union(edge.u, edge.v)) {
                acyclic = false;
                break;
            }
        }

        if (!acyclic) {
            yield snap(
                `Subset {${[...active].join(", ")}} closes a cycle, so it is not a tree.`,
                2,
                active,
                { candidates, weight, bottleneck },
                "highlight",
            );
            continue;
        }

        yield snap(
            `Subset {${[...active].join(", ")}} spans all ${n} vertices: weight ${weight}, bottleneck ${bottleneck}.`,
            2,
            active,
            { candidates, weight, bottleneck },
        );
        yield snap(
            `Objectives of this tree: total weight ${weight}, heaviest edge ${bottleneck}.`,
            3,
            active,
            { candidates, weight, bottleneck },
        );

        const dominated = front.some(
            (pair) =>
                pair.weight <= weight &&
                pair.bottleneck <= bottleneck &&
                (pair.weight < weight || pair.bottleneck < bottleneck),
        );
        if (dominated) {
            yield snap(
                `Tree {${[...active].join(", ")}} is dominated by an existing front entry, so it is discarded.`,
                4,
                active,
                { candidates, weight, bottleneck },
                "highlight",
            );
            continue;
        }

        for (let i = front.length - 1; i >= 0; i -= 1) {
            const pair = front[i] as Pair;
            if (weight <= pair.weight && bottleneck <= pair.bottleneck) front.splice(i, 1);
        }
        front.push({ weight, bottleneck, mask });
        yield snap(
            `Tree {${[...active].join(", ")}} is nondominated and joins the Pareto front (size ${front.length}).`,
            5,
            active,
            { candidates, weight, bottleneck },
        );
    }

    front.sort((a, b) => a.weight - b.weight || a.bottleneck - b.bottleneck);
    const bestMask = front[0]?.mask ?? 0;
    const bestEdges = new Set<number>();
    for (let e = 0; e < m; e += 1) if ((bestMask & (1 << e)) !== 0) bestEdges.add(e);
    yield snap(
        `Done: the Pareto front has ${front.length} trade-off(s): ${front.map((pair) => `(${pair.weight}, ${pair.bottleneck})`).join(", ")}.`,
        6,
        bestEdges,
        {
            candidates,
            front: front.map((pair) => [pair.weight, pair.bottleneck]),
        },
    );
}

const module: AlgorithmModule = {
    id: "multiobjective-spanning-tree",
    name: "Multiobjective Spanning Tree (Pareto Front)",
    category: "mst",
    complexity: { time: "O(2^E · (V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["A", "C", 4],
            ["C", "D", 1],
            ["D", "E", 3],
            ["B", "D", 5],
            ["A", "E", 6],
            ["C", "E", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize: list the edges and the two objectives",
        "enumerate each subset of n-1 edges",
        "test the subset with union-find: keep it only if it spans all vertices",
        "compute the total weight and the maximum edge weight",
        "discard the tree if another tree dominates both objectives",
        "add the tree to the Pareto front otherwise",
        "done: the front holds every nondominated trade-off",
    ],
    education: {
        intuition:
            "Many real networks are judged on more than total cost. A tree can be cheap but contain one very expensive edge, or have a small bottleneck but a large total. Multiobjective optimization keeps every tree for which improving one objective forces the other to get worse. For tiny graphs the honest exact method is to enumerate spanning trees and filter out the dominated ones.",
        invariants: [
            "Every entry in the front is the objective pair of an actual spanning tree.",
            "No entry of the front dominates another entry.",
            "Any discarded tree is dominated by an entry that was in the front at discard time.",
        ],
        correctness:
            "The enumeration visits every subset of exactly n-1 edges. Union-find accepts a subset exactly when it is acyclic, and an acyclic graph with n vertices and n-1 edges is a spanning tree, so the accepted subsets are exactly all spanning trees. A tree is discarded only when the front already holds a tree with both objectives no larger and one strictly smaller; that dominating tree remains in the front because the front only ever removes dominated entries. Hence every nondominated tree is kept and only dominated ones are dropped.",
        complexityRationale:
            "There are 2^E subsets; a popcount plus a union-find pass over at most E edges costs O(V + E) each, giving O(2^E (V + E)) time. Storage is the edge list, the node entities, and the front, which holds at most one entry per distinct objective pair, so O(V + E + |front|). This is exponential on purpose: exact multiobjective spanning tree is hard in general and the demo is small.",
        uses: [
            "Network design trading total cable cost against the worst link",
            "Teaching the idea of Pareto dominance",
            "Small planning instances where every trade-off matters",
        ],
        references: [
            "Ehrgott, Multicriteria Optimization, Springer (2005)",
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS (1956)",
            "Marler and Arora, Survey of Multi-Objective Optimization Methods for Engineering, Structural and Multidisciplinary Optimization (2004)",
        ],
        workedExample:
            "On the default five-vertex graph, the single-objective minimum spanning tree uses A-B (1), C-D (1), B-C (2), C-E (2) for weight 6 and bottleneck 2. A star centered at C can have weight 10 but bottleneck 6, so it is dominated. The front keeps the weight-6 tree and any tree that trades a little weight for a smaller bottleneck, but no tree that is worse on both.",
    },
};

export default module;
