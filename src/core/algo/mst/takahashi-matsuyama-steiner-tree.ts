/**
 * takahashi-matsuyama-steiner-tree.ts – Shortest-Path Steiner Heuristic
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Takahashi and Matsuyama's heuristic grows a tree from a root terminal. In
 * every iteration it runs a multi-source shortest-path search whose sources
 * are the vertices already in the tree, picks the terminal closest to the
 * tree, and adds the shortest path to that terminal. The result connects all
 * terminals and is guaranteed to weigh at most twice the optimal Steiner
 * tree, but the greedy order can miss sharing opportunities.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t · (E log V)) for t terminals, one Dijkstra per added terminal
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree vertices are GREEN (sorted), frontier vertices ORANGE (visited).
 *   - The path chosen in an iteration is CYAN (path).
 *   - Terminals not yet connected are YELLOW (comparing) while scanned.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Approximation ratio 2·(1 - 1/t) for t terminals in the classic bound,
 *     and never better than the optimum by definition.
 *   - No Steiner point is ever chosen on purpose; they appear as shortest-path
 *     intermediates.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface SteinerInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    terminals?: string[];
    root?: string;
}

/**
 * The shortest-path Steiner heuristic generator.
 *
 * @param input `{ vertices, edges, terminals, root }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SteinerInput | null) ?? {};
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];
    const vertices =
        task.vertices ?? [...new Set(edgeList.flatMap(([u, v]) => [u, v]))];
    const terminals = task.terminals ?? ["A", "D", "F"];
    const root = task.root ?? terminals[0] ?? vertices[0] ?? "A";

    const adjacency = new Map<string, Array<[string, number, number]>>();
    for (const vertex of vertices) {
        adjacency.set(vertex, []);
    }
    edgeList.forEach(([u, v, w], index) => {
        adjacency.get(u)?.push([v, w, index]);
        adjacency.get(v)?.push([u, w, index]);
    });

    const treeVertices = new Set<string>([root]);
    const treeEdges = new Set<number>();

    const nodeEntities = (): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: (treeVertices.has(label)
                ? "sorted"
                : terminals.includes(label)
                  ? "comparing"
                  : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, terminal: terminals.includes(label) },
        }));

    const edgeEntities = (chosen: number[] = []): VisualEdge[] =>
        edgeList.map(([u, v, w], index) => ({
            id: `edge-${index}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: String(w),
            state: (chosen.includes(index)
                ? "path"
                : treeEdges.has(index)
                  ? "sorted"
                  : "idle") as EntityState,
            directed: false,
        }));

    const weightOf = (): number =>
        [...treeEdges].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        chosen: number[] = [],
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodeEntities(),
        edges: edgeEntities(chosen),
        description,
        codeLineNumber,
        layout: "graph",
        meta: { terminals: terminals.length, treeSize: treeVertices.size, weight: weightOf(), ...extra },
    });

    yield snap(`Start the tree at root terminal ${root}.`, 0);
    step += 1;

    while (!terminals.every((terminal) => treeVertices.has(terminal))) {
        yield snap(
            `${terminals.filter((terminal) => !treeVertices.has(terminal)).length} terminal(s) still outside the tree.`,
            1,
        );
        step += 1;

        const dist = new Map<string, number>(vertices.map((vertex) => [vertex, Infinity]));
        const settled = new Set<string>();
        const queue: string[] = [];
        for (const vertex of treeVertices) {
            dist.set(vertex, 0);
            queue.push(vertex);
        }
        while (queue.length > 0) {
            let bestIndex = 0;
            for (let i = 1; i < queue.length; i += 1) {
                if ((dist.get(queue[i] as string) ?? Infinity) < (dist.get(queue[bestIndex] as string) ?? Infinity)) {
                    bestIndex = i;
                }
            }
            const current = queue.splice(bestIndex, 1)[0] as string;
            if (settled.has(current)) {
                continue;
            }
            settled.add(current);
            for (const [neighbor, weight] of adjacency.get(current) ?? []) {
                const candidate = (dist.get(current) ?? Infinity) + weight;
                if (candidate < (dist.get(neighbor) ?? Infinity)) {
                    dist.set(neighbor, candidate);
                    queue.push(neighbor);
                }
            }
        }
        yield snap(
            `Multi-source shortest paths from the tree are complete (${settled.size} vertices reached).`,
            2,
            [],
            { reached: settled.size },
        );
        step += 1;

        let target: string | null = null;
        let best = Infinity;
        for (const terminal of terminals) {
            if (treeVertices.has(terminal)) {
                continue;
            }
            const d = dist.get(terminal) ?? Infinity;
            if (d < best) {
                best = d;
                target = terminal;
            }
        }
        if (target === null || best === Infinity) {
            yield snap("No terminal is reachable – stopping with a disconnected tree.", 5);
            return;
        }
        yield snap(`Closest terminal is ${target} at distance ${best}.`, 3, [], { target, distance: best });
        step += 1;

        // Reconstruct the shortest path by walking the tree back over parent edges.
        const pathEdges: number[] = [];
        const pathVertices: string[] = [];
        let cursor = target;
        const seen = new Set<string>([cursor]);
        while (!treeVertices.has(cursor)) {
            let chosen: [string, number] | null = null;
            let chosenDistance = Infinity;
            for (const [neighbor, weight, index] of adjacency.get(cursor) ?? []) {
                const candidate = (dist.get(neighbor) ?? Infinity) + weight;
                if (candidate < chosenDistance && !seen.has(neighbor)) {
                    chosenDistance = candidate;
                    chosen = [neighbor, index];
                }
            }
            if (!chosen) {
                break;
            }
            pathEdges.push(chosen[1]);
            pathVertices.push(cursor);
            seen.add(chosen[0]);
            cursor = chosen[0];
        }
        for (const vertex of pathVertices) {
            treeVertices.add(vertex);
        }
        for (const index of pathEdges) {
            treeEdges.add(index);
        }
        treeVertices.add(target);
        yield snap(
            `Added the path ${[...pathVertices].reverse().join(" → ")} (${best} weight) to the tree.`,
            4,
            pathEdges,
            { added: pathEdges.length },
        );
        step += 1;
    }

    yield snap(`Done – all terminals connected with total weight ${weightOf()}.`, 5);
}

/** The shortest-path Steiner heuristic module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow one tree from a root terminal. Repeatedly ask which terminal is closest to the current tree and glue its shortest path in. Distance queries are multi-source Dijkstra with the whole tree as sources at distance zero.",
        invariants: [
            "The tree is connected and contains the root at all times.",
            "Every added path has exactly one endpoint in the tree.",
            "The tree weight never decreases and never exceeds the cost of the chosen paths.",
        ],
        correctness:
            "The algorithm always makes progress: if a terminal is reachable, the closest one is added with a path of finite length. The union of paths is connected because each path touches the existing tree, and it contains every terminal because the loop continues until none remains. The approximation guarantee follows by charging each path to a distinct piece of an optimal Steiner tree using the triangle inequality, giving at most 2·(1 - 1/t) times the optimum for t terminals.",
        complexityRationale:
            "There are at most t - 1 iterations, and each runs one Dijkstra over V vertices and E edges, O(E log V) with a heap. Path reconstruction is O(V). Storage is the adjacency list plus the tree sets, O(V + E). The scan-based selection in this teaching implementation is O(V) per pop.",
        uses: [
            "Rapid multicast tree construction",
            "VLSI and network wiring where terminals must be linked cheaply",
            "A warm start for exact Steiner solvers on small instances",
        ],
        references: [
            "Takahashi and Matsuyama, An Approximate Solution for the Steiner Problem in Graphs, 1980",
            "Korte and Vygen, Combinatorial Optimization, Steiner tree chapter",
        ],
        workedExample:
            "Root A, terminals A, D, F. The first Dijkstra picks D at distance 8 by A–C–B–D. The tree is then A, C, B, D. The next search picks F at distance 5 through D–E–F. Total weight 13. The metric MST over terminals costs 8 + 5, so this instance matches it.",
    },
    id: "takahashi-matsuyama-steiner-tree",
    name: "Takahashi-Matsuyama Steiner Tree",
    category: "mst",
    complexity: { time: "O(t·E log V)", space: "O(V + E)" },
    defaultInput: {
        terminals: ["A", "D", "F"],
        root: "A",
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the tree with the root terminal",
        "while some terminal is outside the tree:",
        "    run a multi-source shortest-path search from the tree",
        "    pick the closest terminal t and its distance back to the tree",
        "    add every vertex and edge of that path to the tree",
        "done: the union of paths spans all terminals",
    ],
};

export default module;
