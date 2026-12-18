/**
 * cograph-recognition.ts – Recognizing Cographs and Building Their Cotree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cograph is a graph that contains no induced path on four vertices (P4).
 * Equivalently, cographs are exactly the graphs built from single vertices by
 * repeated disjoint union and join operations. That recursive definition
 * gives a direct recognition algorithm:
 *
 *   - one vertex: a leaf;
 *   - G[S] disconnected: a union node over the connected components;
 *   - complement of G[S] disconnected: a join node over the co-components;
 *   - both connected: an induced P4 exists, so reject.
 *
 * The recursion that succeeds produces the cotree, the parse tree of the
 * graph under union and join. Two cographs are isomorphic exactly when their
 * canonical cotrees (with children sorted) agree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 + n·m) for this simple component-based version
 *   Space: O(n + m) plus the cotree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current subset are ORANGE (visited).
 *   - Vertices in the split just computed are YELLOW (comparing).
 *   - Edges induced by the subset are BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every induced subgraph of a cograph is a cograph.
 *   - Cographs are exactly the P4-free graphs.
 *   - Cographs have clique-width at most 2.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Cotree = { type: "leaf"; vertex: string } | { type: "union" | "join"; children: Cotree[] };

function describe(tree: Cotree): string {
    if (tree.type === "leaf") {
        return tree.vertex;
    }
    return `${tree.type}(${tree.children.map(describe).join(", ")})`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C"],
        B: ["A", "C"],
        C: ["A", "B"],
        D: ["E"],
        E: ["D"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const masks = labels.map((label) => {
        let mask = 0;
        for (const neighbor of adjacency[label] ?? []) {
            const j = index.get(neighbor);
            if (j !== undefined) {
                mask |= 1 << j;
            }
        }
        return mask;
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if ((masks[i] as number) & (1 << j)) {
                masks[j] = (masks[j] as number) | (1 << i);
            }
        }
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);
    let step = 0;

    const membersOf = (subset: number): string[] => labels.filter((_, i) => (subset >> i) & 1);

    const snap = (
        description: string,
        line: number,
        subset: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities = nodes.map((node, i) => ({
            ...node,
            state: (subset >> i) & 1 ? ("visited" as const) : ("unvisited" as const),
        }));
        const visualEdges = edges.map((edge) => {
            const a = index.get(edge.sourceId.replace("node-", "")) ?? -1;
            const b = index.get(edge.targetId.replace("node-", "")) ?? -1;
            const inside =
                a >= 0 && b >= 0 && ((subset >> a) & 1) === 1 && ((subset >> b) & 1) === 1;
            return { ...edge, state: inside ? ("active" as const) : ("idle" as const) };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { subset: membersOf(subset).join(""), ...extra },
        };
    };

    const componentsOf = (subset: number, complement: boolean): number[] => {
        const seen = new Set<number>();
        const result: number[] = [];
        for (let start = 0; start < n; start += 1) {
            if (((subset >> start) & 1) === 0 || seen.has(start)) {
                continue;
            }
            let component = 0;
            const stack = [start];
            seen.add(start);
            while (stack.length > 0) {
                const u = stack.pop() as number;
                component |= 1 << u;
                for (let v = 0; v < n; v += 1) {
                    if (((subset >> v) & 1) === 0 || seen.has(v)) {
                        continue;
                    }
                    const adjacent = (((masks[u] as number) >> v) & 1) === 1;
                    if (adjacent !== complement) {
                        seen.add(v);
                        stack.push(v);
                    }
                }
            }
            result.push(component);
        }
        return result;
    };

    yield snap(
        `Read the graph with ${n} vertices and start from the full vertex set.`,
        0,
        n === 0 ? 0 : (1 << n) - 1,
    );

    if (n === 0) {
        yield snap("Done – the empty graph is a cograph.", 6, 0, { cograph: true, cotree: "" });
        return;
    }
    if (n > 30) {
        // Vertex subsets are stored in 32-bit masks, so larger graphs are refused.
        yield snap(
            `The graph has ${n} vertices, more than the 30 the bitmask representation supports – result undecided.`,
            6,
            (1 << 30) - 1,
            { undecided: true },
        );
        return;
    }

    const full = (1 << n) - 1;
    const build = function* (subset: number): Generator<VisualFrame, Cotree | null, unknown> {
        const members = membersOf(subset);
        if (members.length === 1) {
            yield snap(`The single vertex ${members[0]} becomes a leaf.`, 1, subset, {
                vertices: members.length,
            });
            return { type: "leaf", vertex: members[0] as string };
        }

        const components = componentsOf(subset, false);
        yield snap(
            `Split ${members.join("")} into ${components.length} connected component(s) of G.`,
            2,
            subset,
            { components: components.length },
        );
        if (components.length > 1) {
            yield snap(
                `More than one component: make a union node over ${components.length} child(ren).`,
                3,
                subset,
                { components: components.length },
            );
            const children: Cotree[] = [];
            for (const component of components) {
                const child = yield* build(component);
                if (!child) {
                    return null;
                }
                children.push(child);
            }
            const tree: Cotree = { type: "union", children };
            yield snap(`Union node complete: ${describe(tree)}.`, 3, subset, {
                cotree: describe(tree),
            });
            return tree;
        }

        const coComponents = componentsOf(subset, true);
        yield snap(
            `G[${members.join("")}] is connected; the complement splits into ${coComponents.length} component(s).`,
            4,
            subset,
            { coComponents: coComponents.length },
        );
        if (coComponents.length > 1) {
            yield snap(
                `More than one co-component: make a join node over ${coComponents.length} child(ren).`,
                5,
                subset,
                { coComponents: coComponents.length },
            );
            const children: Cotree[] = [];
            for (const component of coComponents) {
                const child = yield* build(component);
                if (!child) {
                    return null;
                }
                children.push(child);
            }
            const tree: Cotree = { type: "join", children };
            yield snap(`Join node complete: ${describe(tree)}.`, 5, subset, {
                cotree: describe(tree),
            });
            return tree;
        }

        yield snap(
            `Both G and its complement are connected on ${members.join("")}: an induced P4 exists, so reject.`,
            5,
            subset,
            { cograph: false },
        );
        return null;
    };

    const tree = yield* build(full);
    if (tree) {
        for (const node of nodes) {
            node.state = "sorted";
        }
        yield snap(`Done – G is a cograph with cotree ${describe(tree)}.`, 6, full, {
            cograph: true,
            cotree: describe(tree),
        });
    } else {
        for (const node of nodes) {
            node.state = "error";
        }
        yield snap("Done – G is not a cograph.", 6, full, { cograph: false, cotree: "" });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cographs are the graphs you can assemble from single vertices using only disjoint union and join. To recognize one, look at the current vertex set: if it falls apart into pieces, recurse on each piece as a union; if instead its complement falls apart, recurse as a join. If neither splits, the set hides a path on four vertices, which cographs forbid.",
        invariants: [
            "Every subset passed to the recursion is either a component of a union or a co-component of a join.",
            "A graph is a cograph exactly when every induced subgraph with at least two vertices is disconnected or has disconnected complement.",
            "The cotree leaves are exactly the vertices of the graph.",
        ],
        correctness:
            "The characterization of cographs says G is a cograph iff for every induced subgraph H with at least two vertices, H or its complement is disconnected. The recursion tests exactly that condition. If G[S] is disconnected, S is the disjoint union of its components and G[S] is a cograph iff every component is; the same argument applies to the complement for a join. If both are connected, the characterization fails and a P4 exists, so rejecting is correct. Structural induction shows the returned cotree describes G.",
        complexityRationale:
            "Each recursive call scans the subset for components, which costs O(n + m) with adjacency masks, and there is one call per node of the cotree (O(n) for a successful run). The worst case without memoization gives O(n^2 + n·m) time. The cotree and masks use O(n + m) space.",
        uses: [
            "Recognizing graphs of clique-width at most 2",
            "Efficient algorithms on cographs via their cotree",
            "Distance-hereditary and modular-decomposition building blocks",
            "Parsing hierarchical clusterings of similarity data",
        ],
        references: [
            "D. G. Corneil, H. Lerchs and L. Stewart Burlingham, Complement reducible graphs, 1981",
            "D. Seinsche, On a property of the class of n-colorable graphs, 1974",
            "B. Courcelle and S. Olariu, Upper bounds to the clique width of graphs, 2000",
        ],
        workedExample:
            "Take a triangle ABC plus an edge DE. The whole graph is disconnected, so the root is a union. On ABC the graph is connected but its complement is three isolated vertices, so it becomes a join of three leaves. On DE the complement is two isolated vertices, another join. The cotree is union(join(A, B, C), join(D, E)), and every induced four-vertex subgraph avoids a P4.",
    },
    id: "cograph-recognition",
    name: "Cograph Recognition",
    category: "graph",
    complexity: { time: "O(n^2 + n·m)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "C"],
            B: ["A", "C"],
            C: ["A", "B"],
            D: ["E"],
            E: ["D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and start with the full vertex set S",
        "if |S| = 1, make a leaf for that vertex",
        "split S into connected components of G",
        "if there is more than one, make a union node and recurse",
        "otherwise split S into components of the complement",
        "if there is more than one, make a join node and recurse; else reject a P4",
        "done: report the cotree, or that G is not a cograph",
    ],
};

export default module;
