/**
 * matroid-secretary.ts – Matroid Secretary (Sample-and-Threshold)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Elements of a matroid arrive one at a time in random order, each with a
 * value, and an online algorithm must decide immediately whether to keep an
 * element while always remaining independent. The matroid secretary problem
 * asks how close an online algorithm can get to the offline maximum-value
 * basis.
 *
 * The classic sample-and-threshold scheme works as follows:
 *
 *   1. Watch the first half of the arrivals and select nothing.
 *   2. Build a maximum-value basis of that sample greedily.
 *   3. Use the lightest value in the sample basis as a threshold.
 *   4. For each later element, accept it when it is independent of everything
 *      accepted so far and its value meets the threshold.
 *
 * For a graphic matroid the independence test is a union-find cycle check, so
 * the demo runs on the edges of a small graph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sample edges are GRAY (unvisited) and the edge being read is YELLOW.
 *   - The sample basis is GREEN (sorted).
 *   - Accepted online edges are GREEN; rejected ones flash RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The accepted set is always independent, no matter the arrival order.
 *   - The simple scheme is 1/4-competitive for general matroids; better
 *     ratios are known, and 1/e is conjectured to be optimal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

interface SecretaryInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The matroid secretary generator.
 *
 * @param input `{ vertices, edges }` – edges in arrival order with values.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SecretaryInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 5],
        ["B", "C", 4],
        ["A", "C", 8],
        ["A", "B", 3],
        ["B", "C", 2],
        ["A", "C", 1],
        ["D", "E", 9],
        ["E", "F", 7],
        ["D", "F", 6],
        ["C", "D", 8],
        ["A", "E", 4],
        ["B", "F", 10],
    ];

    const position = new Map(vertices.map((label, index) => [label, index]));
    const sampleSize = Math.floor(edgeList.length / 2);

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([from, to, value], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: String(value),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let threshold = 0;
    const sampleBasis: number[] = [];
    const accepted: number[] = [];

    const freshDsu = (): {
        find: (vertex: number) => number;
        union: (a: number, b: number) => boolean;
    } => {
        const parent = vertices.map((_, index) => index);
        const find = (vertex: number): number => {
            let root = vertex;
            while (parent[root] !== root) {
                root = parent[root] as number;
            }
            let cursor = vertex;
            while (parent[cursor] !== cursor) {
                const next = parent[cursor] as number;
                parent[cursor] = root;
                cursor = next;
            }
            return root;
        };
        const union = (a: number, b: number): boolean => {
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) {
                return false;
            }
            parent[rb] = ra;
            return true;
        };
        return { find, union };
    };

    const acceptedValue = (): number =>
        accepted.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);

    const snapshot = (message: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            threshold,
            sampleBasis: [...sampleBasis],
            accepted: [...accepted],
            acceptedValue: acceptedValue(),
        },
    });

    yield snapshot(
        `${edgeList.length} elements arrive in order – the first ${sampleSize} are only observed.`,
        0,
    );
    step += 1;

    // Phase 1: observe the sample without selecting anything.
    for (let index = 0; index < sampleSize; index += 1) {
        const edge = edges[index];
        if (edge) {
            edge.state = "comparing";
        }
        yield snapshot(
            `Observe edge ${index} (${edgeList[index]?.[0]}–${edgeList[index]?.[1]}, value ${edgeList[index]?.[2]}) – no selection yet.`,
            1,
        );
        step += 1;
        if (edge) {
            edge.state = "unvisited";
        }
    }

    // Phase 2: maximum-value basis of the sample by greedy in decreasing value.
    const sampleDsu = freshDsu();
    const sampleOrder = Array.from({ length: sampleSize }, (_, index) => index).sort(
        (a, b) => (edgeList[b]?.[2] ?? 0) - (edgeList[a]?.[2] ?? 0) || a - b,
    );
    for (const index of sampleOrder) {
        const [from, to, value] = edgeList[index] ?? ["", "", 0];
        const edge = edges[index];
        if (edge) {
            edge.state = "comparing";
        }
        const independent = sampleDsu.union(position.get(from) ?? 0, position.get(to) ?? 0);
        yield snapshot(
            independent
                ? `Sample greedy keeps ${from}–${to} (value ${value}).`
                : `Sample greedy skips ${from}–${to} (value ${value}) – it closes a cycle.`,
            2,
        );
        step += 1;
        if (independent) {
            sampleBasis.push(index);
            if (edge) {
                edge.state = "sorted";
            }
        } else if (edge) {
            edge.state = "unvisited";
        }
    }

    threshold = sampleBasis.reduce(
        (least, index) => Math.min(least, edgeList[index]?.[2] ?? Infinity),
        Infinity,
    );
    if (!Number.isFinite(threshold)) {
        threshold = 0;
    }

    yield snapshot(
        `Threshold set to ${threshold}, the lightest value in the sample basis.`,
        3,
    );
    step += 1;

    yield snapshot(
        `Process the remaining ${edgeList.length - sampleSize} elements in arrival order.`,
        4,
    );
    step += 1;

    // Phase 3: online acceptance in the second half.
    const onlineDsu = freshDsu();
    for (let index = sampleSize; index < edgeList.length; index += 1) {
        const [from, to, value] = edgeList[index] ?? ["", "", 0];
        const edge = edges[index];
        if (edge) {
            edge.state = "comparing";
        }
        const independent =
            onlineDsu.find(position.get(from) ?? 0) !== onlineDsu.find(position.get(to) ?? 0);
        if (independent && value >= threshold) {
            onlineDsu.union(position.get(from) ?? 0, position.get(to) ?? 0);
            accepted.push(index);
            if (edge) {
                edge.state = "sorted";
            }
            yield snapshot(
                `Accept ${from}–${to} (value ${value}): independent and above the threshold.`,
                5,
            );
            step += 1;
        } else {
            if (edge) {
                edge.state = "swapped";
            }
            yield snapshot(
                `Reject ${from}–${to} (value ${value}): ${independent ? "below the threshold" : "it would create a cycle"}.`,
                6,
            );
            step += 1;
        }
    }

    yield snapshot(
        `Done – accepted ${accepted.length} edges worth ${acceptedValue()} against a threshold of ${threshold}.`,
        7,
    );
}

/** The matroid secretary module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The secretary problem is about committing before the future is known. In a matroid, the safe move is to learn from an initial sample, then accept only arrivals that are both independent of the current set and at least as good as the weakest element of the sample solution. The sample supplies a scale for what a good element looks like.",
        invariants: [
            "The accepted set is always independent in the matroid.",
            "No element from the sample is ever selected.",
            "Every accepted online element has value at least the threshold.",
        ],
        correctness:
            "Independence is preserved by the union-find test, so the online output is always feasible. The competitive analysis is probabilistic: because the order is random, the best element of an optimal basis appears in the second half with constant probability, and the sample basis estimates its value well. The simple threshold scheme gives a 1/4-competitive guarantee in expectation for general matroids.",
        complexityRationale:
            "Sorting the sample costs O(E log E); the union-find operations are nearly constant time, so the online pass is O(E α(V)). The parent array and the accepted edge list use O(V) and O(E) space respectively.",
        uses: [
            "Online auction and hiring decisions with feasibility constraints",
            "Streaming selection of edges under connectivity constraints",
            "Teaching randomized online algorithms and matroid structure",
        ],
        references: [
            "Babaioff, Immorlica, Kempe and Kleinberg, Matroid Secretary Problems, 2008",
            "Korula and Pál, Algorithms for Secretary Problems on Graphs and Hypergraphs, 2009",
        ],
        workedExample:
            "Six sample edges on A, B, C produce a sample basis {A–C(8), A–B(5)} and threshold 5. Later edges D–E(9), E–F(7), C–D(8) and B–F(10) are independent and above 5, so they are accepted. D–F(6) and A–E(4) are rejected because they close cycles in the accepted forest.",
    },
    id: "matroid-secretary",
    name: "Matroid Secretary",
    category: "mst",
    complexity: { time: "O(E log E)", space: "O(V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 5],
            ["B", "C", 4],
            ["A", "C", 8],
            ["A", "B", 3],
            ["B", "C", 2],
            ["A", "C", 1],
            ["D", "E", 9],
            ["E", "F", 7],
            ["D", "F", 6],
            ["C", "D", 8],
            ["A", "E", 4],
            ["B", "F", 10],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty independent set and a union-find",
        "observe the first half of the elements without selecting any",
        "compute a maximum-value basis of the sample greedily",
        "set threshold ← lightest value in the sample basis",
        "for each remaining element e in arrival order:",
        "if adding e keeps independence and value(e) ≥ threshold: accept e",
        "otherwise reject e",
        "done: report the accepted basis and its total value",
    ],
};

export default module;
