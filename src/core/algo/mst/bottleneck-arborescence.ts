/**
 * bottleneck-arborescence.ts – Minimum bottleneck arborescence.
 *
 * Among all rooted directed spanning trees, minimize the largest edge weight.
 * Edges are admitted from lightest to heaviest; the first weight at which the
 * root can reach every vertex is the optimal bottleneck. A breadth-first tree
 * over the admitted edges then realizes it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            root?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["C", "B", 5],
        ["B", "D", 6],
        ["C", "D", 3],
        ["D", "E", 2],
        ["B", "E", 9],
    ];
    const root = task.root ?? vertices[0] ?? "A";

    const edges: VisualFrame["edges"] = edgeList.map(([from, to, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: String(weight),
        state: "idle",
        directed: true,
    }));

    const order = edgeList.map((_, index) => index).sort((a, b) => {
        const weightA = edgeList[a]?.[2] ?? 0;
        const weightB = edgeList[b]?.[2] ?? 0;
        return weightA === weightB ? a - b : weightA - weightB;
    });

    const admissible = new Set<number>();
    const chosen = new Set<number>();
    let reached = new Set<string>([root]);
    let threshold = -1;
    let step = 0;

    const nodes = (overrides: Map<string, EntityState> = new Map()): VisualEntity[] =>
        vertices.map((label) => ({
            id: `node-${label}`,
            type: "node" as const,
            label,
            value: label,
            state:
                overrides.get(label) ??
                (label === root ? "active" : reached.has(label) ? "visited" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { label, reached: reached.has(label) },
        }));

    const edgeStates = (current = -1): VisualFrame["edges"] =>
        edges.map((edge, index) => ({
            ...edge,
            state: chosen.has(index)
                ? "sorted"
                : index === current
                  ? "comparing"
                  : admissible.has(index)
                    ? "active"
                    : "idle",
        }));

    const snap = (
        line: number,
        description: string,
        overrides: Map<string, EntityState> = new Map(),
        current = -1,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(overrides),
        edges: edgeStates(current),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            admissible: admissible.size,
            reached: reached.size,
            vertices: vertices.length,
            threshold,
        },
    });

    const breadthFirst = (): { seen: Set<string>; parentEdge: Map<string, number> } => {
        const seen = new Set<string>([root]);
        const parentEdge = new Map<string, number>();
        const queue = [root];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (let index = 0; index < edgeList.length; index += 1) {
                if (!admissible.has(index)) {
                    continue;
                }
                const [from, to] = edgeList[index] ?? [];
                if (from === current && to && !seen.has(to)) {
                    seen.add(to);
                    parentEdge.set(to, index);
                    queue.push(to);
                }
            }
        }
        return { seen, parentEdge };
    };

    yield snap(0, `Directed graph on ${vertices.length} vertices, ${edgeList.length} edges, root ${root}.`);
    yield snap(1, `Sorted edge weights: [${order.map((index) => edgeList[index]?.[2]).join(", ")}].`);

    for (const index of order) {
        const [from, to, weight] = edgeList[index] ?? [];
        admissible.add(index);
        yield snap(2, `Admit ${from}→${to} (weight ${weight}).`, new Map(), index);

        const result = breadthFirst();
        reached = result.seen;
        yield snap(
            3,
            `${reached.size} of ${vertices.length} vertices reachable from ${root}.`,
            new Map([...reached].map((label) => [label, "visited" as EntityState])),
            index,
        );

        if (reached.size === vertices.length) {
            threshold = weight ?? 0;
            for (const edge of result.parentEdge.values()) {
                chosen.add(edge);
            }
            yield snap(4, `All vertices reachable at weight ${threshold}; stop adding edges.`);
            break;
        }
    }

    if (chosen.size > 0) {
        yield snap(
            5,
            `Done: bottleneck ${threshold} with arborescence [${[...chosen]
                .map((index) => `${edgeList[index]?.[0]}→${edgeList[index]?.[1]}(${edgeList[index]?.[2]})`)
                .join(", ")}].`,
        );
    } else {
        yield snap(5, `Done: no arborescence reaches every vertex from ${root}.`);
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A bottleneck objective only cares about the heaviest edge. If every vertex can be reached using edges up to weight W, then a breadth-first tree over those edges is an arborescence whose heaviest edge is at most W. So sort the edges, admit them one at a time, and stop at the first weight where the root reaches everything.",
        invariants: [
            "The admissible set is always a prefix of the edges sorted by weight.",
            "Reachability is monotone: adding edges never removes a reachable vertex.",
            "When the loop stops, some arborescence uses only admissible edges.",
        ],
        correctness:
            "Let W be the first admitted weight at which all vertices are reachable. Any arborescence must contain an edge of weight at least W, because with only lighter edges some vertex is unreachable. The BFS tree over edges of weight at most W reaches every vertex and has maximum weight at most W, so its bottleneck equals W and is optimal.",
        complexityRationale:
            "Sorting is O(E log E). Each of at most E admissions runs a BFS over the admitted edges, O(V + E), for O(E·(V + E)) total. The edge list, reachability set, and parent map use O(V + E) space.",
        uses: [
            "Communication networks where the worst link matters",
            "Robotics and routing with a maximum allowed edge cost",
            "A preprocessing step for minimax path queries",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, minimum spanning trees",
            "Edmonds, Optimum Branchings, 1967",
        ],
        workedExample:
            "With root A and edges A→C 2, B→C 1, C→D 3, D→E 2, A→B 4, admitting up to weight 3 reaches A, C, D, E but not B. Admitting A→B at weight 4 reaches all five vertices, so the minimum bottleneck is 4 and the BFS tree uses A→C, B→C, C→D, D→E, A→B.",
    },
    id: "bottleneck-arborescence",
    name: "Minimum Bottleneck Arborescence",
    category: "mst",
    complexity: { time: "O(E·(V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["C", "B", 5],
            ["B", "D", 6],
            ["C", "D", 3],
            ["D", "E", 2],
            ["B", "E", 9],
        ],
        root: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the directed weighted graph and the root",
        "sort edges by increasing weight",
        "take the next lightest edge into the admissible set",
        "check whether every vertex is reachable from the root",
        "stop at the first weight where all vertices are reachable",
        "done: BFS parents over admissible edges form a minimum bottleneck arborescence",
    ],
};

export default module;
