/**
 * acyclic-edge-coloring.ts - Acyclic Edge Coloring by Exact Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A proper edge coloring gives every edge a color so that edges sharing an
 * endpoint differ. It is *acyclic* when, in addition, no cycle is bichromatic:
 * for every pair of colors, the subgraph formed by the edges of those two
 * colors is a forest. The acyclic edge chromatic number is the fewest colors
 * that admit such a coloring. This module finds it exactly for a small graph
 * by backtracking over the edges, testing k = maximum degree upward, and
 * rejecting a color as soon as it repeats at an endpoint or closes a two-color
 * cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * (V + E)) in the worst case (exact search)
 *   Space: O(V + E) for the graph and one coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge under consideration is YELLOW (active).
 *   - Edges already colored are GREEN (sorted).
 *   - Endpoints of the current edge are YELLOW (comparing) nodes.
 *   - Vertices touched by a colored edge are BLUE (visited).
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
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
};

interface Pair {
    u: string;
    v: string;
    key: string;
}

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

function compare(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);

    const pairs: Pair[] = [];
    for (const u of labels) {
        for (const v of adjacency[u] ?? []) {
            if (compare(u, v) < 0) pairs.push({ u, v, key: `${u}-${v}` });
        }
    }
    pairs.sort((a, b) => compare(a.key, b.key));

    const edgeCount = pairs.length;
    const degree = new Map(labels.map((label) => [label, 0]));
    for (const pair of pairs) {
        degree.set(pair.u, (degree.get(pair.u) ?? 0) + 1);
        degree.set(pair.v, (degree.get(pair.v) ?? 0) + 1);
    }
    const lowerBound = Math.max(0, ...degree.values());

    const colors = new Array<number>(edgeCount).fill(0);
    let best: number[] | null = null;
    let bestK = 0;
    let cursor = -1;
    let attempts = 0;
    let rejections = 0;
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
    const edges: VisualEdge[] = pairs.map((pair) => ({
        id: `edge-${pair.key}`,
        sourceId: `node-${pair.u}`,
        targetId: `node-${pair.v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const colorsText = (): string =>
        pairs
            .map((pair, index) => (colors[index] > 0 ? `${pair.key}:${colors[index]}` : ""))
            .filter(Boolean)
            .join(",");

    const snapshot = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const incident = new Set<string>();
        pairs.forEach((pair, index) => {
            if (colors[index] > 0) {
                incident.add(pair.u);
                incident.add(pair.v);
            }
        });
        const current = cursor >= 0 ? pairs[cursor] : undefined;
        const nodeState = (label: string): EntityState => {
            if (current && (label === current.u || label === current.v)) return "comparing";
            return incident.has(label) ? "visited" : "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node, state: nodeState(node.label) })),
            edges: edges.map((edge, index) => ({
                ...edge,
                state: index === cursor ? "active" : colors[index] > 0 ? "sorted" : "idle",
                label: colors[index] > 0 ? String(colors[index]) : "",
            })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                k: bestK,
                attempts,
                rejections,
                colorCount: colors.filter((color) => color > 0).length,
                colors: colorsText(),
                ...extra,
            },
        };
    };

    function shareEndpoint(a: number, b: number): boolean {
        const first = pairs[a] as Pair;
        const second = pairs[b] as Pair;
        return (
            first.u === second.u ||
            first.u === second.v ||
            first.v === second.u ||
            first.v === second.v
        );
    }

    function closesTwoColorCycle(index: number, color: number, limit: number): boolean {
        for (let other = 1; other <= limit; other += 1) {
            if (other === color) continue;
            const parent = new Map<string, string>(labels.map((label) => [label, label]));
            const find = (x: string): string => {
                let root = x;
                while (parent.get(root) !== root) root = parent.get(root) as string;
                while (parent.get(x) !== root) {
                    const next = parent.get(x) as string;
                    parent.set(x, root);
                    x = next;
                }
                return root;
            };
            const union = (a: string, b: string): boolean => {
                const ra = find(a);
                const rb = find(b);
                if (ra === rb) return false;
                parent.set(ra, rb);
                return true;
            };
            let used = false;
            for (let edge = 0; edge < index; edge += 1) {
                const value = colors[edge];
                if (value !== color && value !== other) continue;
                used = true;
                const pair = pairs[edge] as Pair;
                if (!union(pair.u, pair.v)) return true;
            }
            if (used) {
                const tentative = pairs[index] as Pair;
                if (!union(tentative.u, tentative.v)) return true;
            }
        }
        return false;
    }

    function* search(index: number, limit: number): Generator<VisualFrame, boolean, unknown> {
        if (index === edgeCount) return true;
        cursor = index;
        const pair = pairs[index] as Pair;
        for (let color = 1; color <= limit; color += 1) {
            attempts += 1;
            let proper = true;
            for (let edge = 0; edge < index; edge += 1) {
                if (colors[edge] === color && shareEndpoint(edge, index)) {
                    proper = false;
                    break;
                }
            }
            if (!proper) {
                rejections += 1;
                yield snapshot(
                    `Color ${color} on ${pair.key} repeats at an endpoint, so reject it.`,
                    4,
                );
                continue;
            }
            if (closesTwoColorCycle(index, color, limit)) {
                rejections += 1;
                yield snapshot(
                    `Color ${color} on ${pair.key} closes a two-color cycle, so reject it.`,
                    4,
                );
                continue;
            }
            colors[index] = color;
            yield snapshot(`Try color ${color} on ${pair.key}.`, 3);
            if (yield* search(index + 1, limit)) return true;
            colors[index] = 0;
            yield snapshot(`Backtrack: undo color ${color} on ${pair.key}.`, 3);
        }
        cursor = -1;
        return false;
    }

    yield snapshot("Read the graph and compute its maximum degree as a lower bound.", 0, {
        vertices: labels.length,
        edges: edgeCount,
        lowerBound,
    });

    // shortcut: exact backtracking over colors is exponential in the edges.
    if (edgeCount > 12) {
        yield snapshot(
            `Input has ${edgeCount} edges; the exact search is capped at 12, so no acyclic edge chromatic number is computed.`,
            0,
            { lowerBound, optimal: false, undecided: true },
        );
        return;
    }

    for (let k = lowerBound; k <= edgeCount; k += 1) {
        colors.fill(0);
        cursor = -1;
        yield snapshot(`Try k = ${k} colors.`, 1, { trying: k, lowerBound });
        yield snapshot(`Clear the coloring and start the backtracking search for k = ${k}.`, 2, {
            trying: k,
        });
        if (yield* search(0, k)) {
            best = colors.slice();
            bestK = k;
            yield snapshot(
                `All ${edgeCount} edges are colored with k = ${k}; this is optimal.`,
                5,
                {
                    trying: k,
                    optimal: true,
                },
            );
            break;
        }
        yield snapshot(`No acyclic edge coloring with k = ${k} colors; increase k.`, 1, {
            trying: k,
        });
    }

    if (best) {
        for (let index = 0; index < edgeCount; index += 1) colors[index] = best[index] as number;
    }
    cursor = -1;
    yield snapshot(`Done: acyclic edge coloring with ${bestK} color(s): ${colorsText()}.`, 6, {
        optimal: true,
    });
}

const module: AlgorithmModule = {
    id: "acyclic-edge-coloring",
    name: "Acyclic Edge Coloring",
    category: "graph",
    complexity: { time: "O(2^E · (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read G and set lower = maximum degree",
        "for k = lower, lower + 1, ...:",
        "  clear the coloring and start a backtracking search",
        "  try a color on the next uncolored edge",
        "  reject it if it repeats at an endpoint or closes a two-color cycle",
        "  if all edges are colored, k is optimal: stop",
        "done: an acyclic edge coloring with the fewest colors",
    ],
    education: {
        intuition:
            "A proper edge coloring already separates edges that touch. Acyclic edge coloring asks for more: shrink the graph to any two colors and what remains must be a forest, so no even alternating cycle can survive. The search colors one edge at a time, keeps only proper colors, and throws away any color that would close such a two-color cycle. Testing the colors in increasing order and stopping at the first color count that works yields the exact minimum for a small graph.",
        invariants: [
            "Every colored edge differs in color from each edge that shares an endpoint with it.",
            "For every pair of colors, the edges carrying those colors form a forest.",
            "Edges are colored in a fixed order, so the first complete coloring for a given k is deterministic.",
        ],
        correctness:
            "The search only assigns a color after checking properness and after confirming that no pair of colors creates a cycle, so every complete assignment is a valid acyclic edge coloring. Trying k from the maximum degree upward and returning the first success means no smaller k can work: the search for each smaller k was exhausted. A fresh color is always available, so the loop reaches a solution no later than k equal to the edge count.",
        complexityRationale:
            "The exact search may try every color for every edge, which is exponential in the number of edges. Each trial checks at most E earlier edges for properness and runs a union-find over the labels for every color pair, so a single node costs O(Δ · (V + E)) and the whole run is bounded by O(2^E · (V + E)). Storing the graph, the coloring, and the union-find arrays takes O(V + E) space.",
        uses: [
            "Scheduling where no two resource conflicts may alternate around a cycle",
            "Frequency assignment with interference constraints on links",
            "Teaching the difference between proper and acyclic colorings",
        ],
        references: [
            "Alon, McDiarmid, and Reed, Acyclic Coloring of Graphs, Random Structures and Algorithms, 1991",
            "Fiamcik, The Acyclic Chromatic Class of a Graph, Math. Slovaca, 1978",
            "Molloy and Reed, Graph Colouring and the Probabilistic Method, Springer, 2002",
        ],
        workedExample:
            "On K4 every vertex has degree three and three colors give a 1-factorization. Any two of those matchings form a 4-cycle, so three colors fail the acyclicity check. Four colors also fail after the exhaustive search, while five colors succeed, for example AB=1, AC=2, AD=3, BC=3, BD=4, CD=5. The acyclic edge chromatic number of K4 is therefore 5.",
    },
};

export default module;
