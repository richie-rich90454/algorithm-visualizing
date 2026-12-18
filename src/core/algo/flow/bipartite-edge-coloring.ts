/**
 * bipartite-edge-coloring.ts – König Line Coloring of a Bipartite Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Colors the edges of a bipartite graph so that no two edges sharing a vertex
 * get the same color, using exactly Δ colors, where Δ is the maximum degree.
 * This is König's line coloring theorem, and the constructive proof is a
 * recoloring argument:
 *
 *   1. Take an uncolored edge u–v.
 *   2. Let a be a color free at u and b a color free at v.
 *   3. If a = b, color the edge.
 *   4. Otherwise follow the alternating a/b path starting at v, swap a and b
 *      on it, and now a is free at v as well, so color u–v with a.
 *
 * Bipartiteness is what makes step 4 safe: the alternating path can never
 * reach u and disturb the color that is free there.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · (V + E)) – one alternating-path walk per edge
 *   Space: O(V + E) for colors and per-vertex color sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Left vertices sit in one column, right vertices in another.
 *   - Edge color is encoded by state and by the label c0, c1, ...
 *   - The alternating path is CYAN (path), the current edge YELLOW (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Uses exactly Δ colors, the information-theoretic minimum.
 *   - The same algorithm schedules round-robin tournaments and timetables.
 *   - General graphs may need Δ + 1 colors (Vizing's theorem).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            left?: string[];
            right?: string[];
            edges?: Array<[string, string]>;
        } | null) ?? {};
    const left = task.left ?? ["A", "B", "C"];
    const right = task.right ?? ["1", "2", "3"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "1"],
        ["A", "2"],
        ["A", "3"],
        ["B", "1"],
        ["B", "2"],
        ["B", "3"],
        ["C", "1"],
        ["C", "2"],
        ["C", "3"],
    ];

    const degree = new Map<string, number>();
    for (const v of [...left, ...right]) degree.set(v, 0);
    for (const [u, v] of edgeList) {
        degree.set(u, (degree.get(u) ?? 0) + 1);
        degree.set(v, (degree.get(v) ?? 0) + 1);
    }
    const delta = Math.max(1, ...degree.values());

    const nodes = [
        ...left.map((label) => ({
            id: `node-L-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "left" },
        })),
        ...right.map((label) => ({
            id: `node-R-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "right" },
        })),
    ];
    const colors = new Array<number>(edgeList.length).fill(-1);
    const edges = edgeList.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-L-${u}`,
        targetId: `node-R-${v}`,
        label: "c?",
        state: "idle" as EntityState,
        directed: false,
    }));
    const used = new Map<string, Set<number>>(
        [...left, ...right].map((v) => [v, new Set<number>()]),
    );
    for (const [u, v] of edgeList) {
        if (!used.has(u)) used.set(u, new Set<number>());
        if (!used.has(v)) used.set(v, new Set<number>());
    }
    const stateForColor = (color: number): EntityState => {
        const palette: EntityState[] = [
            "sorted",
            "comparing",
            "highlight",
            "pivot",
            "active",
            "visited",
        ];
        return color < 0 ? "idle" : (palette[color % palette.length] as EntityState);
    };

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState, side: "left" | "right"): void => {
        const n = byId.get(`node-${side === "left" ? "L" : "R"}-${v}`);
        if (n) n.state = s;
    };
    const other = (edgeIndex: number, vertex: string): string => {
        const [u, v] = edgeList[edgeIndex] as [string, string];
        return u === vertex ? v : u;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        edges.forEach((edge, index) => {
            edge.label = colors[index]! >= 0 ? `c${colors[index]}` : "c?";
            edge.state = stateForColor(colors[index] as number);
        });
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta,
        };
    };

    yield snap(`König edge coloring: Δ = ${delta} colors suffice for this bipartite graph.`, 0, {
        delta,
        colored: 0,
        swaps: 0,
    });
    step += 1;

    let swaps = 0;
    for (let index = 0; index < edgeList.length; index += 1) {
        const [u, v] = edgeList[index] as [string, string];
        for (const n of nodes) n.state = "unvisited";
        setN(u, "pivot", "left");
        setN(v, "pivot", "right");
        const freeU = [...Array<number>(delta).keys()].find(
            (c) => !(used.get(u) as Set<number>).has(c),
        );
        const freeV = [...Array<number>(delta).keys()].find(
            (c) => !(used.get(v) as Set<number>).has(c),
        );
        const a = freeU ?? 0;
        const b = freeV ?? 0;

        yield snap(
            `Edge ${index} (${u}–${v}): free colors a = ${a} at ${u}, b = ${b} at ${v}.`,
            1,
            { delta, colored: index, swaps },
        );
        step += 1;

        if (a === b) {
            yield snap(`Both endpoints share free color ${a}; no recoloring needed.`, 1, {
                delta,
                colored: index,
                swaps,
            });
            step += 1;
        } else {
            yield snap(
                `Free colors differ (${a} vs ${b}); follow the alternating path from ${v}.`,
                2,
                { delta, colored: index, swaps },
            );
            step += 1;

            const pathEdges: number[] = [];
            const pathVertices: string[] = [v];
            let current = v;
            let want = a;
            for (;;) {
                const next = edgeList.findIndex(
                    ([x, y], e) =>
                        colors[e] === want &&
                        !pathEdges.includes(e) &&
                        (x === current || y === current),
                );
                if (next < 0) break;
                pathEdges.push(next);
                current = other(next, current);
                pathVertices.push(current);
                want = want === a ? b : a;
            }
            for (const e of pathEdges) edges[e]!.state = "path";
            pathVertices.forEach((vertex, i) =>
                setN(vertex, "path", i % 2 === 0 ? "right" : "left"),
            );
            yield snap(`Alternating ${a}/${b} path: ${pathVertices.join(" → ")}.`, 2, {
                delta,
                colored: index,
                swaps,
            });
            step += 1;

            for (const e of pathEdges) {
                const old = colors[e] as number;
                const nextColor = old === a ? b : a;
                const [x, y] = edgeList[e] as [string, string];
                (used.get(x) as Set<number>).delete(old);
                (used.get(y) as Set<number>).delete(old);
                (used.get(x) as Set<number>).add(nextColor);
                (used.get(y) as Set<number>).add(nextColor);
                colors[e] = nextColor;
            }
            swaps += 1;
            yield snap(`Swapped ${a} and ${b} along the path; ${a} is now free at ${v}.`, 3, {
                delta,
                colored: index,
                swaps,
            });
            step += 1;
        }

        colors[index] = a;
        (used.get(u) as Set<number>).add(a);
        (used.get(v) as Set<number>).add(a);
        edges[index]!.state = stateForColor(a);
        yield snap(`Colored ${u}–${v} with ${a}.`, 4, { delta, colored: index + 1, swaps });
        step += 1;
    }

    yield snap("Every edge is colored; no two edges at a vertex share a color.", 5, {
        delta,
        colored: edgeList.length,
        swaps,
    });
    step += 1;
    yield snap(
        `Done: a proper edge coloring with ${delta} colors and ${swaps} recoloring swap(s).`,
        5,
        { delta, colored: edgeList.length, swaps },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a bipartite graph the maximum degree Δ is also the number of colors needed. Color edges one at a time. When the two endpoints offer different free colors, flip colors along the alternating path that starts at one endpoint; bipartiteness keeps that path away from the other endpoint, so the flip frees a common color.",
        invariants: [
            "Colored edges never share a color at a common vertex.",
            "Each alternating component is a path, not a cycle, in a bipartite graph.",
            "No edge is ever recolored to collide at a vertex.",
        ],
        correctness:
            "At each step a color is free at both endpoints after the swap, so the new edge is colored legally. The alternating path cannot reach u because u has no edge of the starting color, and bipartiteness forces the last edge into u to have exactly that color. Once every edge is colored the coloring is proper, and Δ colors are required by the vertex of maximum degree, so it is optimal.",
        complexityRationale:
            "There are E edges, and each alternating-path search scans at most E edges and V vertices, giving O(E · (V + E)) time. Colors and color sets use O(V + E) space.",
        uses: [
            "Timetabling exams or sports rounds",
            "Scheduling matchings in a bipartite exchange",
            "Frequency assignment on bipartite interference graphs",
        ],
        references: [
            "König, Über Graphen und ihre Anwendung auf Determinantentheorie und Mengenlehre (1916)",
            "Bondy and Murty, Graph Theory with Applications, edge coloring chapter",
        ],
        workedExample:
            "For K3,3 the first six edges can often be colored greedily, but the seventh may find color 0 free on its left endpoint and color 1 free on its right endpoint. Swapping 0 and 1 along the alternating path from the right endpoint frees color 0 there, and the edge is colored 0. All nine edges end with three colors, matching Δ = 3.",
    },
    id: "bipartite-edge-coloring",
    name: "Bipartite Edge Coloring",
    category: "flow",
    complexity: { time: "O(E·(V + E))", space: "O(V + E)" },
    defaultInput: {
        left: ["A", "B", "C"],
        right: ["1", "2", "3"],
        edges: [
            ["A", "1"],
            ["A", "2"],
            ["A", "3"],
            ["B", "1"],
            ["B", "2"],
            ["B", "3"],
            ["C", "1"],
            ["C", "2"],
            ["C", "3"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "for each edge (u, v) in order",
        "c1 ← a color free at u, c2 ← a color free at v; if c1 = c2 color and continue",
        "build the alternating c1/c2 path starting at v",
        "swap c1 and c2 along that path",
        "color (u, v) with c1, now free at both ends",
        "done: a proper coloring with Δ colors",
    ],
};

export default module;
