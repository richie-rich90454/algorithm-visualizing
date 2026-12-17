/**
 * lexicographic-dfs.ts - Lexicographic Depth-First Search (LexDFS)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LexDFS numbers the vertices of a graph one at a time. Every unnumbered
 * vertex carries a label, initially empty. At each step the vertex with the
 * lexicographically largest label is numbered next, and then the step rank is
 * prepended to the label of each of its unnumbered neighbors. Prepending makes
 * the most recent neighbor the most significant, so the process dives along a
 * path before it widens, exactly like depth-first search with a carefully
 * chosen tie-breaking rule. LexDFS is the depth-first sibling of LexBFS and is
 * used to recognize graph classes and to build elimination orderings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2 + E) with a linear scan for the largest label
 *   Space: O(V + E) for the labels and the graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being selected is YELLOW (comparing).
 *   - Numbered vertices are BLUE (visited).
 *   - Unnumbered vertices with a nonempty label are ORANGE (highlight).
 *   - The final order turns every vertex GREEN (sorted).
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "E"],
    D: ["B", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

function normalize(input: unknown): Record<string, string[]> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    }
    return adjacency;
}

function lexGreater(a: number[], b: number[]): boolean {
    const length = Math.min(a.length, b.length);
    for (let index = 0; index < length; index += 1) {
        if ((a[index] as number) !== (b[index] as number)) {
            return (a[index] as number) > (b[index] as number);
        }
    }
    return a.length > b.length;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const count = labels.length;

    const vertexLabels = new Map<string, number[]>(labels.map((label) => [label, []]));
    const numbered = new Set<string>();
    const order: string[] = [];
    let selected: string | null = null;
    let step = 0;

    const nodes: VisualEntity[] = labels.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (u < v) {
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    }

    const labelsText = (): string =>
        labels.map((label) => `${label}:[${vertexLabels.get(label)?.join(",") ?? ""}]`).join(" ");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const state = (label: string): EntityState => {
            if (label === selected) return "comparing";
            if (numbered.has(label)) return "visited";
            if ((vertexLabels.get(label) ?? []).length > 0) return "highlight";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: state(node.label),
                metadata: {
                    label: node.label,
                    labelLength: (vertexLabels.get(node.label) ?? []).length,
                    number: order.indexOf(node.label),
                },
            })),
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    numbered.has(edge.sourceId.slice(5)) && numbered.has(edge.targetId.slice(5))
                        ? "visited"
                        : "idle",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                order: order.join(","),
                labels: labelsText(),
                numbered: numbered.size,
                ...extra,
            },
        };
    };

    yield snapshot("Give every vertex an empty label.", 0);

    for (let index = 0; index < count; index += 1) {
        yield snapshot(`Step ${index + 1}: scan the unnumbered vertices.`, 1);

        let pick: string | null = null;
        for (const candidate of labels) {
            if (numbered.has(candidate)) continue;
            if (pick === null) {
                pick = candidate;
                continue;
            }
            const currentLabel = vertexLabels.get(candidate) ?? [];
            const bestLabel = vertexLabels.get(pick) ?? [];
            if (lexGreater(currentLabel, bestLabel)) {
                pick = candidate;
            } else if (!lexGreater(bestLabel, currentLabel) && candidate < pick) {
                pick = candidate;
            }
        }
        selected = pick;
        const chosen = pick as string;
        yield snapshot(
            `Pick ${chosen} with label [${(vertexLabels.get(chosen) ?? []).join(",")}], the lexicographically largest.`,
            2,
        );

        numbered.add(chosen);
        order.push(chosen);
        yield snapshot(`Number ${chosen} as ${index + 1} in the order.`, 3);

        const rank = index + 1;
        for (const neighbor of adjacency[chosen] ?? []) {
            if (numbered.has(neighbor)) continue;
            vertexLabels.get(neighbor)?.unshift(rank);
        }
        yield snapshot(`Prepend ${rank} to each unnumbered neighbor of ${chosen}.`, 4);
        selected = null;
    }

    selected = null;
    yield snapshot(`Done: LexDFS order ${order.join(", ")}.`, 5, { complete: true });
}

const module: AlgorithmModule = {
    id: "lexicographic-dfs",
    name: "Lexicographic DFS",
    category: "graph",
    complexity: { time: "O(V^2 + E)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "give every vertex an empty label",
        "repeat until every vertex is numbered:",
        "  pick the unnumbered vertex with the lexicographically largest label",
        "  number it next in the order",
        "  prepend the step rank to each unnumbered neighbor's label",
        "done: the LexDFS order",
    ],
    education: {
        intuition:
            "Imagine each vertex keeps a list of the neighbors that have already been numbered, most recent first. The vertex with the most recent, highest-ranked neighbor goes next. Prepending a rank means a fresh neighbor dominates every older entry, so the walk keeps extending its current path, which is the depth-first character of the method. LexBFS appends instead, which is why it spreads out in layers.",
        invariants: [
            "The label of an unnumbered vertex lists exactly its numbered neighbors, most recent first.",
            "Once numbered, a vertex is never relabeled.",
            "Choosing the lexicographically largest label with a fixed tie-break makes the order deterministic.",
        ],
        correctness:
            "Each iteration numbers exactly one unnumbered vertex, so after V iterations every vertex appears exactly once and the result is a permutation. The label invariant holds initially and is preserved: only unnumbered neighbors of the newly numbered vertex receive a new entry, and it is prepended. The choice rule is total because labels are compared lexicographically with a label-name tie-break, so the process is well defined and terminates.",
        complexityRationale:
            "Each of the V iterations scans all vertices to find the largest label and touches the neighbors of the chosen vertex, so the work is O(V^2 + E). The label lists together hold O(E) entries, and the graph itself takes O(V + E) space.",
        uses: [
            "Recognizing chordal, cograph, and interval graph classes",
            "Building elimination orderings and triangulations",
            "Contrasting breadth-first and depth-first lexicographic search",
        ],
        references: [
            "Corneil and Krueger, A Unified View of Graph Searching, SIAM Journal on Discrete Mathematics, 2008",
            "Brandstadt, Le, and Spinrad, Graph Classes: A Survey, SIAM, 1999",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs, 2nd ed., Elsevier, 2004",
        ],
        workedExample:
            "On a 6-cycle A-B-D-F-E-C-A, A is numbered first and its neighbors B and C receive rank 1. B and C tie at [1], so B is numbered second and D receives rank 2; D's label [2,1] now beats C's [1], so D is numbered third. The chain continues F, then E, then C, giving A, B, D, F, E, C. The prepended ranks keep the most recently touched neighbor at the front of every label, so the search dives along the cycle before returning to C.",
    },
};

export default module;
