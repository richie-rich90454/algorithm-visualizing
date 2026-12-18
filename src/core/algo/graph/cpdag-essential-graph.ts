/**
 * cpdag-essential-graph.ts – CPDAG (Essential Graph)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Many DAGs encode the same conditional independences; they form a Markov
 * equivalence class. Its canonical representative is the completed partially
 * directed acyclic graph (CPDAG, also called the essential graph): an edge is
 * directed when every DAG in the class agrees on its orientation and left
 * undirected otherwise. The construction starts from the skeleton, orients
 * every unshielded collider as a v-structure, then closes the result with
 * Meek's rules R1-R4 until no edge can be oriented further.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^4) per Meek pass, with O(V^2) passes in the worst case
 *   Space: O(V^2) for the orientation matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges fixed by the current rule are ORANGE (comparing).
 *   - Already compelled edges are BLUE (path).
 *   - Undirected edges stay GRAY (idle).
 */
import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Input {
    edges?: Array<[string, string]>;
}

const FALLBACK: Array<[string, string]> = [
    ["A", "B"],
    ["C", "B"],
    ["B", "D"],
    ["D", "E"],
    ["C", "E"],
];

const NONE = 0;
const FORWARD = 1;
const BACKWARD = 2;
const UNDIRECTED = 3;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const rawEdges = Array.isArray(task.edges) && task.edges.length > 0 ? task.edges : FALLBACK;
    const dagPairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const entry of rawEdges) {
        if (!Array.isArray(entry) || typeof entry[0] !== "string" || typeof entry[1] !== "string")
            continue;
        const [a, b] = entry;
        if (a === b) continue;
        const key = `${a}|${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        dagPairs.push([a, b]);
    }
    const labels = [...new Set(dagPairs.flatMap(([a, b]) => [a, b]))].sort();
    if (labels.length === 0) labels.push("A");
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const state: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(NONE));
    const skeleton: Array<[number, number]> = [];
    for (const [a, b] of dagPairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j || state[i]?.[j] !== NONE) continue;
        state[i]![j] = FORWARD;
        state[j]![i] = BACKWARD;
        skeleton.push([Math.min(i, j), Math.max(i, j)]);
    }
    for (const [i, j] of skeleton) {
        state[i]![j] = UNDIRECTED;
        state[j]![i] = UNDIRECTED;
    }
    const parents = new Map<number, number[]>();
    for (const [a, b] of dagPairs) {
        const i = index.get(a) ?? 0;
        const j = index.get(b) ?? 0;
        if (i === j) continue;
        const list = parents.get(j) ?? [];
        if (!list.includes(i)) list.push(i);
        parents.set(j, list);
    }

    const simpleAdjacency: Record<string, string[]> = {};
    for (const label of labels) simpleAdjacency[label] = [];
    for (const [i, j] of skeleton) simpleAdjacency[labels[i] as string]?.push(labels[j] as string);
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(simpleAdjacency);
    for (const edge of edges) edge.directed = false;
    const edgeByKey = new Map(
        edges.map((edge) => [
            `${edge.sourceId.replace("node-", "")}|${edge.targetId.replace("node-", "")}`,
            edge,
        ]),
    );
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    let step = 0;
    const snap = (
        description: string,
        line: number,
        focus: Array<[number, number]>,
        meta: Record<string, MetaValue>,
    ): VisualFrame => {
        for (let v = 0; v < n; v += 1) {
            const node = nodeById.get(`node-${labels[v]}`);
            if (!node) continue;
            let directed = false;
            for (let w = 0; w < n; w += 1) {
                if (state[v]![w] === FORWARD) directed = true;
            }
            node.state = directed ? "visited" : "unvisited";
        }
        for (const edge of edges) edge.state = "idle";
        for (const [i, j] of skeleton) {
            const a = labels[i] as string;
            const b = labels[j] as string;
            const edge = edgeByKey.get(`${a}|${b}`) ?? edgeByKey.get(`${b}|${a}`);
            if (!edge) continue;
            const directed = state[i]![j] === FORWARD || state[i]![j] === BACKWARD;
            edge.state = directed ? "path" : "idle";
        }
        for (const [i, j] of focus) {
            const a = labels[i] as string;
            const b = labels[j] as string;
            const edge = edgeByKey.get(`${a}|${b}`) ?? edgeByKey.get(`${b}|${a}`);
            if (edge) edge.state = "comparing";
            const nodeA = nodeById.get(`node-${a}`);
            const nodeB = nodeById.get(`node-${b}`);
            if (nodeA) nodeA.state = "comparing";
            if (nodeB) nodeB.state = "comparing";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(`CPDAG of a DAG on ${n} vertex(s): start from the undirected skeleton.`, 0, [], {
        vertices: n,
        edges: skeleton.length,
    });

    const vstructures = new Set<string>();
    for (let b = 0; b < n; b += 1) {
        const ps = [...(parents.get(b) ?? [])].sort((x, y) => x - y);
        for (let i = 0; i < ps.length; i += 1) {
            for (let j = i + 1; j < ps.length; j += 1) {
                const a = ps[i] as number;
                const c = ps[j] as number;
                if (state[a]![c] !== NONE) continue;
                state[a]![b] = FORWARD;
                state[b]![a] = BACKWARD;
                state[c]![b] = FORWARD;
                state[b]![c] = BACKWARD;
                const key = `${Math.min(a, c)}>${b}<${Math.max(a, c)}`;
                vstructures.add(key);
                yield snap(
                    `V-structure ${labels[a]} -> ${labels[b]} <- ${labels[c]}: orient both edges into ${labels[b]}.`,
                    1,
                    [
                        [a, b],
                        [c, b],
                    ],
                    { vstructures: vstructures.size },
                );
            }
        }
    }

    const orient = (a: number, b: number): boolean => {
        if (state[a]![b] !== UNDIRECTED) return false;
        state[a]![b] = FORWARD;
        state[b]![a] = BACKWARD;
        return true;
    };

    let pass = 0;
    let changed = true;
    while (changed) {
        changed = false;
        pass += 1;
        const applyRule = (
            name: string,
            line: number,
            action: () => Array<[number, number]>,
        ): VisualFrame => {
            const oriented = action();
            if (oriented.length > 0) changed = true;
            const detail =
                oriented.length > 0
                    ? oriented.map(([a, b]) => `${labels[a]} -> ${labels[b]}`).join(", ")
                    : "no new orientation";
            return snap(`${name}: ${detail}.`, line, oriented, {
                rule: name,
                oriented: oriented.length,
                pass,
            });
        };
        yield applyRule("R1", 2, () => {
            const oriented: Array<[number, number]> = [];
            for (let a = 0; a < n; a += 1) {
                for (let b = 0; b < n; b += 1) {
                    if (state[a]![b] !== FORWARD) continue;
                    for (let c = 0; c < n; c += 1) {
                        if (c === a || state[b]![c] !== UNDIRECTED) continue;
                        if (state[a]![c] !== NONE) continue;
                        if (orient(b, c)) oriented.push([b, c]);
                    }
                }
            }
            return oriented;
        });
        yield applyRule("R2", 3, () => {
            const oriented: Array<[number, number]> = [];
            for (let a = 0; a < n; a += 1) {
                for (let b = 0; b < n; b += 1) {
                    if (state[a]![b] !== FORWARD) continue;
                    for (let c = 0; c < n; c += 1) {
                        if (state[b]![c] !== FORWARD) continue;
                        if (state[a]![c] !== UNDIRECTED) continue;
                        if (orient(a, c)) oriented.push([a, c]);
                    }
                }
            }
            return oriented;
        });
        yield applyRule("R3", 4, () => {
            const oriented: Array<[number, number]> = [];
            for (let a = 0; a < n; a += 1) {
                for (let b = 0; b < n; b += 1) {
                    if (state[a]![b] !== UNDIRECTED) continue;
                    for (let c = 0; c < n; c += 1) {
                        if (c === a || c === b || state[a]![c] === NONE || state[c]![b] !== FORWARD)
                            continue;
                        for (let d = 0; d < n; d += 1) {
                            if (d === a || d === b || d === c) continue;
                            if (state[a]![d] === NONE || state[d]![b] !== FORWARD) continue;
                            if (state[c]![d] !== NONE) continue;
                            if (orient(a, b)) oriented.push([a, b]);
                        }
                    }
                }
            }
            return oriented;
        });
        yield applyRule("R4", 5, () => {
            const oriented: Array<[number, number]> = [];
            for (let a = 0; a < n; a += 1) {
                for (let b = 0; b < n; b += 1) {
                    if (state[a]![b] !== UNDIRECTED) continue;
                    for (let c = 0; c < n; c += 1) {
                        if (c === a || c === b || state[a]![c] !== UNDIRECTED) continue;
                        for (let d = 0; d < n; d += 1) {
                            if (d === a || d === b || d === c) continue;
                            if (state[c]![d] !== FORWARD || state[d]![b] !== FORWARD) continue;
                            if (state[c]![b] !== NONE) continue;
                            if (orient(a, b)) oriented.push([a, b]);
                        }
                    }
                }
            }
            return oriented;
        });
    }

    let directed = 0;
    let undirected = 0;
    const cpdag: string[] = [];
    for (const [i, j] of skeleton) {
        const a = labels[i] as string;
        const b = labels[j] as string;
        if (state[i]![j] === FORWARD) {
            directed += 1;
            cpdag.push(`${a}>${b}`);
        } else if (state[j]![i] === FORWARD) {
            directed += 1;
            cpdag.push(`${b}>${a}`);
        } else {
            undirected += 1;
            cpdag.push(`${a}-${b}`);
        }
    }
    for (const node of nodes) node.state = "sorted";
    yield snap(
        `Done: ${directed} compelled edge(s) and ${undirected} reversible edge(s) after ${pass} Meek pass(es).`,
        6,
        [],
        { cpdag, directed, undirected, passes: pass },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A DAG and its Markov equivalence class encode the same independences, but some edges point the same way in every member of the class while others can flip. The CPDAG shows exactly which is which: compelled edges keep their arrow, reversible edges are drawn undirected. V-structures are the seeds of compulsion, and Meek's rules propagate that certainty.",
        invariants: [
            "Every oriented edge agrees with all DAGs in the equivalence class.",
            "The skeleton and the set of unshielded colliders never change during the closure.",
            "A rule only orients an undirected edge, never reverses a directed one.",
        ],
        correctness:
            "V-structures are common to every DAG in the class, so orienting them is safe. Meek's rules R1-R4 are each sound: whenever their premises hold in a CPDAG, every member of the class orients the conclusion edge the same way. Applying them to a fixed point therefore yields the unique essential graph, because any edge left undirected admits both orientations without creating a new collider or a cycle.",
        complexityRationale:
            "Each rule scans O(V^4) vertex configurations in the worst case and each pass orients at least one edge when it changes anything, so there are at most O(V^2) passes. The orientation matrix uses O(V^2) space.",
        uses: [
            "Summarizing the output of causal discovery algorithms such as PC",
            "Checking Markov equivalence of two DAGs",
            "Identifying which causal directions the data can and cannot determine",
        ],
        references: [
            "Meek, Causal Inference and Causal Explanation with Background Knowledge, 1995",
            "Chickering, A Transformational Characterization of Equivalent Bayesian Network Structures, 1995",
            "Verma and Pearl, Equivalence and Synthesis of Causal Models, 1990",
        ],
        workedExample:
            "For A -> B <- C, B -> D, D -> E, C -> E, the two v-structures at B and E are oriented first. Then R1 sees C -> B and the undirected B - D, and since C is not adjacent to D it orients B -> D. Every edge ends compelled, so the CPDAG is the original DAG.",
    },
    id: "cpdag-essential-graph",
    name: "CPDAG (Essential Graph)",
    category: "graph",
    complexity: { time: "O(V^4) per pass", space: "O(V^2)" },
    defaultInput: { edges: FALLBACK },
    visualType: "graph",
    run,
    pseudocode: [
        "read the DAG and build the skeleton",
        "orient every unshielded collider a -> b <- c as a v-structure",
        "apply R1: a -> b - c with a, c nonadjacent orients b -> c",
        "apply R2: a -> b -> c with a - c orients a -> c",
        "apply R3: two parents of b under a common undirected neighbor orient a -> b",
        "apply R4: the four-vertex configuration orients a -> b",
        "done: the CPDAG has every compelled edge directed",
    ],
};

export default module;
