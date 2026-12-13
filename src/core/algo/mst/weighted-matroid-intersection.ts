/**
 * weighted-matroid-intersection.ts – Minimum-Weight Rainbow Forest
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Weighted matroid intersection finds a minimum-weight set that is independent
 * in two matroids at once. This module uses a graphic matroid (the edges form
 * a forest) and a partition matroid (at most one edge of each color), so the
 * answer is a minimum-weight rainbow forest of maximum size.
 *
 * The algorithm grows a common independent set I one element at a time. For
 * each size it keeps I minimum-weight among all common independent sets of
 * that size. The exchange graph has an arc x → y when swapping x out and y in
 * preserves the first matroid, and y → x when the swap preserves the second.
 * A shortest path from an addable element to another addable element is the
 * cheapest augmentation, and flipping its elements preserves optimality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r · E² · (V + E)) with Bellman-Ford on the exchange graph
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges in I are GREEN (sorted); edges on the augmenting path are CYAN.
 *   - The two endpoints of a shown exchange arc are YELLOW and PURPLE.
 *   - Edge labels read "color weight".
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - I stays independent in both matroids after every flip.
 *   - I is minimum-weight for its cardinality.
 *   - At termination I is maximum-cardinality and minimum-weight among those.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

type MatroidEdge = [string, string, string, number];

interface MatroidInput {
    vertices?: string[];
    edges?: MatroidEdge[];
}

const DEFAULT_EDGES: MatroidEdge[] = [
    ["A", "B", "red", 1],
    ["B", "C", "blue", 2],
    ["C", "D", "green", 3],
    ["A", "C", "red", 4],
    ["B", "D", "blue", 1],
    ["A", "D", "green", 5],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MatroidInput | null) ?? {};
    const edgeList = task.edges ?? DEFAULT_EDGES;
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of edgeList) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet];
    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, color, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `${color} ${weight}`,
        state: "idle",
        directed: false,
    }));

    const isForest = (selection: number[]): boolean => {
        const parent = vertices.map((_, index) => index);
        const find = (value: number): number => {
            let root = value;
            while (parent[root] !== root) root = parent[root] as number;
            while (parent[value] !== root) {
                const next = parent[value] as number;
                parent[value] = root;
                value = next;
            }
            return root;
        };
        for (const index of selection) {
            const edge = edgeList[index];
            if (!edge) continue;
            const a = vertices.indexOf(edge[0]);
            const b = vertices.indexOf(edge[1]);
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) return false;
            parent[ra] = rb;
        }
        return true;
    };

    const colorsOf = (selection: number[]): string[] =>
        selection.map((index) => edgeList[index]?.[2] ?? "");

    const distinctColors = (selection: number[]): boolean => {
        const colors = colorsOf(selection);
        return new Set(colors).size === colors.length;
    };

    const common = (selection: number[]): boolean => isForest(selection) && distinctColors(selection);

    const chosen = new Set<number>();
    let totalWeight = 0;
    let pathEdges: number[] = [];
    let step = 0;

    const render = (
        description: string,
        line: number,
        arc: [number, number] | null = null,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => ({ ...node, metadata: { ...node.metadata } }));
        for (const edge of edges) {
            edge.state = chosen.has(Number(edge.id.split("-")[1])) ? "sorted" : "idle";
        }
        for (const index of pathEdges) {
            const edge = edges[index];
            if (edge) edge.state = "path";
        }
        if (arc) {
            const [x, y] = arc;
            const xEdge = edges[x];
            const yEdge = edges[y];
            if (xEdge) xEdge.state = "comparing";
            if (yEdge) yEdge.state = "pivot";
            for (const node of entities) {
                if (node.id === xEdge?.sourceId || node.id === xEdge?.targetId) node.state = "comparing";
                if (node.id === yEdge?.sourceId || node.id === yEdge?.targetId) node.state = "pivot";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                size: chosen.size,
                weight: totalWeight,
                chosen: [...chosen],
                chosenEdges: [...chosen].map((index) => edgeList[index]?.join(" ") ?? ""),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield render(
        `Weighted matroid intersection on ${edgeList.length} edges: minimize weight while staying a forest with distinct colors.`,
        0,
    );

    let guard = 0;
    while (guard < edgeList.length + 2) {
        guard += 1;
        const inside = [...chosen];
        const outside = edgeList.map((_, index) => index).filter((index) => !chosen.has(index));

        const source = new Set<number>();
        const sink = new Set<number>();
        for (const y of outside) {
            if (isForest([...inside, y])) source.add(y);
            if (distinctColors([...inside, y])) sink.add(y);
        }

        const arcs: Array<{ from: number; to: number; weight: number; kind: "graphic" | "partition" }> = [];
        for (const x of inside) {
            for (const y of outside) {
                const swap = inside.filter((value) => value !== x);
                swap.push(y);
                const cost = (edgeList[y]?.[3] ?? 0) - (edgeList[x]?.[3] ?? 0);
                if (isForest(swap)) arcs.push({ from: x, to: y, weight: cost, kind: "graphic" });
                if (distinctColors(swap)) arcs.push({ from: y, to: x, weight: cost, kind: "partition" });
            }
        }

        yield render(
            `Size ${chosen.size}: the exchange graph has ${arcs.length} arc(s); ${source.size} source(s) and ${sink.size} sink(s).`,
            1,
            null,
            { arcs: arcs.length },
        );

        const graphicArc = arcs.find((arc) => arc.kind === "graphic");
        if (graphicArc) {
            yield render(
                `Graphic arc ${graphicArc.from} → ${graphicArc.to}: swapping keeps the edge set a forest.`,
                2,
                [graphicArc.from, graphicArc.to],
            );
        }
        const partitionArc = arcs.find((arc) => arc.kind === "partition");
        if (partitionArc) {
            yield render(
                `Partition arc ${partitionArc.from} → ${partitionArc.to}: swapping keeps at most one edge per color.`,
                3,
                [partitionArc.from, partitionArc.to],
            );
        }

        // Bellman-Ford shortest augmenting path.
        const dist = new Map<number, number>();
        const previous = new Map<number, number>();
        for (const y of source) {
            const candidate = edgeList[y]?.[3] ?? 0;
            if (candidate < (dist.get(y) ?? Infinity)) {
                dist.set(y, candidate);
                previous.set(y, -1);
            }
        }
        for (let round = 0; round < edgeList.length; round += 1) {
            let changed = false;
            for (const arc of arcs) {
                const base = dist.get(arc.from);
                if (base === undefined) continue;
                const candidate = base + arc.weight;
                if (candidate < (dist.get(arc.to) ?? Infinity) - 1e-9) {
                    dist.set(arc.to, candidate);
                    previous.set(arc.to, arc.from);
                    changed = true;
                }
            }
            if (!changed) break;
        }

        let target = -1;
        let targetCost = Infinity;
        for (const y of sink) {
            const cost = dist.get(y) ?? Infinity;
            if (cost < targetCost) {
                targetCost = cost;
                target = y;
            }
        }
        if (target < 0) {
            yield render(
                `No augmenting path remains: I is a minimum-weight maximum common independent set.`,
                6,
            );
            break;
        }

        const path: number[] = [];
        let cursor = target;
        while (cursor !== -1) {
            path.push(cursor);
            cursor = previous.get(cursor) ?? -1;
        }
        path.reverse();
        pathEdges = path;
        yield render(
            `Cheapest augmentation ${path.join(" → ")} with net weight change ${targetCost}.`,
            4,
            null,
            { pathCost: targetCost },
        );

        for (const index of path) {
            if (chosen.has(index)) {
                chosen.delete(index);
                totalWeight -= edgeList[index]?.[3] ?? 0;
            } else {
                chosen.add(index);
                totalWeight += edgeList[index]?.[3] ?? 0;
            }
        }
        pathEdges = [];
        yield render(`Flipped the path: |I| = ${chosen.size}, total weight ${totalWeight}.`, 5);
    }

    yield render(
        `Done: chosen edges ${[...chosen].map((index) => edgeList[index]?.join(" ") ?? "").join("; ") || "none"} with total weight ${totalWeight}.`,
        7,
    );
}

const module: AlgorithmModule = {
    id: "weighted-matroid-intersection",
    name: "Weighted Matroid Intersection",
    category: "mst",
    complexity: { time: "O(r·E²·(V+E))", space: "O(V+E)" },
    defaultInput: { vertices: ["A", "B", "C", "D"], edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "I ← ∅; weights are minimized one cardinality at a time",
        "build the exchange graph for the current I",
        "arc x→y when I − x + y is independent in the graphic matroid",
        "arc y→x when I − x + y is independent in the partition matroid",
        "find the shortest augmenting path from a source to a sink",
        "flip membership along the path to grow I by one",
        "when no path exists, I is a minimum-weight maximum common independent set",
        "done: report I and its total weight",
    ],
    education: {
        intuition:
            "Greedy works for one matroid, but two matroids compete for the same elements. The exchange graph records every swap that would keep one matroid happy, and an alternating path chains those swaps into a single augmentation. Weighting the arcs by the change in total weight turns the search for the best augmentation into a shortest path, so optimality is maintained at every size.",
        invariants: [
            "I is independent in both matroids.",
            "I has minimum weight among all common independent sets of its size.",
            "Each augmentation increases the size by exactly one.",
        ],
        correctness:
            "The shortest-path augmentation theorem for weighted matroid intersection states that if I is minimum-weight for its cardinality, a shortest source-to-sink path in the exchange graph yields a minimum-weight common independent set one size larger. The arc weights are exactly the change in total weight caused by the corresponding swap, so path length equals the weight change of the symmetric difference. When no path exists, no larger common independent set exists, so I is maximum, and the invariant makes it minimum-weight among maximum sets.",
        complexityRationale:
            "There are at most r augmentations. Building the exchange graph tests O(E²) swaps, each independence test costs O(V+E), and Bellman-Ford runs on O(E) nodes and O(E²) arcs, so a round is O(E²(V+E)) and the total is O(r·E²·(V+E)). The graph, the current set, and the distance maps use O(V+E) space.",
        uses: [
            "Minimum-cost spanning trees with side constraints such as colors or quotas",
            "Assignment and matching problems expressed as matroid intersection",
            "Resource allocation where two independence systems must both hold",
        ],
        references: [
            "J. Edmonds, Matroid Intersection and Submodular Functions, 1970",
            "E. Lawler, Combinatorial Optimization: Networks and Matroids, 1976",
            "A. Frank, A Weighted Matroid Intersection Algorithm, Journal of Algorithms 1981",
        ],
        workedExample:
            "On a four-vertex graph with red, blue, and green edges of weights 1, 2, 3, 4, 1, 5, the maximum rainbow forest has three edges. The first augmentations pick cheap edges, and a later exchange replaces a heavy edge by a lighter one of the same color, ending at weight 5 with one edge of each color and no cycle.",
    },
};

export default module;
