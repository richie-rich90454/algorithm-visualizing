/**
 * graph-automorphism-count.ts - Counting Automorphisms by Constrained Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An automorphism is a relabeling of the vertices that preserves every edge and
 * every non-edge. The number of automorphisms measures the graph's symmetry,
 * and the vertices that can be mapped to one another form its orbits.
 *
 * The search maps vertices in a fixed order, most constrained first. A vertex
 * may map only to an unused vertex of the same degree whose adjacency to every
 * already mapped vertex matches the corresponding adjacency in the original
 * graph. Each complete mapping is one automorphism, and unioning a vertex with
 * its images over all automorphisms yields the orbits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) worst case, heavily pruned by degree and adjacency
 *   Space: O(n^2) for the adjacency matrix and O(n) for the mapping
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being mapped is YELLOW (comparing).
 *   - Its candidate image is PURPLE (pivot).
 *   - Already mapped vertices are ORANGE (visited); used images are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The identity is always an automorphism, so the count is at least 1.
 *   - Every automorphism preserves degree, adjacency, and non-adjacency.
 *   - Orbits partition the vertex set.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { graph?: Record<string, string[]> };

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "D", "E"],
    B: ["A", "C", "F"],
    C: ["B", "D", "G"],
    D: ["A", "C", "H"],
    E: ["A", "F", "H"],
    F: ["B", "E", "G"],
    G: ["C", "F", "H"],
    H: ["D", "E", "G"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const n = labels.length;
    const adj = new Map<string, Set<string>>(labels.map((v) => [v, new Set<string>()]));
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (!adj.has(u) || !adj.has(v) || u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }
    const adjacent = (u: string, v: string): boolean => adj.get(u)?.has(v) === true;

    const nodes = makeGraphNodes(labels);
    const mapping = new Map<string, string>();
    const used = new Set<string>();
    let step = 0;
    let current = "";
    let candidate = "";

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const state: EntityState =
                id === current
                    ? "comparing"
                    : id === candidate
                      ? "pivot"
                      : mapping.has(id)
                        ? "visited"
                        : used.has(id)
                          ? "sorted"
                          : "unvisited";
            node.state = state;
        }
        const edges: VisualEdge[] = [];
        const shown = new Set<string>();
        for (const [u, set] of adj) {
            for (const v of set) {
                const key = [u, v].sort().join("|");
                if (shown.has(key)) continue;
                shown.add(key);
                const [a, b] = key.split("|") as [string, string];
                edges.push({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state:
                        a === current || b === current || a === candidate || b === candidate
                            ? "active"
                            : mapping.has(a) && mapping.has(b)
                              ? "path"
                              : "idle",
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(`Counting automorphisms of a ${n}-vertex graph by constrained backtracking.`, 0, {
        vertices: n,
        count: 0,
    });

    if (n === 0) {
        yield snap("The empty graph has exactly one automorphism.", 9, {
            automorphisms: 1,
            orbits: [],
        });
        return;
    }
    if (n > 8) {
        yield snap("More than eight vertices: this exhaustive symmetry search is skipped.", 0, {
            vertices: n,
            automorphisms: "undecided",
            capped: true,
        });
        return;
    }

    const degree = new Map(labels.map((v) => [v, adj.get(v)?.size ?? 0] as const));
    const order = [...labels].sort((a, b) => {
        const diff = (degree.get(b) ?? 0) - (degree.get(a) ?? 0);
        return diff !== 0 ? diff : a.localeCompare(b);
    });

    yield snap(`Most constrained first: ${order.join(" -> ")}.`, 1, {
        order: order.join(","),
        degrees: order.map((v) => `${v}:${degree.get(v)}`).join(" "),
    });

    let count = 0;
    const automorphisms: string[][] = [];
    let completionShown = false;

    const candidatesFor = (v: string): string[] =>
        labels.filter((u) => {
            if (used.has(u) || degree.get(u) !== degree.get(v)) return false;
            for (const [w, image] of mapping) {
                if (adjacent(v, w) !== adjacent(u, image)) return false;
            }
            return true;
        });

    function* search(depth: number): Generator<VisualFrame, void, unknown> {
        if (depth === order.length) {
            count += 1;
            automorphisms.push(labels.map((v) => mapping.get(v) as string));
            if (!completionShown) {
                completionShown = true;
                yield snap(
                    `Complete map ${[...mapping.entries()].map(([a, b]) => `${a}->${b}`).join(" ")} is automorphism #${count}.`,
                    6,
                    { count, complete: true },
                );
            }
            return;
        }
        const v = order[depth] as string;
        const choices = candidatesFor(v);
        for (let i = 0; i < choices.length; i += 1) {
            const u = choices[i] as string;
            current = v;
            candidate = u;
            if (depth === 0 && i === 0) {
                yield snap(`Map ${v} to ${u}: same degree and no constraints yet.`, 2, {
                    vertex: v,
                    image: u,
                    candidates: choices.join(","),
                    count,
                });
            }
            if (depth === 1 && i === 0) {
                yield snap(`Map ${v} only to unused vertices of degree ${degree.get(v)}.`, 3, {
                    vertex: v,
                    image: u,
                    candidates: choices.join(","),
                    count,
                });
                yield snap(
                    `Adjacency of ${v} to ${order[0]} matches adjacency of ${u} to ${mapping.get(order[0] as string)}.`,
                    4,
                    { vertex: v, image: u, count },
                );
            }
            mapping.set(v, u);
            used.add(u);
            if (depth === 1 && i === 0) {
                yield snap(`The partial map is consistent; extend it recursively.`, 5, {
                    partial: [...mapping.entries()].map(([a, b]) => `${a}->${b}`).join(" "),
                    count,
                });
            }
            yield* search(depth + 1);
            used.delete(u);
            mapping.delete(v);
        }
        current = "";
        candidate = "";
        if (depth === 0) {
            yield snap(`Undo the first mapping and try the next candidate.`, 7, { count });
        }
    }

    yield* search(0);

    const parent = new Map<string, string>(labels.map((v) => [v, v] as const));
    const find = (v: string): string => {
        let x = v;
        while (parent.get(x) !== x) x = parent.get(x) as string;
        while (parent.get(v) !== x) {
            const next = parent.get(v) as string;
            parent.set(v, x);
            v = next;
        }
        return x;
    };
    const union = (a: string, b: string): void => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) parent.set(rb, ra);
    };
    for (const auto of automorphisms) {
        labels.forEach((v, i) => union(v, auto[i] as string));
    }
    const groups = new Map<string, string[]>();
    for (const v of labels) {
        const root = find(v);
        groups.set(root, [...(groups.get(root) ?? []), v]);
    }
    const orbits = [...groups.values()].map((g) => g.sort().join(","));

    yield snap(`Automorphisms partition the vertices into orbits by their images.`, 8, {
        orbits,
        count,
    });

    current = "";
    candidate = "";
    yield snap(`Done: the graph has ${count} automorphism(s) in ${orbits.length} orbit(s).`, 9, {
        automorphisms: count,
        orbits,
    });
}

const module: AlgorithmModule = {
    id: "graph-automorphism-count",
    name: "Graph Automorphism Count",
    category: "graph",
    complexity: { time: "O(n!)", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and compute the degree of every vertex",
        "order the vertices by degree so the most constrained come first",
        "map the first vertex to every unused vertex of the same degree",
        "for the next vertex, try only unused vertices of the same degree",
        "check that adjacency to every already mapped vertex is preserved",
        "if the partial map is consistent, extend it recursively",
        "when all vertices are mapped, count one automorphism",
        "undo the mapping and try the next candidate",
        "after the search, union each vertex with its images to form orbits",
        "done: report the automorphism count and the orbits",
    ],
    education: {
        intuition:
            "A symmetry of a graph is a renaming that leaves the picture unchanged. To count them, build the renaming one vertex at a time. Once a few vertices are mapped, a new vertex is severely constrained: it must have the same degree and the same pattern of edges to every vertex already placed. Those constraints prune almost all of the n factorial possible renamings.",
        invariants: [
            "The partial map is injective and preserves degree.",
            "Adjacency between every mapped pair matches adjacency between their images.",
            "Every completed map is a bijection that preserves all edges and non-edges.",
        ],
        correctness:
            "A completed map is checked against every already mapped vertex, so it preserves every pair of vertices, which is exactly the definition of an automorphism. Conversely, any automorphism restricted to the search order satisfies every test, so it appears in exactly one branch of the search. Counting the completed branches therefore counts the automorphism group exactly, and unioning images identifies precisely the orbits.",
        complexityRationale:
            "The worst case tries all n factorial bijections. The degree and adjacency checks prune most branches, and for the small graphs shown here the search stays far below the bound. The adjacency sets use O(n^2) space, and the mapping, used set, and orbit structure use O(n).",
        uses: [
            "Detecting duplicate molecular or network structures",
            "Measuring symmetry before canonical labeling",
            "Finding equivalent vertices for network alignment",
        ],
        references: [
            "McKay, Practical Graph Isomorphism, 1981",
            "Mathon, A Note on the Graph Isomorphism Counting Problem",
            "Kreher and Stinson, Combinatorial Algorithms: Generation, Enumeration, and Search",
        ],
        workedExample:
            "A 5-cycle has 10 automorphisms: five rotations and five reflections, and all vertices lie in one orbit. A path on five vertices has only 2, the identity and the reversal, with three orbits: the two ends, the two near-ends, and the center.",
    },
};

export default module;
