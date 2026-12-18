/**
 * cochromatic-number.ts - Cochromatic Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The cochromatic number is the smallest number of parts in a partition of the
 * vertex set such that every part induces either a clique or an independent
 * set. It interpolates between the chromatic number, where every part must be
 * independent, and the clique cover number, where every part must be a clique.
 * The exact value is found by trying k = 1, 2, ... and backtracking over all
 * assignments of vertices to parts until one k succeeds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in V in the worst case (the problem is NP-hard)
 *   Space: O(V) recursion depth plus the recorded frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in the same part share the same color.
 *   - The vertex being placed is YELLOW (comparing).
 *   - Parts that were undone fade back to GRAY (unvisited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Any graph has a partition into singletons, so the number is at most V.
 *   - A part of size one is both a clique and an independent set.
 *   - The number lies between the independence number and the chromatic number
 *     bounds implied by the two extremal partitions.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: Array<string | number>;
    edges?: Array<[string | number, string | number]>;
}

const DEFAULT_VERTICES = [0, 1, 2, 3, 4];
const DEFAULT_EDGES: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 0],
];

const PALETTE: EntityState[] = ["active", "comparing", "visited", "sorted", "highlight", "pivot"];

const MAX_VERTICES = 12;

interface Event {
    line: number;
    description: string;
    parts: string[][];
    k: number;
    extra: Record<string, MetaValue>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = [
        ...new Set((task.vertices ?? DEFAULT_VERTICES).map((value) => String(value))),
    ];
    const present = new Set(vertices);
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    const adjacency = new Map<string, Set<string>>(vertices.map((vertex) => [vertex, new Set()]));
    for (const [a, b] of task.edges ?? DEFAULT_EDGES) {
        const u = String(a);
        const v = String(b);
        if (u === v || !present.has(u) || !present.has(v)) {
            continue;
        }
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        if (seen.has(key)) {
            continue;
        }
        seen.add(key);
        edges.push([u, v]);
        adjacency.get(u)?.add(v);
        adjacency.get(v)?.add(u);
    }

    const kindOf = (members: string[]): "both" | "clique" | "independent" | "neither" => {
        let clique = true;
        let independent = true;
        for (let i = 0; i < members.length; i += 1) {
            for (let j = i + 1; j < members.length; j += 1) {
                const adjacent =
                    adjacency.get(members[i] as string)?.has(members[j] as string) ?? false;
                if (adjacent) {
                    independent = false;
                } else {
                    clique = false;
                }
            }
        }
        if (clique && independent) {
            return "both";
        }
        return clique ? "clique" : independent ? "independent" : "neither";
    };

    const events: Event[] = [];
    const record = (
        line: number,
        description: string,
        parts: string[][],
        k: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        events.push({ line, description, parts: parts.map((part) => [...part]), k, extra });
    };

    record(0, `Read the graph: ${vertices.length} vertices and ${edges.length} edges.`, [], 0, {
        vertices: vertices.length,
        edges: edges.length,
    });

    const capped = vertices.length > MAX_VERTICES;
    let best = capped ? -1 : vertices.length;
    for (let k = 1; k <= vertices.length && !capped; k += 1) {
        record(1, `Try to partition the vertices into k = ${k} part(s).`, [], k);
        const parts: string[][] = [];
        let succeeded = false;

        const search = (index: number): boolean => {
            if (index === vertices.length) {
                return true;
            }
            const vertex = vertices[index] as string;
            for (let p = 0; p < parts.length; p += 1) {
                const part = parts[p] as string[];
                const kind = kindOf([...part, vertex]);
                record(2, `Try placing ${vertex} into part ${p}.`, parts, k, { vertex, part: p });
                if (kind === "neither") {
                    record(
                        4,
                        `Part ${p} would stop being a clique or an independent set; skip it.`,
                        parts,
                        k,
                        {
                            vertex,
                            part: p,
                        },
                    );
                    continue;
                }
                part.push(vertex);
                record(
                    3,
                    `${vertex} joins part ${p}, which stays a ${kind === "both" ? "clique and independent set" : kind}.`,
                    parts,
                    k,
                    {
                        vertex,
                        part: p,
                    },
                );
                if (search(index + 1)) {
                    return true;
                }
                part.pop();
                record(4, `Undo: remove ${vertex} from part ${p} and backtrack.`, parts, k, {
                    vertex,
                    part: p,
                });
            }
            if (parts.length < k) {
                parts.push([vertex]);
                record(
                    3,
                    `Open a new part ${parts.length - 1} containing only ${vertex}.`,
                    parts,
                    k,
                    {
                        vertex,
                        part: parts.length - 1,
                    },
                );
                if (search(index + 1)) {
                    return true;
                }
                parts.pop();
                record(4, `Undo: close the new part and backtrack.`, parts, k, { vertex });
            }
            return false;
        };

        succeeded = search(0);
        if (succeeded) {
            best = k;
            record(
                5,
                `k = ${k} is feasible, so it is the smallest cochromatic number so far.`,
                parts,
                k,
                {
                    feasible: true,
                },
            );
            break;
        }
    }

    record(
        6,
        capped
            ? `Input has ${vertices.length} vertices; the exact partition search is capped at ${MAX_VERTICES}, so the cochromatic number is undecided.`
            : `The cochromatic number is ${best}.`,
        [],
        best,
        capped ? { cochromatic: "undecided", capped: true } : { cochromatic: best },
    );

    let step = 0;
    for (const event of events) {
        const partOf = new Map<string, number>();
        event.parts.forEach((part, index) => {
            for (const vertex of part) {
                partOf.set(vertex, index);
            }
        });
        const entities: VisualEntity[] = vertices.map((vertex) => {
            const part = partOf.get(vertex);
            const state: EntityState =
                part === undefined ? "unvisited" : (PALETTE[part % PALETTE.length] as EntityState);
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: part === undefined ? vertex : `${vertex}@${part}`,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { label: vertex, part: part ?? -1 },
            };
        });
        const visualEdges: VisualEdge[] = edges.map(([u, v]) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: "idle" as const,
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description: event.description,
            codeLineNumber: event.line,
            layout: "graph",
            meta: {
                k: event.k,
                best,
                parts: event.parts.map((part) => part.join("-")),
                ...event.extra,
            },
        };
        yield frame;
    }
}

const module: AlgorithmModule = {
    id: "cochromatic-number",
    name: "Cochromatic Number",
    category: "graph",
    complexity: { time: "O(2^V poly(V))", space: "O(V)" },
    defaultInput: { vertices: DEFAULT_VERTICES, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph",
        "try each number of parts k = 1, 2, ... in order",
        "place the next vertex into an existing part or a new one",
        "keep the part only if it is a clique or an independent set",
        "if no placement works, undo and backtrack",
        "the first feasible k is the cochromatic number",
        "done: report the smallest k",
    ],
    education: {
        intuition:
            "Ordinary coloring forces every color class to be an independent set, while covering forces every class to be a clique. The cochromatic number relaxes both rules at once: a class may be either kind, whichever fits. That freedom can need fewer classes than either extreme, and searching k upward finds the smallest feasible count.",
        invariants: [
            "Every part in the current partition induces a clique or an independent set.",
            "Vertices are assigned in a fixed order, so each search state extends a prefix.",
            "Undoing a placement restores exactly the previous partition.",
        ],
        correctness:
            "The backtracking enumerates all assignments of the first i vertices to at most k parts, pruning only partitions that already contain a part which is neither a clique nor an independent set. Such a partition can never be completed to a valid one, because adding vertices cannot repair a part that is already mixed. Therefore the search for k succeeds exactly when a valid k-partition exists. Trying k in increasing order makes the first success the minimum.",
        complexityRationale:
            "The search tree has at most k^V leaves, and checking a part costs O(V^2), so the worst case is exponential, which is expected because deciding the cochromatic number is NP-hard. The recursion stores one partition of at most V vertices, so additional space is linear in V.",
        uses: [
            "Teaching the spectrum between coloring and clique covering",
            "Small-graph benchmarks for exact partition solvers",
            "Modeling mixed clustering with homogeneous groups",
        ],
        references: [
            "J. Gimbel, D. Van Gucht, and L. Eroh, The cochromatic number of a graph, Graph Theory, Combinatorics, and Applications, Wiley, 1991",
            "P. Erdős and J. Gimbel, Some problems and results in cochromatic theory, Annals of Discrete Mathematics 55 (1993)",
            "M. R. Garey and D. S. Johnson, Computers and Intractability: A Guide to the Theory of NP-Completeness, W. H. Freeman, 1979",
        ],
        workedExample:
            "For a 5-cycle, k = 1 fails because the whole vertex set is neither a clique nor an independent set. k = 2 also fails: one part would have to be a clique of at most two vertices and the other an independent set, but the remaining path of three vertices still contains an edge. k = 3 succeeds with two edges and one single vertex, so the cochromatic number is 3.",
    },
};

export default module;
