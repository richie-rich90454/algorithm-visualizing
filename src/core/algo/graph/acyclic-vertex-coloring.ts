/**
 * acyclic-vertex-coloring.ts - Acyclic Vertex Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A proper coloring only forbids equal colors on adjacent vertices. An acyclic
 * coloring is stricter: for every pair of colors, the subgraph induced by the
 * vertices carrying those two colors must be a forest, so no cycle may
 * alternate between just two colors. The acyclic chromatic number is the
 * smallest number of colors that admits such a coloring.
 *
 * The search tries k = 2, 3, ... colors. It assigns colors by backtracking and
 * prunes a branch as soon as the new vertex closes a two-colored cycle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * (V + E)) - exponential backtracking with cycle checks
 *   Space: O(V + E) for the graph, colors, and recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each color class gets its own node state from the palette.
 *   - The vertex being colored flashes YELLOW (comparing).
 *   - A rejected assignment turns RED (error); accepted ones settle.
 *   - Edges inside a two-colored cycle are highlighted RED.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adj = Record<string, string[]>;

const COLOR_STATES: EntityState[] = [
    "sorted",
    "active",
    "pivot",
    "visited",
    "highlight",
    "comparing",
    "path",
];

function undirectedEdges(adjacency: Adj): Array<[string, string]> {
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of Object.keys(adjacency).sort()) {
        for (const b of [...(adjacency[a] ?? [])].sort()) {
            if (a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            out.push(a < b ? [a, b] : [b, a]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adj; maxColors?: number } | null) ?? {};
    const adjacency: Adj = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(vertices);
    const edges = undirectedEdges(adjacency);
    const visualEdges: VisualEdge[] = edges.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    const neighbors = new Map(vertices.map((v) => [v, new Set<string>()]));
    for (const [a, b] of edges) {
        neighbors.get(a)?.add(b);
        neighbors.get(b)?.add(a);
    }
    const maxColors = Math.max(
        1,
        Math.min(
            vertices.length,
            typeof task.maxColors === "number" ? Math.floor(task.maxColors) : vertices.length,
        ),
    );

    let step = 0;
    let assignments = 0;
    let backtracks = 0;
    let colorsTried = 0;
    let solvedWith = 0;
    const color = new Map<string, number>();

    const paint = (): void => {
        for (const node of nodes) {
            const c = color.get(String(node.value));
            node.state =
                c === undefined
                    ? "unvisited"
                    : (COLOR_STATES[(c - 1) % COLOR_STATES.length] ?? "sorted");
        }
        for (const edge of visualEdges) {
            const a = edge.sourceId.slice("node-".length);
            const b = edge.targetId.slice("node-".length);
            const ca = color.get(a);
            const cb = color.get(b);
            edge.state =
                ca !== undefined && cb !== undefined && ca === cb
                    ? "error"
                    : ca !== undefined && cb !== undefined
                      ? "active"
                      : "idle";
        }
    };

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        paint();
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: visualEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                colorsTried,
                assignments,
                backtracks,
                colored: color.size,
                solvedWith,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap("Start the search with one color.", 0);

    if (vertices.length === 0) {
        yield snap("Empty graph - zero colors already give an acyclic coloring.", 7, {
            acyclicChromaticNumber: 0,
        });
        return;
    }
    // shortcut: exact backtracking is exponential, so refuse oversized inputs.
    if (vertices.length > 12) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact search is capped at 12, so no acyclic chromatic number is computed.`,
            7,
            { acyclicChromaticNumber: "undecided", capped: true },
        );
        return;
    }

    const connectedWithin = (v: string, c: number, d: number, targets: string[]): boolean => {
        const allowed = (u: string): boolean => {
            const cu = color.get(u);
            return u !== v && (cu === c || cu === d);
        };
        const parent = new Map<string, string>();
        for (const u of vertices) if (allowed(u)) parent.set(u, u);
        const find = (x: string): string => {
            let r = x;
            while (parent.get(r) !== r) r = parent.get(r) as string;
            while (parent.get(x) !== r) {
                const nxt = parent.get(x) as string;
                parent.set(x, r);
                x = nxt;
            }
            return r;
        };
        const union = (a: string, b: string): void => {
            const ra = find(a);
            const rb = find(b);
            if (ra !== rb) parent.set(ra, rb);
        };
        for (const [a, b] of edges) {
            if (allowed(a) && allowed(b)) union(a, b);
        }
        for (let i = 0; i < targets.length; i += 1) {
            for (let j = i + 1; j < targets.length; j += 1) {
                if (find(targets[i] as string) === find(targets[j] as string)) return true;
            }
        }
        return false;
    };

    const closesBichromaticCycle = (v: string, c: number): boolean => {
        for (let d = 1; d <= colorsTried; d += 1) {
            if (d === c) continue;
            const targets = [...(neighbors.get(v) ?? [])].filter((u) => color.get(u) === d);
            if (targets.length >= 2 && connectedWithin(v, c, d, targets)) return true;
        }
        return false;
    };

    function* search(index: number): Generator<VisualFrame, boolean, unknown> {
        if (index === vertices.length) {
            solvedWith = colorsTried;
            yield snap(
                `All ${vertices.length} vertices colored with ${colorsTried} colors and no two-colored cycle.`,
                5,
            );
            return true;
        }
        const v = vertices[index] as string;
        for (let c = 1; c <= colorsTried; c += 1) {
            const clash = [...(neighbors.get(v) ?? [])].find((u) => color.get(u) === c);
            if (clash !== undefined) {
                yield snap(`${v}: color ${c} clashes with neighbor ${clash}.`, 2, {
                    rejected: `${v}=${c}`,
                });
                continue;
            }
            color.set(v, c);
            assignments += 1;
            if (closesBichromaticCycle(v, c)) {
                yield snap(
                    `${v}: color ${c} closes a cycle alternating colors ${c} and another color.`,
                    3,
                    {
                        rejected: `${v}=${c}`,
                    },
                );
                color.delete(v);
                backtracks += 1;
                continue;
            }
            yield snap(`${v} gets color ${c}.`, 1);
            if (yield* search(index + 1)) return true;
            color.delete(v);
            backtracks += 1;
            yield snap(`Backtrack: undo the color of ${v}.`, 4);
        }
        return false;
    }

    for (let k = 1; k <= maxColors; k += 1) {
        colorsTried = k;
        color.clear();
        if (yield* search(0)) break;
        yield snap(
            k < maxColors
                ? `${k} colors are not enough - increase to ${k + 1}.`
                : `${k} colors are not enough - no larger budget left.`,
            6,
        );
    }

    const answer = solvedWith > 0 ? solvedWith : 0;
    yield snap(
        answer > 0
            ? `Acyclic chromatic number is ${answer}: every two-color class is a forest.`
            : `No acyclic coloring found with at most ${maxColors} colors.`,
        7,
        { acyclicChromaticNumber: answer },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Color vertices so neighbors differ, then add a second rule: pick any two colors and look only at the vertices wearing them. Those vertices and their edges must form a forest. If they ever form a cycle, the coloring is rejected and the search backtracks.",
        invariants: [
            "Adjacent vertices always carry different colors.",
            "For every pair of colors, the induced subgraph is acyclic before a new vertex is added.",
            "A vertex is recolored only after its previous branch failed.",
        ],
        correctness:
            "The search enumerates colorings in increasing k and keeps only those that are proper and whose every two-color subgraph is a forest. Adding a vertex v of color c can create a two-colored cycle only if two d-colored neighbors of v are already connected in the c/d subgraph, which is exactly the test performed. Therefore every accepted coloring is acyclic, and the first k that succeeds is the acyclic chromatic number.",
        complexityRationale:
            "There are at most k^V colorings to consider. Each attempt checks the neighbors and, for each other color, unions the two-colored subgraph, costing O(V + E). That gives O(k^V * (V + E)) time and O(V + E) space for the graph, color map, and recursion.",
        uses: [
            "Graph drawing with few colors per layer",
            "Frequency assignment where two-frequency interference must stay acyclic",
            "Structural graph theory and parameterized algorithms",
        ],
        references: [
            "Grünbaum, Acyclic Colorings of Planar Graphs, 1973",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, backtracking",
        ],
        workedExample:
            "A four-cycle needs two colors just to be proper, and that two-coloring alternates around the whole cycle, so it is rejected. Three colors succeed: color three vertices with colors 1 and 2 and the last with color 3, and every two-color class becomes a path or isolated vertices, hence a forest. The acyclic chromatic number is 3.",
    },
    id: "acyclic-vertex-coloring",
    name: "Acyclic Vertex Coloring",
    category: "graph",
    complexity: { time: "O(k^V * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "A"],
        },
        maxColors: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with k = 1 color",
        "try the next color c on an uncolored vertex v",
        "reject c if a neighbor of v already has color c",
        "reject c if colors c and d already form a cycle in the two-colored subgraph",
        "recurse; on failure undo the choice and backtrack",
        "if every vertex is colored, keep this acyclic coloring",
        "otherwise increase k and restart the search",
        "done: smallest k with an acyclic coloring",
    ],
};

export default module;
