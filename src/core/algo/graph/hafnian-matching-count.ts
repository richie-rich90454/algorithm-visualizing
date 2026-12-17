/**
 * hafnian-matching-count.ts – Hafnian (Perfect Matching Count)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The hafnian of a symmetric matrix sums the products of its entries over all
 * perfect matchings of the index set. For the adjacency matrix of a graph that
 * is exactly the number of perfect matchings: every matching contributes the
 * product of its edge entries, which is 1 for a simple graph.
 *
 * The subset recurrence is the textbook way to evaluate it. For a vertex
 * subset S, pair the lowest-indexed vertex v with every possible partner u and
 * add the already-computed value of S without v and u. Processing subsets in
 * increasing mask order guarantees the smaller subset is ready.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 2^n) – every even subset examines at most n partners
 *   Space: O(2^n) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the current subset are ORANGE (visited).
 *   - The lowest vertex v is YELLOW (comparing) and its partner u is BLUE
 *     (active); the edge between them is BLUE as well.
 *   - The finished count is reported in the final frame.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    graph?: Record<string, string[]>;
}

const MAX_VERTICES = 14;

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "F"],
    B: ["A", "C", "E"],
    C: ["A", "B", "D"],
    D: ["C", "E"],
    E: ["B", "D", "F"],
    F: ["A", "E"],
};

/**
 * Build a symmetric adjacency matrix over the discovered vertex labels.
 * @param raw The adjacency list supplied by the caller.
 * @returns The vertex order and the matrix.
 */
function buildMatrix(raw: Record<string, string[]>): { vertices: string[]; matrix: boolean[][] } {
    const vertices: string[] = [];
    const seen = new Set<string>();
    const add = (label: string): void => {
        if (!seen.has(label)) {
            seen.add(label);
            vertices.push(label);
        }
    };
    for (const [source, neighbors] of Object.entries(raw)) {
        add(source);
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            if (typeof target === "string") {
                add(target);
            }
        }
    }
    const position = new Map(vertices.map((label, index) => [label, index]));
    const matrix: boolean[][] = vertices.map(() => vertices.map(() => false));
    for (const [source, neighbors] of Object.entries(raw)) {
        const i = position.get(source);
        if (i === undefined) {
            continue;
        }
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            const j = position.get(target);
            if (j === undefined || j === i) {
                continue;
            }
            (matrix[i] as boolean[])[j] = true;
            (matrix[j] as boolean[])[i] = true;
        }
    }
    return { vertices, matrix };
}

/** Count the set bits of a small integer. */
function popcount(value: number): number {
    let bits = 0;
    let rest = value;
    while (rest > 0) {
        bits += rest & 1;
        rest >>= 1;
    }
    return bits;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    const { vertices, matrix } = buildMatrix(raw);
    const n = vertices.length;

    const nodes = makeGraphNodes(vertices);
    const adjacency: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) {
        const label = vertices[i] ?? "";
        adjacency[label] = [];
        for (let j = 0; j < n; j += 1) {
            if (matrix[i]?.[j]) {
                (adjacency[label] as string[]).push(vertices[j] ?? "");
            }
        }
    }
    const edges = makeGraphEdges(adjacency);

    const nodeState = new Map<string, EntityState>(vertices.map((label) => [label, "unvisited"]));
    const edgeState = new Map<string, EntityState>();
    const edgeKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: nodeState.get(node.label) ?? "unvisited",
            metadata: { ...node.metadata },
        })),
        edges: edges.map((edge) => ({
            ...edge,
            state: edgeState.get(edgeKey(edge.sourceId.slice(5), edge.targetId.slice(5))) ?? "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    const reset = (): void => {
        for (const label of vertices) {
            nodeState.set(label, "unvisited");
        }
        edgeState.clear();
    };

    yield snap(
        n % 2 === 0
            ? `Read the adjacency matrix of ${n} vertices.`
            : `${n} vertices is odd, so no perfect matching exists.`,
        0,
        { vertices: n },
    );
    step += 1;

    if (n > MAX_VERTICES) {
        yield snap(
            `Input has ${n} vertices; the exact subset DP is capped at ${MAX_VERTICES}.`,
            0,
            { vertices: n, capped: true },
        );
        return;
    }

    if (n % 2 !== 0) {
        yield snap("An odd vertex count has no perfect matching: the hafnian is 0.", 5, {
            hafnian: 0,
        });
        return;
    }

    const full = (1 << n) - 1;
    const dp = new Array<number>(1 << n).fill(0);
    dp[0] = 1;

    yield snap("dp[empty] = 1: there is exactly one way to match nothing.", 1, {
        subset: "",
        ways: 1,
    });
    step += 1;

    for (let mask = 1; mask <= full; mask += 1) {
        if (popcount(mask) % 2 !== 0) {
            continue;
        }
        reset();
        const members: string[] = [];
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                members.push(vertices[i] ?? "");
                nodeState.set(vertices[i] ?? "", "visited");
            }
        }
        yield snap(`Subset {${members.join(", ")}} has an even size: evaluate it.`, 2, {
            subset: members.join(","),
        });
        step += 1;

        let v = -1;
        for (let i = 0; i < n; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                v = i;
                break;
            }
        }
        if (v < 0) {
            continue;
        }
        nodeState.set(vertices[v] ?? "", "comparing");
        yield snap(`The lowest vertex is ${vertices[v] ?? ""}: pair it with a neighbor.`, 3, {
            subset: members.join(","),
            partner: vertices[v] ?? "",
        });
        step += 1;

        let total = 0;
        for (let u = v + 1; u < n; u += 1) {
            if ((mask & (1 << u)) === 0 || !matrix[v]?.[u]) {
                continue;
            }
            const rest = mask ^ (1 << v) ^ (1 << u);
            const ways = dp[rest] ?? 0;
            total += ways;
            nodeState.set(vertices[u] ?? "", "active");
            edgeState.set(edgeKey(vertices[v] ?? "", vertices[u] ?? ""), "active");
            yield snap(
                `Pair ${vertices[v] ?? ""}-${vertices[u] ?? ""}: dp[{${members
                    .filter((label) => label !== vertices[v] && label !== vertices[u])
                    .join(", ")}}] = ${ways}, running total ${total}.`,
                4,
                {
                    subset: members.join(","),
                    pair: `${vertices[v] ?? ""}-${vertices[u] ?? ""}`,
                    ways,
                    runningTotal: total,
                },
            );
            step += 1;
            nodeState.set(vertices[u] ?? "", "visited");
            edgeState.delete(edgeKey(vertices[v] ?? "", vertices[u] ?? ""));
        }
        dp[mask] = total;
    }

    const hafnian = dp[full] ?? 0;
    reset();
    for (const label of vertices) {
        nodeState.set(label, "sorted");
    }
    yield snap(`dp[all vertices] = ${hafnian}: the graph has ${hafnian} perfect matching(s).`, 5, {
        hafnian,
    });
}

const module: AlgorithmModule = {
    id: "hafnian-matching-count",
    name: "Hafnian (Perfect Matching Count)",
    category: "graph",
    complexity: { time: "O(n^2 * 2^n)", space: "O(2^n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the n x n adjacency matrix of the graph, with n even",
        "dp[empty] = 1: the empty set has exactly one matching",
        "for every vertex subset S with even size, in increasing mask order:",
        "  let v be the lowest-indexed vertex in S",
        "  dp[S] = sum over u in S adjacent to v of dp[S without v and u]",
        "report dp[all vertices]: the hafnian, the number of perfect matchings",
    ],
    education: {
        intuition:
            "A perfect matching pairs up every vertex, and the hafnian adds one term for each way of doing that. Rather than list matchings, the dynamic program fixes the lowest remaining vertex and asks: who is its partner? Removing the pair leaves a smaller instance, so the answer is the sum of the smaller answers over all legal partners.",
        invariants: [
            "dp[S] is the number of perfect matchings of the subgraph induced by S.",
            "Only subsets of even size are evaluated; every odd subset has value 0.",
            "Every matching of S is counted once because the lowest vertex of S is always the one paired at that level.",
        ],
        correctness:
            "In any perfect matching of S, the lowest vertex v is paired with exactly one neighbor u. Deleting v and u leaves a perfect matching of S without v and u, and conversely any matching of that smaller set extends uniquely by adding the edge v-u. The recurrence therefore partitions the matchings of S by partner of v, so the sum is exact. Induction on the subset size, with dp[empty] = 1 as the base case, proves the table is correct.",
        complexityRationale:
            "There are 2^n subsets and each even subset scans at most n candidate partners, giving O(n 2^n) transitions, each O(1); building the matrix adds O(n^2). The table holds one number per subset, so space is O(2^n).",
        uses: [
            "Counting dimer coverings in statistical mechanics",
            "The leading coefficient of the matching polynomial",
            "Amplitudes of Gaussian boson sampling in quantum optics",
            "Reliability and matching problems in network analysis",
        ],
        references: [
            "Björklund, Husfeldt, Kaski, and Koivisto, Counting paths and packings in halves, ESA 2009",
            "Barvinok, Combinatorics and Complexity of Partition Functions, Springer 2016",
            "Valiant, The complexity of enumeration and reliability problems, SIAM Journal on Computing, 1979",
        ],
        workedExample:
            "On four vertices with edges 1-2, 1-3, 2-3, 2-4, 3-4, the perfect matchings are {1-2, 3-4} and {1-3, 2-4}, so the hafnian is 2. The table first computes dp for all two-element subsets (1 for each edge), then for the full set pairs vertex 1 with 2 (dp of {3,4} = 1) and with 3 (dp of {2,4} = 1), totaling 2.",
    },
};

export default module;
