/**
 * regular-language-shortest-path.ts – Shortest Path Accepted by a DFA
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each edge carries a symbol, so a path spells a word. We want the shortest
 * path from a start vertex to a target vertex whose word is accepted by a
 * given deterministic finite automaton. The trick is to search the product
 * graph: a state is a pair (vertex, automaton state), and an edge labeled c
 * moves (u, q) to (v, δ(q, c)). Breadth-first search on this product graph
 * yields the shortest accepted path, because every product edge costs one.
 *
 * The construction also explains why regular constraints are cheap: the
 * automaton is fixed, so the product has only |Q| times as many states as the
 * original graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|Q|·(V + E)) – the product graph is explored once
 *   Space: O(|Q|·V) for distances and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex of the current product state is YELLOW (active).
 *   - The edge being followed is BLUE (active).
 *   - The accepted path is CYAN (path) with GREEN (sorted) vertices.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for any regular constraint: forbidden words, required patterns,
 *     parity of symbols, and more.
 *   - A context-free constraint would need a pushdown automaton and a much
 *     larger product.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type LabeledEdge = [string, string, string];

/** Build node entities with state overrides. */
function makeNodes(
    vertices: string[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    return vertices.map((label) => ({
        id: `node-${label}`,
        type: "node" as const,
        label,
        value: label,
        state: states.get(label) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
}

/** Build directed labeled edge entities with state overrides. */
function makeEdges(
    edges: LabeledEdge[],
    states: Map<number, EntityState> = new Map(),
): VisualEdge[] {
    return edges.map(([from, to, symbol], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: symbol,
        state: states.get(index) ?? "idle",
        directed: true,
    }));
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: LabeledEdge[];
            start?: string;
            target?: string;
            automaton?: Record<string, Record<string, string>>;
            startState?: string;
            acceptStates?: string[];
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const edges: LabeledEdge[] = task.edges ?? [
        ["A", "B", "a"],
        ["B", "D", "b"],
        ["A", "C", "b"],
        ["C", "B", "a"],
        ["B", "C", "b"],
        ["C", "D", "a"],
        ["D", "A", "b"],
        ["D", "C", "a"],
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "D";
    const automaton = task.automaton ?? {
        q0: { a: "q1", b: "q0" },
        q1: { a: "q1", b: "q2" },
        q2: { a: "q1", b: "q0" },
    };
    const startState = task.startState ?? "q0";
    const acceptStates = new Set(task.acceptStates ?? ["q2"]);

    const outgoing = new Map<string, Array<{ to: string; symbol: string; edge: number }>>(
        vertices.map((v) => [v, []]),
    );
    edges.forEach(([from, to, symbol], edge) => {
        outgoing.get(from)?.push({ to, symbol, edge });
    });

    let step = 0;
    let activeVertex = start;
    let activeEdge = -1;
    let pathEdges = new Set<number>();
    let pathVertices = new Set<string>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const nodeStates = new Map<string, EntityState>();
        for (const v of pathVertices) {
            nodeStates.set(v, "sorted");
        }
        nodeStates.set(activeVertex, "active");
        const edgeStates = new Map<number, EntityState>();
        for (const index of pathEdges) {
            edgeStates.set(index, "path");
        }
        if (activeEdge >= 0) {
            edgeStates.set(activeEdge, "active");
        }
        return {
            stepNumber: step,
            entities: makeNodes(vertices, nodeStates),
            edges: makeEdges(edges, edgeStates),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                vertices: vertices.length,
                edges: edges.length,
                ...meta,
            },
        };
    };

    const keyOf = (vertex: string, state: string): string => `${vertex}|${state}`;
    const dist = new Map<string, number>();
    const prev = new Map<string, { key: string; symbol: string; edge: number }>();
    const startKey = keyOf(start, startState);
    dist.set(startKey, 0);
    const queue: string[] = [startKey];

    yield snap(
        `Start the product search at (${start}, ${startState}); the DFA accepting states are {${[...acceptStates].join(", ")}}.`,
        0,
    );
    step += 1;

    let goalKey: string | null = null;

    while (queue.length > 0) {
        const key = queue.shift() as string;
        const [vertex, state] = key.split("|") as [string, string];
        activeVertex = vertex;

        yield snap(
            `Pop (${vertex}, ${state}) at distance ${dist.get(key)}; ${queue.length} state(s) remain in the queue.`,
            1,
            { automatonState: state, distance: dist.get(key) ?? 0 },
        );
        step += 1;

        if (vertex === target && acceptStates.has(state)) {
            goalKey = key;
            yield snap(
                `Accepted: reached target ${target} in state ${state} at distance ${dist.get(key)}.`,
                4,
                { accepted: true, distance: dist.get(key) ?? 0 },
            );
            step += 1;
            break;
        }

        for (const { to, symbol, edge } of outgoing.get(vertex) ?? []) {
            const nextState = automaton[state]?.[symbol];
            if (nextState === undefined) {
                continue;
            }
            activeEdge = edge;
            yield snap(
                `Edge ${vertex} → ${to} reads '${symbol}': δ(${state}, ${symbol}) = ${nextState}.`,
                2,
                { automatonState: state, symbol },
            );
            step += 1;

            const nextKey = keyOf(to, nextState);
            if (!dist.has(nextKey)) {
                dist.set(nextKey, (dist.get(key) ?? 0) + 1);
                prev.set(nextKey, { key, symbol, edge });
                queue.push(nextKey);
                yield snap(`Relax (${to}, ${nextState}) to distance ${dist.get(nextKey)}.`, 3, {
                    automatonState: nextState,
                    distance: dist.get(nextKey) ?? 0,
                });
                step += 1;
            }
        }
        activeEdge = -1;
    }

    if (goalKey === null) {
        yield snap(
            `No path from ${start} to ${target} spells a word accepted by the automaton.`,
            6,
            { accepted: false, done: true },
        );
        return;
    }

    // Reconstruct the accepted path.
    const pathKeys: string[] = [];
    let cursor: string | undefined = goalKey;
    while (cursor !== undefined) {
        pathKeys.push(cursor);
        cursor = prev.get(cursor)?.key;
    }
    pathKeys.reverse();
    pathVertices = new Set(pathKeys.map((key) => key.split("|")[0] as string));
    for (let i = 1; i < pathKeys.length; i += 1) {
        const record = prev.get(pathKeys[i] as string);
        if (record) {
            pathEdges.add(record.edge);
        }
    }
    const labels = pathKeys
        .slice(1)
        .map((key) => prev.get(key)?.symbol ?? "")
        .join("");
    activeVertex = target;
    activeEdge = -1;

    yield snap(
        `Recover the accepted path ${pathKeys.map((key) => key.split("|")[0]).join(" → ")} spelling '${labels}'.`,
        5,
        { labels },
    );
    step += 1;

    yield snap(
        `Shortest accepted path has ${dist.get(goalKey)} edge(s) and spells '${labels}'.`,
        6,
        {
            accepted: true,
            distance: dist.get(goalKey) ?? 0,
            labels,
            path: pathKeys.map((key) => key.split("|")[0]),
            done: true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Track two things at once: where you are in the graph and what the automaton has read so far. Each edge updates both. Searching the combined state space is ordinary breadth-first search, and the first accepting target state you pop is the shortest accepted path.",
        invariants: [
            "Every product state (v, q) records the shortest word length reaching v with the automaton in q.",
            "The automaton state after a path is exactly δ applied to its symbols in order.",
            "BFS pops product states in nondecreasing distance.",
        ],
        correctness:
            "There is a bijection between paths in the original graph and paths in the product graph starting at (start, startState), and the second component of the final state is exactly the automaton state after reading the path's word. Hence accepted paths correspond to product paths ending at (target, q) with q accepting. BFS finds the shortest such product path, which is the shortest accepted path.",
        complexityRationale:
            "The product has |Q| times as many states as the graph and each original edge appears once per automaton state, so the search is O(|Q|·(V + E)). Distance and predecessor tables hold O(|Q|·V) entries.",
        uses: [
            "Shortest route avoiding forbidden sequences of road types",
            "Protocol or workflow routing constrained by a state machine",
            "Regex-constrained navigation and text-graph search",
        ],
        references: [
            "Barrett, Jacob, and Marathe, Formal-language-constrained path problems (2000)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, BFS and automata chapters",
            "Hopcroft, Motwani, and Ullman, Introduction to Automata Theory",
        ],
        workedExample:
            "With the automaton accepting words ending in 'ab', the edge sequence A-B labeled 'a' followed by B-D labeled 'b' reaches D in state q2 after two edges. No one-edge path from A to D exists, so two is optimal.",
    },
    id: "regular-language-shortest-path",
    name: "Regular-Language Shortest Path",
    category: "shortest-path",
    complexity: { time: "O(|Q|·(V + E))", space: "O(|Q|·V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        edges: [
            ["A", "B", "a"],
            ["B", "D", "b"],
            ["A", "C", "b"],
            ["C", "B", "a"],
            ["B", "C", "b"],
            ["C", "D", "a"],
            ["D", "A", "b"],
            ["D", "C", "a"],
        ],
        start: "A",
        target: "D",
        automaton: {
            q0: { a: "q1", b: "q0" },
            q1: { a: "q1", b: "q2" },
            q2: { a: "q1", b: "q0" },
        },
        startState: "q0",
        acceptStates: ["q2"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize the product state (start vertex, start automaton state) with distance 0",
        "while the queue is non-empty, pop the state with the smallest distance",
        "for each labeled edge u→v with symbol c, compute the automaton transition q' = δ(q,c)",
        "relax the product state (v, q') with distance + 1 if it is unvisited",
        "if v is the target and q' is accepting, record the shortest accepted path",
        "recover the path by following stored predecessors",
        "return the shortest path whose label sequence the automaton accepts",
    ],
};

export default module;
