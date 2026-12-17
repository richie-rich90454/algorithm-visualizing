/**
 * t-coloring.ts - Minimum-Span T-Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A T-coloring assigns a nonnegative integer (a channel) to every vertex so
 * that adjacent vertices never receive colors whose difference lies in a
 * forbidden set T. With T = {0} this is ordinary proper coloring; with
 * T = {0, 1, ..., t} adjacent colors must differ by more than t. This module
 * minimizes the span (the largest color used): a greedy pass produces a legal
 * coloring, then a backtracking search tries to beat its span, rejecting any
 * color that is forbidden against an already colored neighbor.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S^V * V^2) in the worst case (exhaustive span search)
 *   Space: O(V + E) for the graph and one coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited).
 *   - The best complete coloring turns every vertex GREEN (sorted).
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
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

const DEFAULT_FORBIDDEN = [0, 1];

function normalize(input: unknown): { adjacency: Record<string, string[]>; forbidden: number[] } {
    const task = (input as { graph?: Record<string, string[]>; forbidden?: number[] } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const forbidden = (task.forbidden ?? DEFAULT_FORBIDDEN)
        .filter((value) => Number.isInteger(value) && value >= 0)
        .sort((a, b) => a - b);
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
    return { adjacency, forbidden };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { adjacency, forbidden } = normalize(input);
    const labels = Object.keys(adjacency);
    const forbiddenSet = new Set(forbidden);
    const blocked = (a: number, b: number): boolean => forbiddenSet.has(Math.abs(a - b));

    const degree = new Map(labels.map((label) => [label, (adjacency[label] ?? []).length]));
    const order = [...labels].sort(
        (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || (a < b ? -1 : a > b ? 1 : 0),
    );

    const colors = new Map<string, number>();
    let best = new Map<string, number>();
    let bestSpan = Number.POSITIVE_INFINITY;
    let current: string | null = null;
    let step = 0;
    let tries = 0;
    let rejections = 0;
    // shortcut: the span search is exponential, so cap the color trials.
    const MAX_TRIES = 20000;
    let exhausted = false;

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

    const colorsText = (map: Map<string, number>): string =>
        labels
            .filter((label) => map.has(label))
            .map((label) => `${label}:${map.get(label)}`)
            .join(",");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const state = (label: string): EntityState => {
            if (label === current) return "comparing";
            if (colors.has(label)) return "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: state(node.label),
                value: colors.has(node.label)
                    ? `${node.label}=${colors.get(node.label)}`
                    : node.label,
                metadata: { label: node.label, color: colors.get(node.label) ?? -1 },
            })),
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    colors.has(edge.sourceId.slice(5)) && colors.has(edge.targetId.slice(5))
                        ? "visited"
                        : "idle",
                label:
                    colors.has(edge.sourceId.slice(5)) && colors.has(edge.targetId.slice(5))
                        ? String(
                              Math.abs(
                                  (colors.get(edge.sourceId.slice(5)) as number) -
                                      (colors.get(edge.targetId.slice(5)) as number),
                              ),
                          )
                        : "",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                forbidden: forbidden.join(","),
                span: bestSpan === Number.POSITIVE_INFINITY ? -1 : bestSpan,
                colors: colorsText(colors),
                bestColors: colorsText(best),
                tries,
                rejections,
                ...extra,
            },
        };
    };

    yield snapshot(
        `Read the graph and the forbidden differences T = {${forbidden.join(", ")}}.`,
        0,
    );
    yield snapshot(`Order the vertices for coloring: ${order.join(", ")}.`, 1);

    for (const vertex of order) {
        current = vertex;
        let color = 0;
        while (true) {
            const legal = (adjacency[vertex] ?? []).every((other) => {
                if (!colors.has(other)) return true;
                return !blocked(color, colors.get(other) as number);
            });
            if (legal) break;
            color += 1;
        }
        colors.set(vertex, color);
        yield snapshot(`Greedy: color ${vertex} with ${color}.`, 2);
    }
    best = new Map(colors);
    bestSpan = Math.max(-1, ...colors.values());
    yield snapshot(`Greedy span is ${bestSpan}; now search only for a smaller span.`, 4, {
        greedySpan: bestSpan,
    });
    colors.clear();

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (exhausted) return;
        if (index === order.length) {
            let span = -1;
            for (const value of colors.values()) span = Math.max(span, value);
            if (span < bestSpan) {
                bestSpan = span;
                best = new Map(colors);
                yield snapshot(`Improved the span to ${span}.`, 4, { improved: true });
            }
            return;
        }
        const vertex = order[index] as string;
        current = vertex;
        const limit = bestSpan - 1;
        for (let color = 0; color <= limit; color += 1) {
            if (tries >= MAX_TRIES) {
                exhausted = true;
                return;
            }
            tries += 1;
            const conflict = (adjacency[vertex] ?? []).find((other) => {
                if (!colors.has(other)) return false;
                return blocked(color, colors.get(other) as number);
            });
            if (conflict !== undefined) {
                rejections += 1;
                yield snapshot(
                    `Reject color ${color} on ${vertex}: it differs by a forbidden amount from ${conflict}.`,
                    3,
                );
                continue;
            }
            colors.set(vertex, color);
            yield snapshot(`Try color ${color} on ${vertex}.`, 2);
            yield* search(index + 1);
            colors.delete(vertex);
        }
        current = null;
    }

    yield* search(0);

    colors.clear();
    for (const [vertex, color] of best) colors.set(vertex, color);
    current = null;
    yield snapshot(
        `Done: ${exhausted ? "best" : "minimum-span"} T-coloring with span ${bestSpan}: ${colorsText(best)}${exhausted ? " (search capped)" : ""}.`,
        5,
        { optimal: !exhausted, exhausted },
    );
}

const module: AlgorithmModule = {
    id: "t-coloring",
    name: "T-Coloring",
    category: "graph",
    complexity: { time: "O(S^V · V^2)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH, forbidden: DEFAULT_FORBIDDEN },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and the forbidden difference set T",
        "order the vertices and build a greedy T-coloring",
        "try the smallest color on the next vertex that keeps every edge legal",
        "reject a color when |c - c'| belongs to T for an adjacent c'",
        "keep the coloring with the smallest span and prune larger ones",
        "done: a minimum-span T-coloring",
    ],
    education: {
        intuition:
            "T-coloring models channel assignment: two nearby transmitters may not use channels whose separation is in a forbidden set. Ordinary graph coloring is the special case T = {0}, and a co-channel exclusion band gives T = {0, 1, ..., t}. Minimizing the span rather than the number of colors matches the real objective, because the cost is the widest channel used. Greedy coloring gives an immediate legal assignment; the backtracking pass then searches for a narrower one.",
        invariants: [
            "For every edge (u, v), |color(u) - color(v)| is not in T.",
            "bestSpan always belongs to a complete legal coloring.",
            "Any partial coloring whose largest color reaches bestSpan cannot improve it and is pruned.",
        ],
        correctness:
            "Greedy only assigns a color after checking it against every colored neighbor, so it yields a legal coloring and a finite upper bound. The search considers colors in increasing order below that bound, rejects forbidden differences immediately, and records a new best only for complete legal colorings with a smaller span. Every complete coloring below the bound is reachable, so the smallest recorded span is optimal.",
        complexityRationale:
            "The search may try up to S colors for each of V vertices, where S is the greedy span, and each trial scans the neighbors of the vertex, giving O(S^V · V^2) in the worst case. The adjacency list and the current coloring need O(V + E) space.",
        uses: [
            "Radio and television channel assignment with co-channel constraints",
            "Frequency planning in wireless networks",
            "Teaching the generalization from graph coloring to constrained labelings",
        ],
        references: [
            "Hale, Frequency Assignment: Theory and Applications, Proceedings of the IEEE, 1980",
            "Roberts, T-colorings of graphs: recent results and open problems, Discrete Mathematics, 1991",
            "Cozzens and Roberts, T-colorings of graphs and the channel assignment problem, Congressus Numerantium, 1982",
        ],
        workedExample:
            "On a 5-cycle with T = {0, 1}, adjacent colors must differ by at least 2. Greedy colors A=0, B=2, C=0, D=2, E=4 with span 4. A span of 3 offers only colors 0 to 3 and cannot complete the cycle, so 4 is optimal.",
    },
};

export default module;
