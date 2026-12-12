/**
 * micali-vazirani.ts – Micali-Vazirani Maximum Matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Micali and Vazirani turned Edmonds' blossom matching into a phase search
 * analogous to Hopcroft-Karp: start the alternating forest from *every* free
 * vertex at once, explore breadth-first to find shortest augmenting paths,
 * and contract odd cycles (blossoms) when two even vertices of the same tree
 * meet. A found path is flipped, increasing the matching by one, and the
 * search repeats until no augmenting path remains.
 *
 * This teaching implementation performs the multi-source blossom BFS with
 * explicit base arrays and augments one shortest path per search. The original
 * paper augments a maximal set per phase and achieves O(E·√V); the explicit
 * contraction bookkeeping here keeps the classic O(V³) blossom bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³) for this explicit-contraction implementation
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matching edges are GREEN (sorted).
 *   - Even (outer) vertices are BLUE (active); odd (inner) vertices are GREY
 *     (visited).
 *   - A contracted blossom is PINK (pivot); the augmenting path is CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works on general (non-bipartite) graphs, unlike Hopcroft-Karp.
 *   - The multi-source forest and base-array contraction are the distinctive
 *     Micali-Vazirani machinery.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The Micali-Vazirani generator.
 *
 * @param input `{ vertices, edges }` – an undirected graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vertices?: string[]; edges?: Array<[string, string]> } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["B", "C"],
        ["C", "D"],
        ["D", "E"],
        ["D", "F"],
        ["E", "F"],
    ];

    const index = new Map(vertices.map((label, i) => [label, i]));
    const n = vertices.length;
    const adj: number[][] = Array.from({ length: n }, () => []);
    const edgePairs: Array<[number, number]> = [];
    for (const [a, b] of edgeList) {
        const u = index.get(a);
        const v = index.get(b);
        if (u === undefined || v === undefined || u === v) {
            continue;
        }
        adj[u]?.push(v);
        adj[v]?.push(u);
        edgePairs.push([u, v]);
    }

    const mate = new Array<number>(n).fill(-1);
    const label = new Array<number>(n).fill(0); // 0 unreached, 1 even, 2 odd
    const parent = new Array<number>(n).fill(-1);
    const base = new Array<number>(n).fill(0);
    const rootOf = new Array<number>(n).fill(0);
    const used = new Array<boolean>(n).fill(false);
    const blossom = new Array<boolean>(n).fill(false);

    let step = 0;
    let blossoms = 0;

    const matchingSize = (): number =>
        mate.reduce((count, m) => (m !== -1 ? count + 1 : count), 0) / 2;

    const nodes = (overrides: Map<number, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((name, i) => ({
            id: `node-${name}`,
            type: "node" as const,
            label: name,
            value: name,
            state:
                overrides.get(i) ??
                (mate[i] !== -1 ? "sorted" : label[i] === 1 ? "active" : label[i] === 2 ? "visited" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label: name, base: base[i] ?? i, matched: mate[i] !== -1 },
        }));

    const edges = (overrides: Map<number, EntityState> = new Map()): VisualEdge[] =>
        edgePairs.map(([u, v], i) => {
            const matched = mate[u] === v;
            return {
                id: `edge-${i}`,
                sourceId: `node-${vertices[u]}`,
                targetId: `node-${vertices[v]}`,
                label: "",
                state: overrides.get(i) ?? (matched ? "sorted" : "idle"),
                directed: false,
            };
        });

    const frame = (
        description: string,
        codeLineNumber: number,
        nodeOverrides: Map<number, EntityState> = new Map(),
        edgeOverrides: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes(nodeOverrides),
        edges: edges(edgeOverrides),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { matching: matchingSize(), blossoms },
    });

    // Frame 0: empty matching.
    yield frame("Micali-Vazirani – starting from an empty matching.", 0);
    step += 1;

    const lca = (a: number, b: number): number => {
        used.fill(false);
        let x = a;
        for (;;) {
            x = base[x] ?? x;
            used[x] = true;
            if (mate[x] === -1) {
                break;
            }
            x = parent[mate[x] ?? -1] ?? -1;
            if (x === -1) {
                break;
            }
        }
        let y = b;
        for (;;) {
            y = base[y] ?? y;
            if (used[y]) {
                return y;
            }
            y = parent[mate[y] ?? -1] ?? -1;
        }
    };

    const markPath = (v: number, b: number, child: number): void => {
        let x = v;
        let next = child;
        while ((base[x] ?? x) !== b) {
            blossom[base[x] ?? x] = true;
            blossom[base[mate[x] ?? -1] ?? 0] = true;
            parent[x] = next;
            next = mate[x] ?? -1;
            x = parent[mate[x] ?? -1] ?? -1;
            if (x === -1) {
                break;
            }
        }
    };

    // The side of an alternating path from an even vertex up to its root.
    const side = (x: number): number[] => {
        const out: number[] = [];
        let cur = x;
        while (cur !== -1) {
            out.push(cur);
            cur = parent[cur] ?? -1;
        }
        return out;
    };

    const augment = (v: number, u: number): number[] => {
        const path = [...side(v)].reverse().concat(side(u));
        for (const x of path) {
            mate[x] = -1;
        }
        for (let i = 0; i + 1 < path.length; i += 2) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            mate[a] = b;
            mate[b] = a;
        }
        return path;
    };

    // One phase search: grow the alternating forest and return an augmenting pair.
    const search = function* (): Generator<VisualFrame, [number, number] | null, unknown> {
        label.fill(0);
        parent.fill(-1);
        for (let i = 0; i < n; i += 1) {
            base[i] = i;
            rootOf[i] = i;
        }
        const queue: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if (mate[v] === -1) {
                label[v] = 1;
                queue.push(v);
            }
        }

        while (queue.length > 0) {
            const v = queue.shift() as number;
            for (const u of adj[v] ?? []) {
                if (base[v] === base[u] || mate[v] === u) {
                    continue;
                }
                if (label[u] === 0) {
                    if (mate[u] === -1) {
                        return [v, u];
                    }
                    label[u] = 2;
                    parent[u] = v;
                    const m = mate[u] as number;
                    label[m] = 1;
                    parent[m] = u;
                    rootOf[m] = rootOf[v] ?? m;
                    queue.push(m);
                    yield frame(
                        `Reached ${vertices[u]} at odd depth and ${vertices[m]} at even depth.`,
                        2,
                        new Map<number, EntityState>([
                            [u, "visited"],
                            [m, "active"],
                        ]),
                    );
                    step += 1;
                } else if (label[u] === 1) {
                    if (rootOf[v] !== rootOf[u]) {
                        return [v, u];
                    }
                    const b = lca(v, u);
                    blossom.fill(false);
                    markPath(v, b, u);
                    markPath(u, b, v);
                    for (let i = 0; i < n; i += 1) {
                        if (blossom[base[i] ?? i]) {
                            base[i] = b;
                            if (label[i] === 0) {
                                label[i] = 1;
                                rootOf[i] = rootOf[v] ?? i;
                                queue.push(i);
                            }
                        }
                    }
                    blossoms += 1;
                    yield frame(
                        `Odd cycle found between ${vertices[v]} and ${vertices[u]} – contracting the blossom at ${vertices[b]}.`,
                        3,
                        new Map<number, EntityState>([
                            [v, "pivot"],
                            [u, "pivot"],
                            [b, "pivot"],
                        ]),
                    );
                    step += 1;
                }
            }
        }
        return null;
    };

    let found = true;
    while (found) {
        yield frame("Growing the alternating forest from every free vertex.", 1);
        step += 1;

        const pair = yield* search();
        if (pair === null) {
            found = false;
            yield frame("No augmenting path remains – the matching is maximum.", 5);
            step += 1;
            break;
        }

        const [v, u] = pair;
        const path = augment(v, u);
        const nodeOverrides = new Map<number, EntityState>();
        for (const x of path) {
            nodeOverrides.set(x, "path");
        }
        const edgeOverrides = new Map<number, EntityState>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i];
            const b = path[i + 1];
            const at = edgePairs.findIndex(
                ([p, q]) => (p === a && q === b) || (p === b && q === a),
            );
            if (at !== -1) {
                edgeOverrides.set(at, i % 2 === 0 ? "path" : "swapped");
            }
        }
        yield frame(
            `Flipping the augmenting path ${path.map((x) => vertices[x]).join(" – ")} – matching grows to ${matchingSize()}.`,
            4,
            nodeOverrides,
            edgeOverrides,
        );
        step += 1;
    }

    yield frame(
        `Maximum matching has ${matchingSize()} edge(s)${blossoms > 0 ? ` after contracting ${blossoms} blossom(s)` : ""}.`,
        6,
    );
}

/** The Micali-Vazirani module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Alternating paths that start and end at free vertices can be flipped to enlarge a matching. A breadth-first forest from every free vertex finds the shortest such paths. Odd cycles (blossoms) confuse the parity of the forest, so they are contracted into a single super-vertex and the search continues inside them.",
        invariants: [
            "Every even vertex in the forest has an alternating path of even length from a free root.",
            "Every odd vertex is reached by an unmatched edge and continues through its matching edge.",
            "Contracted blossoms have a single base and preserve the alternating structure.",
        ],
        correctness:
            "The forest layers encode shortest alternating paths. Contracting a blossom is safe because any path entering the odd cycle can be rerouted through its base, and the base preserves parity. If the search exhausts the forest without reaching a free vertex, no augmenting path exists, so by Berge's lemma the matching is maximum. Flipping a path increases the matching by exactly one, so the process terminates at a maximum.",
        complexityRationale:
            "Each search scans every edge once and contracts at most O(V) blossoms, each costing O(V) to relabel bases, so a search is O(V² + E). At most V/2 augmentations plus failed searches are needed, giving O(V³) for the explicit-contraction implementation. Micali and Vazirani reduce the blossom bookkeeping to O(E√V) by handling a maximal set of shortest paths per phase.",
        uses: [
            "Maximum matching in non-bipartite graphs",
            "Scheduling and pairing problems with odd constraints",
            "A subroutine in weighted matching and T-join algorithms",
        ],
        references: [
            "Micali and Vazirani, An O(√|V|·|E|) Algorithm for Finding Maximum Matching in General Graphs (1980)",
            "Edmonds, Paths, Trees, and Flowers (1965)",
        ],
        workedExample:
            "On a triangle A-B-C with a tail C-D-E and a triangle D-E-F, the empty matching first pairs simple edges. Later, the forest from the remaining free vertices reaches A and C as even vertices through the A-B-C cycle; contracting that blossom exposes the augmenting path that pairs the last free vertices, raising the matching to 3.",
    },
    id: "micali-vazirani",
    name: "Micali-Vazirani Matching",
    category: "flow",
    complexity: { time: "O(V³)", space: "O(V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["D", "F"],
            ["E", "F"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty matching and an empty forest",
        "each phase: make every free vertex an even root and run BFS",
        "from an even vertex, an unmatched edge reaches an odd vertex or a free vertex",
        "if it reaches an even vertex of the same tree, contract the odd cycle (blossom)",
        "if it reaches an even vertex of another tree, trace both sides and flip the path",
        "repeat the search until no augmenting path remains",
        "done: the matching is maximum",
    ],
};

export default module;
