/**
 * achromatic-number.ts – Achromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A complete coloring is a proper coloring in which every pair of colors
 * appears together on at least one edge. The achromatic number is the largest
 * number of colors in a complete coloring. Unlike the chromatic number, which
 * minimizes colors, the achromatic number maximizes them while still forcing
 * each color pair to "meet" on an edge. This module searches k downward from n,
 * assigning colors by backtracking with the standard canonical rule (a vertex
 * may reuse an existing color or open exactly the next new one), and stops at
 * the first k that admits a complete proper coloring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(Bell(V) · (V + E)) – one branch per canonical coloring
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are GREEN (sorted) and show their color in the label.
 *   - A conflicting edge turns RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The achromatic number is at least the chromatic number and at most n.
 *   - A complete graph has achromatic number n, one color per vertex.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C"],
};

const MAX_VERTICES = 12;
const MAX_FRAMES = 900;

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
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
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    let step = 0;
    let emitted = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const adjMask = new Array<number>(n).fill(0);
    for (let u = 0; u < n; u += 1) {
        for (const v of adjacency[labels[u]]) adjMask[u] |= 1 << (index.get(v) as number);
    }

    const colors = new Array<number>(n).fill(-1);
    const paint = (current: number): void => {
        for (let v = 0; v < n; v += 1) {
            nodes[v].label = colors[v] >= 0 ? `${labels[v]}:${colors[v]}` : labels[v];
            nodes[v].state = v === current ? "comparing" : colors[v] >= 0 ? "sorted" : "unvisited";
        }
        for (const edge of edges) {
            const source = labels.indexOf((edge.sourceId as string).replace("node-", ""));
            const target = labels.indexOf((edge.targetId as string).replace("node-", ""));
            edge.state =
                colors[source] >= 0 && colors[source] === colors[target] ? "swapped" : "idle";
        }
    };

    if (n === 0) {
        yield snap("Empty graph – achromatic number 0.", 7, { achromaticNumber: 0 });
        return;
    }
    if (n > MAX_VERTICES) {
        yield snap(`Input has ${n} vertices; the exact search is capped at ${MAX_VERTICES}.`, 0);
        return;
    }

    const canEmit = (): boolean => emitted < MAX_FRAMES;

    const isComplete = (used: number): boolean => {
        const seen = new Set<number>();
        for (let u = 0; u < n; u += 1) {
            let mask = adjMask[u];
            while (mask !== 0) {
                const v = 31 - Math.clz32(mask & -mask);
                mask &= mask - 1;
                if (u < v && colors[u] >= 0 && colors[v] >= 0) {
                    const a = Math.min(colors[u], colors[v]);
                    const b = Math.max(colors[u], colors[v]);
                    seen.add(a * n + b);
                }
            }
        }
        for (let a = 0; a < used; a += 1) {
            for (let b = a + 1; b < used; b += 1) if (!seen.has(a * n + b)) return false;
        }
        return true;
    };

    const search = (k: number): Generator<VisualFrame, boolean, unknown> => {
        function* dfs(i: number, used: number): Generator<VisualFrame, boolean, unknown> {
            if (i === n) {
                paint(-1);
                if (canEmit()) {
                    yield snap(
                        `Full coloring with ${used} color(s); complete? ${used === k && isComplete(used)}.`,
                        4,
                        { colors: used },
                    );
                    step += 1;
                    emitted += 1;
                }
                return used === k && isComplete(used);
            }
            if (used + (n - i) < k) return false;
            for (let c = 0; c <= Math.min(used, k - 1); c += 1) {
                let proper = true;
                for (let u = 0; u < i; u += 1) {
                    if (colors[u] === c && ((adjMask[u] >> i) & 1) === 1) {
                        proper = false;
                        break;
                    }
                }
                if (!proper) {
                    if (canEmit()) {
                        colors[i] = c;
                        paint(i);
                        yield snap(
                            `Reject color ${c} on ${labels[i]}: an earlier neighbor already has it.`,
                            3,
                            { vertex: labels[i], color: c },
                        );
                        step += 1;
                        emitted += 1;
                        colors[i] = -1;
                    }
                    continue;
                }
                colors[i] = c;
                if (canEmit()) {
                    paint(i);
                    yield snap(
                        `Color ${labels[i]} with ${c} (${c === used ? "new color" : "existing color"}).`,
                        2,
                        { vertex: labels[i], color: c, colors: c === used ? used + 1 : used },
                    );
                    step += 1;
                    emitted += 1;
                }
                const solved = yield* dfs(i + 1, c === used ? used + 1 : used);
                if (solved) return true;
                colors[i] = -1;
                if (canEmit()) {
                    paint(-1);
                    yield snap(`Backtrack from ${labels[i]} and try another color.`, 6, {
                        vertex: labels[i],
                    });
                    step += 1;
                    emitted += 1;
                }
            }
            return false;
        }
        return dfs(0, 0);
    };

    paint(-1);
    yield snap("Search for the largest complete proper coloring.", 0, {});
    step += 1;

    let best = 1;
    for (let k = n; k >= 1; k -= 1) {
        paint(-1);
        yield snap(`Try k = ${k} colors.`, 1, { k });
        step += 1;
        const solved = yield* search(k);
        if (solved) {
            best = k;
            for (let v = 0; v < n; v += 1) nodes[v].state = "sorted";
            yield snap(`k = ${k} admits a complete proper coloring.`, 5, { achromaticNumber: k });
            step += 1;
            break;
        }
    }

    for (let v = 0; v < n; v += 1) nodes[v].state = "sorted";
    yield snap(`Achromatic number = ${best}.`, 7, { achromaticNumber: best });
}

const module: AlgorithmModule = {
    id: "achromatic-number",
    name: "Achromatic Number",
    category: "graph",
    complexity: { time: "O(Bell(V) · (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "try k from n down to 1",
        "assign colors to vertices, one vertex at a time",
        "give a vertex an existing color or open one new color",
        "reject the assignment if two adjacent vertices share a color",
        "at a full coloring, require every pair of colors on some edge",
        "if the coloring is complete, k is the achromatic number",
        "otherwise backtrack and try another assignment",
        "done: the largest k with a complete proper coloring",
    ],
    education: {
        intuition:
            "Proper coloring forbids equal colors on an edge; a complete coloring adds the opposite pressure, insisting that every pair of colors actually meets on an edge. Pushing the number of colors up makes both demands harder at once, so the maximum sits strictly between the chromatic number and n. Canonical color assignment removes the symmetry of renaming colors and keeps the search to one branch per set partition.",
        invariants: [
            "Every assigned color is proper with respect to earlier vertices.",
            "Colors appear in order 0, 1, 2, ... with no gaps, up to the current vertex.",
            "A leaf is accepted only when exactly k colors are used and all pairs meet.",
        ],
        correctness:
            "Any proper coloring can be renamed so that colors appear in first-use order, so the canonical search visits at least one representative of every complete proper k-coloring. The proper check rejects exactly the assignments that violate an edge, and the leaf test accepts exactly complete colorings with k colors. Trying k from n downward returns the largest feasible k, which is the achromatic number by definition.",
        complexityRationale:
            "The canonical assignments with at most k colors correspond to set partitions of the vertices, at most Bell(V) of them, and each full coloring is checked in O(V + E) for completeness. Pruning by remaining vertices and by the k bound removes whole subtrees, and the recursion uses O(V + E) space for colors and adjacency.",
        uses: [
            "Measuring how many classes a partition can distinguish",
            "Worst-case analysis of hashing and perfect hashing schemes",
            "Designing test suites where every pair of categories must interact",
        ],
        references: [
            "Harary and Hedetniemi, The achromatic number of a graph (1970)",
            "Hughes and MacGillivray, The achromatic number of graphs (2002)",
            "Yannakakis, Node- and edge-deletion NP-complete problems (1978)",
        ],
        workedExample:
            "On the path A-B-C-D the chromatic number is 2, but 3 colors work: A=0, B=1, C=2, D=0. The classes are {A,D}, {B}, {C}; every pair 0-1, 1-2, 0-2 meets on an edge. Four colors would need six color pairs but the path has only three edges, so the achromatic number is 3.",
    },
};

export default module;
