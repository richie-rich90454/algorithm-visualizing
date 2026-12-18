/**
 * linear-arboricity.ts – Partitioning Edges into Linear Forests
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linear forest is a graph whose components are paths: every vertex has
 * degree at most two and there is no cycle. The linear arboricity of G is the
 * fewest linear forests whose edge sets partition E(G). It is a refinement of
 * arboricity, which allows arbitrary forests, and it models problems where
 * every edge color must form disjoint paths.
 *
 * The exact search starts at the degree lower bound ceil(Δ/2), because a
 * vertex of degree d needs at least ceil(d/2) colors, and tries colors for
 * one edge at a time. A color is legal only while its class has maximum
 * degree two and stays acyclic, checked with a degree table and a union-find.
 * When no color fits the current edge, the search backtracks to the previous
 * choice. The first k that colors every edge is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m · k^m) worst case – computing linear arboricity is NP-hard
 *   Space: O(k · n) for the degree tables and union-find forests
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The endpoints of the edge being colored are YELLOW (comparing).
 *   - Vertices already touched by any color are ORANGE (visited).
 *   - Edges are tinted by color class; the k-th class cycles through states.
 *   - The final coloring turns every edge GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A path has linear arboricity 1 and a cycle has 2.
 *   - A star with d edges needs ceil(d/2).
 *   - For a tree the value is ceil(Δ/2).
 *   - The linear arboricity is at least ceil(Δ/2) and at most Δ for any graph.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const COLOR_STATES: EntityState[] = ["active", "path", "visited", "highlight", "comparing"];

const MAX_EXPANSIONS = 200_000;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? {
        A: ["B", "C", "D", "E"],
        B: ["A", "C", "D", "E"],
        C: ["A", "B", "D", "E"],
        D: ["A", "B", "C", "E"],
        E: ["A", "B", "C", "D"],
    };

    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const index = new Map(vertices.map((v, i) => [v, i]));
    const n = vertices.length;
    const edgeKeys = new Set<string>();
    const edges: Array<[number, number]> = [];
    for (const [from, neighbors] of Object.entries(adjacency)) {
        const i = index.get(from);
        if (i === undefined) continue;
        for (const to of neighbors) {
            const j = index.get(to);
            if (j === undefined || i === j) continue;
            const a = Math.min(i, j);
            const b = Math.max(i, j);
            const key = `${a}-${b}`;
            if (!edgeKeys.has(key)) {
                edgeKeys.add(key);
                edges.push([a, b]);
            }
        }
    }
    const m = edges.length;
    const degree = Array.from({ length: n }, () => 0);
    for (const [a, b] of edges) {
        degree[a] = (degree[a] ?? 0) + 1;
        degree[b] = (degree[b] ?? 0) + 1;
    }
    const lower = Math.ceil(Math.max(0, ...degree) / 2);

    const nodes = makeGraphNodes(vertices);
    let step = 0;
    let budget = 70;

    const color: number[] = Array.from({ length: m }, () => -1);

    const render = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
        extra?: Map<string, EntityState>,
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const id = node.label;
            const i = index.get(id) ?? 0;
            let state: EntityState = "unvisited";
            if ((degree[i] ?? 0) > 0) state = "idle";
            if (color.some((c, e) => c >= 0 && edges[e]?.includes(i))) state = "visited";
            return { ...node, state: extra?.get(id) ?? state };
        });
        const visualEdges: VisualEdge[] = edges.map(([a, b], e) => {
            const assigned = color[e] ?? -1;
            return {
                id: `edge-${vertices[a]}-${vertices[b]}`,
                sourceId: `node-${vertices[a]}`,
                targetId: `node-${vertices[b]}`,
                label: assigned >= 0 ? String(assigned) : "",
                state:
                    assigned >= 0
                        ? (COLOR_STATES[assigned % COLOR_STATES.length] as EntityState)
                        : "idle",
                directed: false,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    yield render("Start with an empty coloring of every edge.", 0, {
        lowerBound: lower,
        edges: m,
    });

    if (m === 0) {
        yield render("Done – no edges, so linear arboricity is 0.", 6, { linearArboricity: 0 });
        return;
    }

    let answer = m;
    let expanded = 0;
    let exhausted = false;
    for (let k = Math.max(1, lower); k <= m; k += 1) {
        const deg = Array.from({ length: k }, () => Array.from({ length: n }, () => 0));
        const used = Array.from({ length: k }, () => 0);
        const parent = Array.from({ length: k }, (_, c) =>
            Array.from({ length: n }, (_, v) => v + c * n),
        );
        const find = (c: number, v: number): number => {
            let root = v;
            while ((parent[c]?.[root] ?? root) !== root) root = parent[c]?.[root] as number;
            return root;
        };
        let solved = false;

        const assign = function* (e: number): Generator<VisualFrame, boolean, unknown> {
            expanded += 1;
            if (expanded > MAX_EXPANSIONS) {
                exhausted = true;
                return false;
            }
            if (e === m) {
                return true;
            }
            const capacity = used.reduce((total, count) => total + (n - 1 - count), 0);
            if (m - e > capacity) {
                if (budget > 0) {
                    budget -= 1;
                    yield render(
                        `Capacity check: ${m - e} edge(s) left but the classes can hold only ${capacity}. Backtrack.`,
                        4,
                        { k, edge: e, capacity },
                    );
                }
                return false;
            }
            if (budget > 0) {
                budget -= 1;
                yield render(`Next edge ${vertices[edges[e]![0]]}–${vertices[edges[e]![1]]}.`, 1, {
                    k,
                    edge: e,
                });
            }
            const [u, v] = edges[e] as [number, number];
            for (let c = 0; c < k; c += 1) {
                const legal =
                    (deg[c]?.[u] ?? 0) < 2 && (deg[c]?.[v] ?? 0) < 2 && find(c, u) !== find(c, v);
                if (budget > 0) {
                    budget -= 1;
                    yield render(`Try color ${c} for edge ${vertices[u]}–${vertices[v]}.`, 2, {
                        k,
                        edge: e,
                        color: c,
                    });
                }
                if (budget > 0) {
                    budget -= 1;
                    yield render(
                        legal
                            ? `Color ${c} keeps a linear forest: degrees below two and no cycle.`
                            : `Color ${c} is rejected: it would create a degree three or a cycle.`,
                        3,
                        { k, edge: e, color: c, legal },
                    );
                }
                if (!legal) continue;
                const rootU = find(c, u);
                const rootV = find(c, v);
                deg[c]![u] = (deg[c]?.[u] ?? 0) + 1;
                deg[c]![v] = (deg[c]?.[v] ?? 0) + 1;
                used[c] = (used[c] ?? 0) + 1;
                parent[c]![rootU] = rootV;
                color[e] = c;
                if (yield* assign(e + 1)) return true;
                if (exhausted) return false;
                color[e] = -1;
                parent[c]![rootU] = rootU;
                used[c] = (used[c] ?? 0) - 1;
                deg[c]![u] = (deg[c]?.[u] ?? 0) - 1;
                deg[c]![v] = (deg[c]?.[v] ?? 0) - 1;
                if (budget > 0) {
                    budget -= 1;
                    yield render(
                        `Undo color ${c} on edge ${vertices[u]}–${vertices[v]} and backtrack.`,
                        4,
                        {
                            k,
                            edge: e,
                            color: c,
                        },
                    );
                }
            }
            return false;
        };

        solved = yield* assign(0);
        if (exhausted) break;
        if (solved) {
            answer = k;
            yield render(`${k} linear forests cover every edge – k is achievable.`, 5, {
                k,
                linearArboricity: k,
            });
            break;
        }
        yield render(`${k} colors are not enough; raise k to ${k + 1}.`, 6, { k });
    }

    yield render(
        exhausted
            ? `Expansion limit reached; the linear arboricity is undecided (${answer} is only an upper bound).`
            : `Done – the linear arboricity is ${answer}.`,
        6,
        exhausted
            ? { linearArboricity: "undecided", upperBound: answer, capped: true }
            : { linearArboricity: answer },
    );
}

const module: AlgorithmModule = {
    id: "linear-arboricity",
    name: "Linear Arboricity",
    category: "graph",
    complexity: { time: "O(m * k^m) worst case", space: "O(k * n)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D", "E"],
            B: ["A", "C", "D", "E"],
            C: ["A", "B", "D", "E"],
            D: ["A", "B", "C", "E"],
            E: ["A", "B", "C", "D"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the degree lower bound ceil(max degree / 2)",
        "take the next uncolored edge",
        "try each color in turn",
        "a color is allowed when its class stays a linear forest",
        "if the branch fails, undo the choice and backtrack",
        "when every edge is colored, the current k works",
        "otherwise raise k; done: report the smallest working k",
    ],
    education: {
        intuition:
            "Coloring edges so that each color class is a set of disjoint paths is like splitting a road network into non-branching routes. A vertex of degree d needs at least ceil(d/2) routes just to pair up its incident edges, which gives the lower bound. Backtracking decides whether that bound, or one more, actually suffices.",
        invariants: [
            "Every color class has maximum degree at most two.",
            "Every color class is acyclic, so each component is a path.",
            "The color classes partition the edge set with no edge left uncolored on success.",
            "The lower bound ceil(Δ/2) is never above the true answer.",
        ],
        correctness:
            "The search enumerates every assignment of colors to edges up to the current k, discarding only partial assignments that already violate the linear-forest condition. Such a violation can never be repaired by coloring more edges, so pruning is sound. If a complete assignment is found, k colors suffice; if the search exhausts without one, no assignment with k colors exists. The first successful k is therefore minimal.",
        complexityRationale:
            "For a fixed k there are at most k^m colorings, and each edge assignment does O(1) union-find work with path compression. The space is dominated by k degree arrays and k union-find forests of n elements. Linear arboricity is NP-hard, so exponential time is expected.",
        uses: [
            "Frequency assignment where each channel must form paths",
            "Scheduling edges of a network into conflict-free route sets",
            "Lower bounds for the chromatic index of sparse graphs",
            "VLSI wire routing on non-branching tracks",
        ],
        references: [
            "J. Akiyama, G. Exoo, and F. Harary, Covering and packing in graphs III: Cyclic invariants, 1980",
            "F. Harary, Covering and packing in graphs I, Annals of the New York Academy of Sciences 175 (1970)",
            "N. Alon, The linear arboricity of graphs, Israel Journal of Mathematics 62 (1988)",
        ],
        workedExample:
            "A star with four edges needs two linear forests, since each forest can use at most two edges at the center. A triangle needs two, because one color would be a cycle rather than a path. For K5 the degree bound gives 2, but each linear forest on five vertices has at most four edges, so two forests hold at most eight of the ten edges; three forests suffice, for example three paths of lengths 4, 3, and 3.",
    },
};

export default module;
