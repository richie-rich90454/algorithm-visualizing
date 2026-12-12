/**
 * graph-coloring-register-allocation.ts - Chaitin-Briggs Allocator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Register allocation as graph coloring: live ranges that overlap in time
 * interfere, so they become adjacent vertices and machine registers become
 * colors. Chaitin's simplify phase repeatedly removes a vertex with fewer than
 * k neighbors, pushing it on a stack. When every remaining vertex has degree at
 * least k, Briggs's optimistic variant still removes one: it might be spilled,
 * but coloring may later find a free color anyway. Selection pops the stack and
 * assigns the lowest color absent from already-colored neighbors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^2) with adjacency sets for V live ranges
 *   Space: O(V + E) for the interference graph and the stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Interference edges are drawn between live ranges.
 *   - The vertex being simplified or colored is highlighted.
 *   - A spilled vertex is red; a colored one is green.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Graph {
    k: number;
    edges: Array<[string, string]>;
}

const DEFAULT_GRAPH: Graph = {
    k: 3,
    edges: [
        ["a", "b"],
        ["a", "c"],
        ["a", "d"],
        ["a", "e"],
        ["b", "c"],
        ["b", "d"],
        ["c", "d"],
    ],
};

function normalize(input: unknown): Graph {
    const task = (input as { k?: unknown; edges?: unknown } | null) ?? {};
    const k = typeof task.k === "number" && task.k >= 1 ? Math.floor(task.k) : DEFAULT_GRAPH.k;
    const edges = Array.isArray(task.edges)
        ? (task.edges as unknown[])
              .filter((e): e is [string, string] => Array.isArray(e) && e.length === 2)
              .map((e) => [String(e[0]), String(e[1])] as [string, string])
              .filter(([u, v]) => u !== v)
        : DEFAULT_GRAPH.edges.map((e) => [...e] as [string, string]);
    return { k, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { k, edges } = normalize(input);
    const adj = new Map<string, Set<string>>();
    for (const [u, v] of edges) {
        if (!adj.has(u)) adj.set(u, new Set());
        if (!adj.has(v)) adj.set(v, new Set());
        adj.get(u)?.add(v);
        adj.get(v)?.add(u);
    }
    const nodes = [...adj.keys()].sort();
    const remaining = new Set(nodes);
    const stack: string[] = [];
    const potential = new Set<string>();
    const colors = new Map<string, number>();
    const spilled = new Set<string>();
    let step = 0;

    const degree = (v: string): number => [...(adj.get(v) ?? [])].filter((u) => remaining.has(u)).length;

    const frame = (
        description: string,
        line: number,
        current: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((v) => {
            let state: EntityState = "idle";
            if (v === current) state = "comparing";
            else if (spilled.has(v)) state = "error";
            else if (colors.has(v)) state = "sorted";
            else if (potential.has(v)) state = "pivot";
            else if (!remaining.has(v)) state = "unvisited";
            return {
                id: `node-${v}`,
                type: "node" as const,
                label: colors.has(v) ? `${v}:r${colors.get(v)}` : v,
                value: colors.get(v) ?? -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { degree: degree(v), removed: !remaining.has(v) },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: colors.has(u) && colors.has(v) ? "idle" : "unvisited",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k,
                stack: [...stack],
                colors: [...colors.entries()].sort().map(([v, c]) => `${v}=${c}`),
                spilled: [...spilled].sort(),
                ...extra,
            },
        };
    };

    yield frame(`Interference graph with ${nodes.length} live ranges and ${k} registers.`, 0, "");

    while (remaining.size > 0) {
        const ordered = [...remaining].sort();
        let pick: string | null = null;
        for (const v of ordered) {
            if (degree(v) < k) {
                pick = v;
                break;
            }
        }
        const optimistic = pick === null;
        if (pick === null) {
            let bestDegree = -1;
            for (const v of ordered) {
                const d = degree(v);
                if (d > bestDegree) {
                    bestDegree = d;
                    pick = v;
                }
            }
        }
        const chosen = pick as string;
        if (optimistic) potential.add(chosen);
        remaining.delete(chosen);
        stack.push(chosen);
        yield frame(
            optimistic
                ? `Every vertex has degree at least ${k}; optimistically remove ${chosen} as a possible spill.`
                : `Push ${chosen} (degree ${degree(chosen)} < ${k}) and remove it.`,
            optimistic ? 2 : 1,
            chosen,
        );
    }

    yield frame("Simplification is complete; every vertex sits on the stack.", 3, "");

    while (stack.length > 0) {
        const v = stack.pop() as string;
        yield frame(`Pop ${v} for coloring.`, 4, v);
        const used = new Set<number>();
        for (const neighbor of adj.get(v) ?? []) {
            const color = colors.get(neighbor);
            if (color !== undefined) used.add(color);
        }
        let color = -1;
        for (let c = 0; c < k; c += 1) {
            if (!used.has(c)) {
                color = c;
                break;
            }
        }
        if (color >= 0) {
            colors.set(v, color);
            yield frame(`Assign register ${color} to ${v}; its neighbors use {${[...used].sort((a, b) => a - b).join(",")}}.`, 5, v);
        } else {
            spilled.add(v);
            yield frame(`All ${k} registers are taken around ${v}; mark it for spilling.`, 6, v);
        }
    }

    yield frame("Selection is complete.", 7, "");
    yield frame(
        spilled.size > 0
            ? `Insert spill code for ${[...spilled].sort().join(", ")} and rerun the allocator.`
            : "No spills are needed; the coloring is valid as is.",
        8,
        "",
    );
    yield frame("Done: report the register assignment and the spilled live ranges.", 9, "", {
        registers: colors.size,
        spillCount: spilled.size,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two variables that are live at the same time cannot share a register, which is exactly an edge in an interference graph. Coloring that graph with k colors assigns k registers. Removing low-degree vertices first is safe because a vertex with fewer than k neighbors always has a free color when it is put back.",
        invariants: [
            "Adjacent vertices never receive the same color.",
            "A vertex pushed when its degree was below k can always be colored later.",
            "Optimistic removals may still be colored, so a potential spill is not a real spill.",
            "The stack contains every vertex exactly once after simplification.",
        ],
        correctness:
            "During simplification each removed vertex has at most k-1 remaining neighbors, so at most k-1 colors are blocked when it is selected, leaving one free. Optimistic removal breaks that guarantee but only for vertices already marked as spills; if a color is nonetheless available they are saved. Selection assigns a color distinct from all colored neighbors, so the final assignment satisfies every interference edge, and vertices without a color are correctly spilled.",
        complexityRationale:
            "Computing a vertex degree scans its adjacency set, and the simplify loop may scan all remaining vertices for each removal, giving O(V^2) set work in the worst case. The graph, stack, and color map each use O(V + E) space.",
        uses: [
            "Register allocation in production compilers",
            "Channel assignment in wireless networks",
            "Timetable and resource scheduling with conflicts",
        ],
        references: [
            "G. Chaitin et al., \"Register Allocation via Coloring\", Computer Languages 1981",
            "P. Briggs, K. Cooper, K. Kennedy, L. Torczon, \"Coloring Heuristics for Register Allocation\", PLDI 1989",
        ],
        workedExample:
            "Four live ranges a, b, c, d that all interfere form a clique and need four registers. With k = 3 one must spill: simplify removes the clique optimistically, selection colors three of them 0, 1, 2, and the fourth finds every color taken, so it is spilled and its uses get reload code.",
    },
    id: "graph-coloring-register-allocation",
    name: "Graph-Coloring Register Allocation (Chaitin-Briggs)",
    category: "compilers",
    complexity: { time: "O(V^2)", space: "O(V + E)" },
    defaultInput: DEFAULT_GRAPH,
    visualType: "graph",
    run,
    pseudocode: [
        "build the interference graph from live ranges",
        "push a node with fewer than k neighbors and remove it",
        "if none exists, choose a node to spill and remove it",
        "repeat simplification until the graph is empty",
        "pop a node from the stack",
        "assign the lowest color not used by its colored neighbors",
        "if every color is taken, mark the node for spilling",
        "repeat selection until the stack is empty",
        "rewrite the program inserting spills for marked nodes",
        "done: report the coloring and spills",
    ],
};

export default module;
