/**
 * b-coloring.ts – b-Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A b-coloring is a proper coloring in which every color class contains a
 * b-vertex: a vertex adjacent to at least one vertex of every other color.
 * The largest number of colors in a b-coloring is the b-chromatic number.
 * It sits between the chromatic number and the clique number, and it matters
 * because a color class without a b-vertex can often be eliminated, which is
 * the idea behind the classic b-coloring heuristics.
 *
 * The search here is exact for small graphs: try k colors from V down to 1,
 * enumerate proper colorings in canonical order, and stop at the first k for
 * which every color has a b-vertex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B_V * (V + E)) – Bell-number many colorings in the worst case
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each color gets its own node state, so equal colors look equal.
 *   - The current vertex is YELLOW (comparing) while it is assigned.
 *   - A witness b-coloring is GREEN (sorted) when found.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every b-coloring is a proper coloring, so the b-chromatic number is at
 *     least the chromatic number.
 *   - A b-vertex of color c sees all other k - 1 colors among its neighbors,
 *     so it needs degree at least k - 1.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const COLOR_STATES: EntityState[] = [
    "sorted",
    "visited",
    "comparing",
    "highlight",
    "pivot",
    "path",
    "active",
    "swapped",
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "E"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "E"],
        E: ["D", "A"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const neighbors = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    for (const edge of edges) {
        const from = edge.sourceId.replace("node-", "");
        const to = edge.targetId.replace("node-", "");
        neighbors.get(from)?.add(to);
        neighbors.get(to)?.add(from);
    }

    const color = new Map<string, number>();

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const v of vertices) {
            const c = color.get(v);
            const node = byId.get(`node-${v}`);
            if (node)
                node.state = c === undefined ? "unvisited" : COLOR_STATES[c % COLOR_STATES.length];
        }
        const used = color.size > 0 ? Math.max(...color.values()) + 1 : 0;
        for (const e of edges) {
            const from = e.sourceId.replace("node-", "");
            const to = e.targetId.replace("node-", "");
            const a = color.get(from);
            const b = color.get(to);
            e.state = a === undefined || b === undefined ? "idle" : a === b ? "error" : "active";
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                colored: color.size,
                colorsUsed: used,
                coloring: vertices.map((v) => color.get(v) ?? -1).join(","),
                ...extra,
            },
        };
    };

    let best = 0;
    let witness: number[] = [];
    let stop = false;

    // shortcut: the exact search enumerates Bell(V) colorings.
    if (n > 12) {
        yield snap(`Input has ${n} vertices; the exact search is capped at 12.`, 0, {
            bChromatic: "undecided",
            capped: true,
        });
        return;
    }

    for (let k = n; k >= 1 && !stop; k -= 1) {
        color.clear();
        yield snap(`Try to build a b-coloring with ${k} colors.`, 0, { target: k });
        step += 1;

        function* search(index: number, used: number): Generator<VisualFrame, boolean, unknown> {
            if (used > k) return false;
            if (index === n) {
                if (used !== k) return false;
                yield snap(
                    `Complete ${k}-coloring: ${vertices.map((v) => color.get(v)).join(",")}.`,
                    3,
                    {
                        target: k,
                    },
                );
                step += 1;
                const bVertices: string[] = [];
                for (let c = 0; c < k; c += 1) {
                    let found = "";
                    for (const v of vertices) {
                        if (color.get(v) !== c) continue;
                        const seen = new Set<number>();
                        for (const w of neighbors.get(v) ?? []) {
                            const cw = color.get(w);
                            if (cw !== undefined && cw !== c) seen.add(cw);
                        }
                        if (seen.size === k - 1) {
                            found = v;
                            break;
                        }
                    }
                    if (found === "") return false;
                    bVertices.push(`${c}:${found}`);
                }
                yield snap(`Every color has a b-vertex (${bVertices.join(", ")}).`, 4, {
                    target: k,
                    bVertices: bVertices.join(","),
                });
                step += 1;
                yield snap(`Keep this ${k}-coloring as the best b-coloring so far.`, 5, {
                    target: k,
                });
                step += 1;
                best = k;
                witness = vertices.map((v) => color.get(v) as number);
                return true;
            }

            const v = vertices[index] as string;
            for (let c = 0; c <= Math.min(used, k - 1); c += 1) {
                let proper = true;
                for (const w of neighbors.get(v) ?? []) {
                    if (color.get(w) === c) proper = false;
                }
                if (!proper) {
                    const node = byId.get(`node-${v}`);
                    if (node) node.state = "error";
                    yield snap(`${v} cannot take color ${c}: a neighbor already has it.`, 2, {
                        target: k,
                    });
                    step += 1;
                    continue;
                }
                color.set(v, c);
                yield snap(`Give ${v} color ${c}.`, 1, { target: k });
                step += 1;
                if (yield* search(index + 1, Math.max(used, c + 1))) return true;
                color.delete(v);
            }
            return false;
        }

        const ok = yield* search(0, 0);
        if (ok) {
            yield snap(`k = ${k} works; no larger color count can beat it.`, 6, { target: k });
            step += 1;
            stop = true;
        }
    }

    color.clear();
    vertices.forEach((v, i) => color.set(v, witness[i] ?? 0));
    for (const v of vertices) {
        const node = byId.get(`node-${v}`);
        if (node)
            node.state =
                best > 0 ? COLOR_STATES[(color.get(v) ?? 0) % COLOR_STATES.length] : "unvisited";
    }
    yield snap(
        best > 0
            ? `b-chromatic number = ${best}, witnessed by ${witness.join(",")}.`
            : "No b-coloring was found.",
        7,
        { bChromatic: best },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Proper colorings only forbid equal colors on an edge. A b-coloring adds a global demand: each color must have a champion vertex that touches every other color. If a color has no champion, that color is useless for proving a large color count, so the b-chromatic number measures how many colors can all be justified at once.",
        invariants: [
            "Every partial coloring is proper: adjacent vertices never share a color.",
            "Colors are opened in order, so a coloring with k colors uses exactly the labels 0 through k - 1.",
            "A color is accepted only after one of its vertices sees all other colors among its neighbors.",
        ],
        correctness:
            "The search enumerates every proper coloring with exactly k colors up to renaming, because a new color is opened only when the next label is needed. For each complete coloring it checks the b-property directly. Descending from k = V, the first success is the largest possible k, so the reported value is the b-chromatic number and the stored coloring is a witness.",
        complexityRationale:
            "The number of set partitions of V vertices is the Bell number B_V. Each complete coloring costs O(V + E) to validate, so the worst case is O(B_V * (V + E)). The color map and one frame's entities use O(V + E) space.",
        uses: [
            "Bound analysis for graph coloring heuristics",
            "Frequency assignment where every channel needs a distinct witness",
            "Studying the gap between chromatic number and clique number",
        ],
        references: [
            "Irving and Manlove, The b-chromatic number of a graph, Discrete Applied Mathematics, 1999",
            "Kratochvíl, Proximity coloring: a survey, 2004",
        ],
        workedExample:
            "On a 5-cycle, three colors suffice: color the cycle 0,1,0,2,1. Vertex 3 (color 0) sees colors 1 and 2, vertex 5 (color 1) sees 0 and 2, and vertex 4 (color 2) sees 0 and 1. Four colors cannot work because no vertex has degree 3 to see all other colors.",
    },
    id: "b-coloring",
    name: "b-Coloring",
    category: "graph",
    complexity: { time: "O(B_V * (V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "try color counts k from V down to 1",
        "color the vertices one at a time, opening a new color only when needed",
        "reject an edge whose endpoints share a color",
        "when all vertices are colored with exactly k colors, test the b-property",
        "for each color, look for a vertex adjacent to every other color",
        "if every color has such a b-vertex, keep this coloring",
        "stop at the first k that succeeds",
        "done: report the b-chromatic number and a witness coloring",
    ],
};

export default module;
