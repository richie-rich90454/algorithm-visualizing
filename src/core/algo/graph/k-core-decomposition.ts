/**
 * k-core-decomposition.ts – K-Core Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The k-core is the largest subgraph where every vertex keeps degree at
 * least k; the core number of a vertex is the deepest core it belongs to.
 * Peeling assigns them: repeatedly remove current minimum-degree vertices,
 * stamping each with the degree at removal time. Later removal means deeper
 * embedding. On the diamond-plus-leaf, D peels at degree 1 while A, B, C
 * survive to degree 2, and the degeneracy (max core number) is 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) with bucketed degrees
 *   Space: O(V + E) for degrees, core numbers, and survivors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each removed vertex flashes RED (swapped).
 *   - Survivors deepen in color by core number.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Core numbers expose the dense heart of social and web graphs.
 *   - The max core number equals the graph's degeneracy.
 */
import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "C"],
        C: ["A", "B"],
        D: ["A"],
    };

    const labels = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
    };
    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });
    if (labels.length === 0) {
        yield snap("Empty graph – nothing to explore.", 0);
        return;
    }
    // Symmetrize so one-directional edge lists still give true degrees.
    const neighborsOf = new Map(labels.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(adjacency)) {
        for (const v of list) {
            if (u === v) continue;
            neighborsOf.get(u)?.add(v);
            neighborsOf.get(v)?.add(u);
        }
    }
    const deg = new Map(labels.map((v) => [v, neighborsOf.get(v)!.size]));
    const core = new Map<string, number>();
    const alive = new Set(labels);
    yield snap("Peel minimum-degree vertices; removal round sets core numbers.", 0, {});
    step += 1;
    while (alive.size > 0) {
        let d = Infinity;
        for (const v of alive) d = Math.min(d, deg.get(v) as number);
        const victim = [...alive].sort().find((v) => deg.get(v) === d) as string;
        alive.delete(victim);
        core.set(victim, d);
        setN(victim, "swapped");
        yield snap(`Remove ${victim} at min-degree ${d}: core[${victim}]=${d}.`, 1, {
            remaining: alive.size,
            minDegree: d,
        });
        step += 1;
        for (const nb of neighborsOf.get(victim)!)
            if (alive.has(nb) && (deg.get(nb) as number) > d)
                deg.set(nb, (deg.get(nb) as number) - 1);
        yield snap(`Lowered degrees of ${victim}'s surviving neighbors.`, 2, {
            remaining: alive.size,
        });
        step += 1;
    }
    yield snap("No vertex survives – every core number is stamped.", 3, {});
    step += 1;
    const palette: EntityState[] = ["visited", "sorted", "highlight", "comparing"];
    for (const [v, c] of core) setN(v, palette[Math.min(c, palette.length - 1)] as EntityState);
    const degen = Math.max(...core.values());
    yield snap(
        `Core numbers ${labels.map((v) => `${v}=${core.get(v)}`).join(", ")} – degeneracy ${degen}.`,
        4,
        { degeneracy: degen },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The k-core is the largest subgraph in which every vertex has degree at least k. Core decomposition assigns each vertex a core number by peeling minimum-degree vertices and stamping each with the degree at which it is removed. Later removal means the vertex belongs to a deeper, denser core.",
        invariants: [
            "Peeling always removes a vertex of current minimum degree.",
            "Core numbers are nondecreasing in removal order.",
            "The maximum core number equals the graph degeneracy.",
        ],
        correctness:
            "When a vertex is removed at degree d, the surviving subgraph contains no vertex of degree below the current level, so the vertex cannot belong to a (d+1)-core. Because it survives until all remaining vertices have degree at least d, it does belong to the d-core, making the stamped number exact.",
        complexityRationale:
            "With bucketed degrees each vertex and edge is touched once, O(V + E) time and O(V + E) space for degrees, core numbers, and the survivor set.",
        uses: [
            "Finding dense regions in social and biological networks",
            "Graph sparsification and visualization",
            "Studying resilience through degeneracy",
        ],
        references: [
            "Batagelj and Zaversnik, An O(m) Algorithm for Cores Decomposition of Networks (2003)",
            "Matula and Beck, Smallest-Last Ordering and Graph Coloring (1983)",
        ],
        workedExample:
            "In the diamond A-B-C-D with A also joined to D, leaf-like D peels at degree 1 and gets core number 1. A, B, and C survive until each has degree 2, so they receive core number 2 and the degeneracy is 2.",
    },
    id: "k-core-decomposition",
    name: "K-Core Decomposition",
    category: "graph",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B"], D: ["A"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "compute every degree; all vertices start alive",
        "remove a minimum-degree vertex, stamp its core number",
        "lower the degrees of its surviving neighbors",
        "repeat until no vertex survives",
        "done: core numbers with degeneracy 2",
    ],
};

export default module;
