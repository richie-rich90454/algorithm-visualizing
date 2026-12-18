/**
 * boolean-network-attractors.ts - Boolean Network Attractors
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Boolean network is a directed graph of genes or nodes, each with a
 * Boolean update rule over its inputs. Updating every node at once turns the
 * 2^n configurations into a functional graph: each state has exactly one
 * successor. Following successors from any state eventually repeats a state,
 * and the loop that is entered is an attractor. Attractors are the long-run
 * behaviors of the network, so finding them is the first step in analyzing
 * gene regulatory networks, neural models, and cellular automata.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n (n + I)) - evaluate every state, then traverse the graph
 *   Space: O(2^n) for the successor table and the state graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being evaluated or followed is YELLOW (comparing).
 *   - States on the current search path are BLUE (visited).
 *   - States that belong to an attractor turn GREEN (path).
 *   - Transient states stay GRAY (unvisited) until they are reached.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every state has exactly one outgoing edge (synchronous update).
 *   - Every connected component contains exactly one attractor cycle.
 *   - Every state reaches an attractor in at most 2^n steps.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface BooleanNode {
    name: string;
    inputs: string[];
    table: number[];
}

interface BooleanTask {
    nodes?: BooleanNode[];
}

const DEFAULT_NODES: BooleanNode[] = [
    { name: "A", inputs: ["B"], table: [1, 0] },
    { name: "B", inputs: ["C"], table: [0, 1] },
    { name: "C", inputs: ["A", "B"], table: [0, 0, 0, 1] },
    { name: "D", inputs: ["D", "A"], table: [0, 1, 1, 0] },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BooleanTask | null) ?? {};
    const rawNodes = task.nodes && task.nodes.length > 0 ? task.nodes : DEFAULT_NODES;
    const nodes: BooleanNode[] = [];
    const known = new Set<string>();
    for (const node of rawNodes) {
        if (known.has(node.name)) {
            continue;
        }
        known.add(node.name);
        nodes.push({
            name: node.name,
            inputs: [...(node.inputs ?? [])],
            table: [...(node.table ?? [])],
        });
    }
    const n = nodes.length;
    const stateCount = 1 << n;
    const indexOf = new Map<string, number>(nodes.map((node, i) => [node.name, i]));

    // shortcut: the state space is 2^n, so keep it to a visualizable size.
    const MAX_NODES = 12;
    if (n > MAX_NODES) {
        const entities: VisualEntity[] = nodes.map((node, i) => ({
            id: `node-${i}`,
            type: "node" as const,
            label: node.name,
            value: node.name,
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name: node.name },
        }));
        yield {
            stepNumber: 0,
            entities,
            edges: [],
            description: `Input has ${n} nodes; the exact 2^n state search is capped at ${MAX_NODES}, so the attractors are undecided.`,
            codeLineNumber: 0,
            layout: "graph",
            meta: { nodes: n, states: "undecided", capped: true },
        };
        return;
    }

    const bitsOf = (state: number): string =>
        nodes.map((_, i) => ((state >> i) & 1).toString()).join("");

    const evaluate = (state: number): number => {
        let next = 0;
        for (let i = 0; i < n; i += 1) {
            const node = nodes[i] as BooleanNode;
            let index = 0;
            for (const name of node.inputs) {
                const position = indexOf.get(name);
                const bit = position === undefined ? 0 : (state >> position) & 1;
                index = index * 2 + bit;
            }
            const value = (node.table[index] ?? 0) & 1;
            next |= value << i;
        }
        return next;
    };

    const next = new Array<number>(stateCount).fill(0);
    const edges: Array<{ id: string; from: number; to: number }> = [];
    const nodeState = new Array<EntityState>(stateCount).fill("unvisited");
    const edgeState = new Map<string, EntityState>();
    let step = 0;

    const snapshot = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: stateCount }, (_, state) => ({
            id: `state-${state}`,
            type: "node" as const,
            label: bitsOf(state),
            value: bitsOf(state),
            state: nodeState[state] ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { bits: bitsOf(state), index: state, next: next[state] ?? state },
        }));
        const visualEdges: VisualEdge[] = edges.map((edge) => ({
            id: edge.id,
            sourceId: `state-${edge.from}`,
            targetId: `state-${edge.to}`,
            label: "",
            state: edgeState.get(edge.id) ?? "idle",
            directed: true,
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const paint = (
        current: number | null,
        path: Set<number>,
        attractorStates: Set<number>,
    ): void => {
        for (let state = 0; state < stateCount; state += 1) {
            if (attractorStates.has(state)) {
                nodeState[state] = "path";
            } else if (state === current) {
                nodeState[state] = "comparing";
            } else if (path.has(state)) {
                nodeState[state] = "visited";
            } else {
                nodeState[state] = "unvisited";
            }
        }
    };

    yield snapshot(`Read the network: ${n} nodes, so there are ${stateCount} configurations.`, 0, {
        nodes: n,
        states: stateCount,
    });

    yield snapshot(
        `Enumerate configurations 0 to ${stateCount - 1} as bit strings in node order.`,
        1,
        { states: stateCount },
    );

    for (let state = 0; state < stateCount; state += 1) {
        next[state] = evaluate(state);
        paint(state, new Set(), new Set());
        yield snapshot(`${bitsOf(state)} updates to ${bitsOf(next[state] as number)}.`, 2, {
            state: bitsOf(state),
            next: bitsOf(next[state] as number),
            index: state,
        });

        const id = `edge-${state}-${next[state]}`;
        edges.push({ id, from: state, to: next[state] as number });
        edgeState.set(id, "active");
        yield snapshot(`Add the edge ${bitsOf(state)} -> ${bitsOf(next[state] as number)}.`, 3, {
            edges: edges.length,
        });
    }

    const status = new Array<number>(stateCount).fill(0);
    const attractors: number[][] = [];
    const attractorOf = new Array<number>(stateCount).fill(-1);

    for (let start = 0; start < stateCount; start += 1) {
        if (status[start] !== 0) {
            continue;
        }
        const path: number[] = [];
        const position = new Map<number, number>();
        let state = start;
        paint(state, new Set(), new Set(attractors.flat()));
        yield snapshot(`Follow successors from ${bitsOf(start)}.`, 4, {
            start: bitsOf(start),
            path: path.map((value) => bitsOf(value)),
        });

        while (status[state] === 0 && !position.has(state)) {
            position.set(state, path.length);
            path.push(state);
            state = next[state] as number;
        }

        if (position.has(state)) {
            const cycle = path.slice(position.get(state) as number);
            const minimum = Math.min(...cycle);
            const rotation = cycle.indexOf(minimum);
            const canonical = [...cycle.slice(rotation), ...cycle.slice(0, rotation)];
            attractors.push(canonical);
            for (const value of canonical) {
                attractorOf[value] = attractors.length - 1;
            }
            const cycleStates = new Set(canonical);
            paint(state, new Set(path), cycleStates);
            for (const edge of edges) {
                if (cycleStates.has(edge.from) && cycleStates.has(edge.to)) {
                    edgeState.set(edge.id, "path");
                }
            }
            yield snapshot(
                `The path repeats ${bitsOf(state)}: a cycle of length ${canonical.length} is an attractor.`,
                5,
                {
                    attractor: canonical.map((value) => bitsOf(value)),
                    length: canonical.length,
                    attractors: attractors.length,
                },
            );
        }

        for (const value of path) {
            status[value] = 2;
        }
    }

    const basinSizes = new Array<number>(attractors.length).fill(0);
    for (let state = 0; state < stateCount; state += 1) {
        let cursor = state;
        const seen = new Set<number>();
        while (attractorOf[cursor] === -1 && !seen.has(cursor)) {
            seen.add(cursor);
            cursor = next[cursor] as number;
        }
        if (attractorOf[cursor] !== -1) {
            basinSizes[attractorOf[cursor] as number] += 1;
        }
    }
    const inAttractor = new Set(attractors.flat());
    for (let state = 0; state < stateCount; state += 1) {
        nodeState[state] = inAttractor.has(state) ? "sorted" : "visited";
    }
    for (const edge of edges) {
        edgeState.set(
            edge.id,
            inAttractor.has(edge.from) && inAttractor.has(edge.to) ? "path" : "idle",
        );
    }
    yield snapshot(
        `${stateCount - inAttractor.size} transient states feed ${attractors.length} attractor(s).`,
        6,
        { attractors: attractors.length, transient: stateCount - inAttractor.size, basinSizes },
    );

    yield snapshot(
        `Done: ${attractors.map((cycle) => cycle.map((value) => bitsOf(value)).join(" -> ")).join("; ")}.`,
        7,
        {
            attractors: attractors.map((cycle) => cycle.map((value) => bitsOf(value))),
            basinSizes,
            states: stateCount,
        },
    );
}

const module: AlgorithmModule = {
    id: "boolean-network-attractors",
    name: "Boolean Network Attractors",
    category: "graph",
    complexity: { time: "O(2^n (n + I))", space: "O(2^n)" },
    defaultInput: { nodes: DEFAULT_NODES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the network and its Boolean update rules",
        "enumerate all 2^n configurations as bit strings",
        "evaluate every rule to get each configuration's successor",
        "add one directed edge per configuration",
        "follow successors from each unvisited configuration",
        "when a configuration repeats, its loop is an attractor",
        "count the transient states and the basin of each attractor",
        "done: list the attractors",
    ],
    education: {
        intuition:
            "Each configuration of on/off switches has exactly one next configuration, so the whole system is a directed graph where every vertex points to one other. Walking forward from anywhere must eventually repeat a vertex, and the loop you fall into is what the network settles into. Those loops are the attractors, and the states that drain into a loop form its basin.",
        invariants: [
            "Every configuration has exactly one outgoing edge because updates are synchronous.",
            "Following successors from any state cannot leave its connected component.",
            "Each component contains exactly one cycle, so the attractors partition the states by basin.",
        ],
        correctness:
            "The successor table is computed by applying every node rule to the same configuration, which is exactly one synchronous update. The traversal marks each state when it is first followed and stops when it reaches a state already on the current path; the repeated segment is a cycle. Since every state is started at most once and each component has one cycle, the collected cycles are exactly the attractors. The basin count walks each state forward until it meets an attractor, which must happen within 2^n steps.",
        complexityRationale:
            "There are 2^n configurations. Evaluating all rules for one configuration costs O(n + I), where I is the total number of input wires. Building the graph and traversing it touches each state and edge a constant number of times, and the basin count is O(2^n) per state in the worst case, dominated by the table. Memory holds the successor table and the graph, O(2^n).",
        uses: [
            "Finding stable cell types in Boolean models of gene regulation",
            "Analyzing synchronous automata and discrete dynamical systems",
            "Teaching functional graphs, cycles, and basins of attraction",
        ],
        references: [
            "S. A. Kauffman, Metabolic stability and epigenesis in randomly constructed genetic nets, Journal of Theoretical Biology 22 (1969)",
            "R. Thomas and R. D'Ari, Biological Feedback, CRC Press, 1990",
            "C. Gershenson, Boolean networks, in Encyclopedia of Complexity and Systems Science, Springer, 2009",
        ],
        workedExample:
            "Take one node A with rule A = not A. The two configurations 0 and 1 map to each other, so they form a single attractor cycle of length 2 and there are no transient states. With two nodes A = B and B = A, the states 00 and 11 are fixed points, while 01 and 10 form a 2-cycle, giving three attractors and no transients.",
    },
};

export default module;
