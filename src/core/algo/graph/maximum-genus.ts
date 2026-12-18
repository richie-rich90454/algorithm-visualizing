/**
 * maximum-genus.ts - Maximum Genus via a Xuong Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The maximum genus of a graph is the largest genus of an orientable surface
 * on which the graph has a cellular embedding. Xuong characterized it with a
 * special spanning tree. Delete the tree edges and look at the components of
 * what remains. A component with an odd number of edges forces one "wasted"
 * edge, while every pair of edges in a component can contribute one handle.
 * So the genus of the embedding is the sum of floor(m_i / 2) over the
 * remaining components, and the best tree minimizes the number of odd
 * components.
 *
 * This module enumerates spanning forests of a small graph and keeps the one
 * with the smallest deficiency. The enumeration is exponential, which is fine
 * for teaching; Xuong trees can be found in polynomial time with matroid
 * parity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(E, V - c) * (V + E)) for c connected components
 *   Space: O(V + E) for the graph and the best forest
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges of the candidate spanning forest are GREEN (path).
 *   - Remaining edges are BLUE (active).
 *   - Vertices in an odd-edge component are RED (error); others are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The deficiency has the same parity as the Betti number E - V + c.
 *   - A graph is upper-embeddable exactly when its deficiency is 0 or 1.
 *   - A tree has maximum genus 0.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface MgInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["C", "D", "E"],
    B: ["C", "D", "E"],
    C: ["A", "B"],
    D: ["A", "B"],
    E: ["A", "B"],
};

interface Dsu {
    parent: number[];
    find: (x: number) => number;
    union: (a: number, b: number) => boolean;
}

const makeDsu = (size: number): Dsu => {
    const parent = Array.from({ length: size }, (_, i) => i);
    const find = (x: number): number => {
        let root = x;
        while (parent[root] !== root) {
            root = parent[root] as number;
        }
        let node = x;
        while (parent[node] !== root) {
            const next = parent[node] as number;
            parent[node] = root;
            node = next;
        }
        return root;
    };
    const union = (a: number, b: number): boolean => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) {
            return false;
        }
        parent[rb] = ra;
        return true;
    };
    return { parent, find, union };
};

const pairKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MgInput | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const rawVertices = new Set<string>();
    for (const [from, tos] of Object.entries(source)) {
        rawVertices.add(from);
        for (const to of tos) {
            rawVertices.add(to);
        }
    }
    const allVertices = [...rawVertices].sort().slice(0, 7);
    const allowed = new Set(allVertices);
    const edgePairs = new Set<string>();
    for (const [from, tos] of Object.entries(source)) {
        if (!allowed.has(from)) {
            continue;
        }
        for (const to of tos) {
            if (allowed.has(to) && from !== to) {
                edgePairs.add(pairKey(from, to));
            }
        }
    }
    const edges = [...edgePairs].sort().slice(0, 12);
    const vertices = [...new Set(edges.flatMap((pair) => pair.split("-")))].sort();
    const index = new Map(vertices.map((label, i) => [label, i]));
    const n = vertices.length;
    const edgeEnds = edges.map((pair) => {
        const [a, b] = pair.split("-") as [string, string];
        return [index.get(a) ?? 0, index.get(b) ?? 0] as [number, number];
    });

    // Connected components of the input graph.
    const componentDsu = makeDsu(n);
    for (const [a, b] of edgeEnds) {
        componentDsu.union(a, b);
    }
    const componentRoots = new Map<number, number[]>();
    for (let v = 0; v < n; v += 1) {
        const root = componentDsu.find(v);
        const list = componentRoots.get(root) ?? [];
        list.push(v);
        componentRoots.set(root, list);
    }
    const componentCount = componentRoots.size;
    const forestSize = Math.max(0, n - componentCount);

    const combinations: number[][] = [];
    const choose = (start: number, picked: number[]): void => {
        if (picked.length === forestSize) {
            combinations.push([...picked]);
            return;
        }
        for (let i = start; i < edges.length; i += 1) {
            picked.push(i);
            choose(i + 1, picked);
            picked.pop();
        }
    };
    choose(0, []);

    let stepNumber = 0;
    let bestOdd = Number.POSITIVE_INFINITY;
    let bestGenus = 0;
    let bestForest: string[] = [];
    let forestIndex = 0;

    const buildNodes = (states: Record<string, EntityState>): VisualFrame["entities"] =>
        makeGraphNodes(vertices).map((node) => {
            const label = String(node.metadata["label"]);
            return { ...node, state: states[label] ?? "unvisited" };
        });

    const buildEdges = (states: Record<string, EntityState>): VisualFrame["edges"] =>
        edges.map((pair) => {
            const [a, b] = pair.split("-") as [string, string];
            return {
                id: `edge-${pair}`,
                sourceId: `node-${a}`,
                targetId: `node-${b}`,
                label: "",
                state: states[pair] ?? "idle",
                directed: false,
            };
        });

    const snap = (
        description: string,
        line: number,
        nodeStates: Record<string, EntityState>,
        edgeStates: Record<string, EntityState>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: stepNumber++,
        entities: buildNodes(nodeStates),
        edges: buildEdges(edgeStates),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            vertices: n,
            edges: edges.length,
            components: componentCount,
            betti: edges.length - n + componentCount,
            bestOdd: Number.isFinite(bestOdd) ? bestOdd : -1,
            bestGenus,
            ...extra,
        },
    });

    yield snap(
        `Start with ${n} vertices, ${edges.length} edges, and ${componentCount} component(s).`,
        0,
        {},
        {},
    );
    yield snap("No Xuong tree yet: initialize the best deficiency to infinity.", 1, {}, {});
    if (rawVertices.size > allVertices.length || edgePairs.size > edges.length) {
        yield snap(
            `Input has ${rawVertices.size} vertices and ${edgePairs.size} edge(s); the exact Xuong-tree search is capped at ${allVertices.length} vertices and ${edges.length} edges, so the maximum genus is undecided.`,
            7,
            {},
            {},
            { maximumGenus: "undecided", capped: true },
        );
        return;
    }

    for (const picked of combinations) {
        const forestDsu = makeDsu(n);
        let valid = true;
        for (const edgeIndex of picked) {
            const [a, b] = edgeEnds[edgeIndex] as [number, number];
            if (!forestDsu.union(a, b)) {
                valid = false;
                break;
            }
        }
        if (!valid) {
            continue;
        }
        for (let v = 0; v < n; v += 1) {
            if (
                forestDsu.find(v) !==
                forestDsu.find(componentRoots.get(componentDsu.find(v))?.[0] ?? v)
            ) {
                valid = false;
                break;
            }
        }
        if (!valid) {
            continue;
        }

        forestIndex += 1;
        const forestSet = new Set(picked);
        const forestPairs = picked.map((edgeIndex) => edges[edgeIndex] as string);
        const remaining = edges
            .map((pair, i) => ({ pair, i }))
            .filter(({ i }) => !forestSet.has(i));

        const remainingDsu = makeDsu(n);
        for (const { pair } of remaining) {
            const [a, b] = pair.split("-").map((label) => index.get(label) ?? 0) as [
                number,
                number,
            ];
            remainingDsu.union(a, b);
        }
        const edgeCounts = new Map<number, number>();
        for (const { pair } of remaining) {
            const [a] = pair.split("-").map((label) => index.get(label) ?? 0) as [number];
            const root = remainingDsu.find(a);
            edgeCounts.set(root, (edgeCounts.get(root) ?? 0) + 1);
        }
        // Vertices with no remaining edge still form a component with zero edges.
        for (let v = 0; v < n; v += 1) {
            const root = remainingDsu.find(v);
            if (!edgeCounts.has(root)) {
                edgeCounts.set(root, 0);
            }
        }
        const counts = [...edgeCounts.values()].sort((a, b) => a - b);
        const odd = counts.filter((count) => count % 2 === 1).length;
        const genus = counts.reduce((sum, count) => sum + Math.floor(count / 2), 0);

        const forestEdges: Record<string, EntityState> = {};
        for (const pair of forestPairs) {
            forestEdges[pair] = "path";
        }
        yield snap(
            `Spanning forest ${forestIndex}: edges ${forestPairs.join(", ") || "none"}.`,
            2,
            {},
            forestEdges,
            { forest: forestPairs.join(","), forestIndex },
        );

        const oddRoots = new Set<number>();
        for (const [root, count] of edgeCounts) {
            if (count % 2 === 1) {
                oddRoots.add(root);
            }
        }
        const nodeStates: Record<string, EntityState> = {};
        for (let v = 0; v < n; v += 1) {
            nodeStates[vertices[v] as string] = oddRoots.has(remainingDsu.find(v))
                ? "error"
                : "visited";
        }
        const remainingEdges: Record<string, EntityState> = {};
        for (const { pair } of remaining) {
            remainingEdges[pair] = "active";
        }
        yield snap(
            `Remove the forest; the remaining components have ${counts.join(", ")} edge(s).`,
            3,
            nodeStates,
            { ...forestEdges, ...remainingEdges },
            { componentEdgeCounts: counts.join(","), oddComponents: odd },
        );

        yield snap(
            `Deficiency of this forest is ${odd} odd component(s); candidate genus is ${genus}.`,
            4,
            nodeStates,
            { ...forestEdges, ...remainingEdges },
            { componentEdgeCounts: counts.join(","), oddComponents: odd, genus },
        );

        const improved = odd < bestOdd;
        if (improved) {
            bestOdd = odd;
            bestGenus = genus;
            bestForest = forestPairs;
        }
        yield snap(
            improved
                ? `New best: deficiency ${bestOdd}, maximum genus candidate ${bestGenus}.`
                : `No improvement: best deficiency stays ${bestOdd} with genus ${bestGenus}.`,
            5,
            nodeStates,
            { ...forestEdges, ...remainingEdges },
            { improved, oddComponents: odd, genus },
        );
    }

    const xuongEdges: Record<string, EntityState> = {};
    for (const pair of bestForest) {
        xuongEdges[pair] = "path";
    }
    yield snap(
        `The Xuong tree minimizes odd components; summing floor(m_i / 2) gives genus ${bestGenus}.`,
        6,
        {},
        xuongEdges,
        { maximumGenus: bestGenus, deficiency: bestOdd, xuongTree: bestForest.join(",") },
    );
    yield snap(
        `Done: maximum genus ${bestGenus} with deficiency ${bestOdd} on ${n} vertices.`,
        7,
        Object.fromEntries(vertices.map((label) => [label, "sorted" as EntityState])),
        xuongEdges,
        { maximumGenus: bestGenus, deficiency: bestOdd, xuongTree: bestForest.join(",") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An orientable embedding is a drawing of the graph on a surface with handles. Every independent cycle can either add a face (costing nothing) or force a handle. A spanning tree already accounts for V - 1 edges; the remaining E - V + 1 edges are the cycles. Pairing up leftover edges inside a component earns one handle per pair, and a single unpaired edge per odd component is wasted. Choosing the tree that wastes the fewest edges therefore maximizes the genus.",
        invariants: [
            "The deficiency and the Betti number have the same parity.",
            "Maximum genus equals (Betti number - deficiency) / 2.",
            "A tree has Betti number 0 and maximum genus 0.",
        ],
        correctness:
            "Xuong proved that for any spanning tree T, the maximum genus of a cellular embedding compatible with T is the sum over components of G - E(T) of floor(m_i / 2), where m_i is the edge count of component i. Maximizing this sum is the same as minimizing the number of odd m_i. The enumeration checks every spanning forest, so the reported best is exactly the maximum over all trees, and the graph attains it.",
        complexityRationale:
            "There are C(E, V - c) edge subsets of forest size, and each candidate is validated and scored in O(V + E) time with disjoint sets. Storing the graph and the best forest needs O(V + E) space. The enumeration is exponential, but a Xuong tree can be found in polynomial time by reducing to matroid parity.",
        uses: [
            "Designing embeddings for VLSI and interconnection networks",
            "Topological graph theory and genus computations",
            "Testing whether a graph is upper-embeddable",
            "Understanding the gap between minimum and maximum genus",
        ],
        references: [
            "N. H. Xuong, How to determine the maximum genus of a graph, Journal of Combinatorial Theory, Series B 26 (1979)",
            "J. W. Gross and T. W. Tucker, Topological Graph Theory, Wiley, 1987",
            "L. W. Beineke and R. J. Wilson, Topics in Topological Graph Theory, Cambridge University Press, 2009",
        ],
        workedExample:
            "On K4, every spanning tree has three edges. Removing it leaves three edges, which form one component with three edges, so the deficiency is 1 and the genus is floor(3/2) = 1. On C4, removing a spanning tree leaves one edge plus two isolated vertices: components have 1, 0, 0 edges, deficiency 1, and genus floor(1/2) = 0. On a tree nothing remains, so the genus is 0.",
    },
    id: "maximum-genus",
    name: "Maximum Genus (Xuong Tree)",
    category: "graph",
    complexity: { time: "O(C(E, V - c) * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a graph G",
        "set the best odd-component count to infinity",
        "for every spanning forest T of G",
        "remove the edges of T from G",
        "count the odd-edge components left behind",
        "keep the forest with the fewest odd components",
        "maximum genus = sum of floor(m_i / 2)",
        "done: report the Xuong tree and the genus",
    ],
};

export default module;
