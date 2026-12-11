/**
 * claw-free-graph-recognition.ts – Claw-Free Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A claw is the star K(1,3): one center joined to three vertices with no edges
 * among them. A graph is claw-free when no vertex's neighborhood contains an
 * independent set of size three. The test walks every vertex and every triple
 * of its neighbors, checks the three possible edges, and records the center
 * whenever all three are missing.
 *
 * Claw-free graphs are a broad and useful class: line graphs, complements of
 * triangle-free graphs, and many intersection graphs are claw-free, and
 * several hard problems become tractable on them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(Σ_v d(v)^3) for degree d(v)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate center is YELLOW (comparing).
 *   - The three neighbors under test are PURPLE (highlight).
 *   - A confirmed claw turns all four vertices RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every induced subgraph of a claw-free graph is claw-free.
 *   - A graph with maximum degree below 3 is always claw-free.
 *   - Line graphs are claw-free, so claw detection is a necessary test for
 *     being a line graph.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const raw: Adjacency = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "E"],
        C: ["A", "E"],
        D: ["A"],
        E: ["B", "C"],
    };

    const neighbors = new Map<string, Set<string>>();
    for (const [from, targets] of Object.entries(raw)) {
        if (!neighbors.has(from)) {
            neighbors.set(from, new Set());
        }
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            neighbors.get(from)?.add(to);
            if (!neighbors.has(to)) {
                neighbors.set(to, new Set());
            }
            neighbors.get(to)?.add(from);
        }
    }
    const labels = [...neighbors.keys()].sort();
    const undirected: Adjacency = {};
    for (const label of labels) {
        undirected[label] = [...(neighbors.get(label) ?? [])].sort();
    }
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(undirected);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const adjacent = (a: string, b: string): boolean => neighbors.get(a)?.has(b) ?? false;

    const claws: string[] = [];
    let center: string | null = null;
    let triple: string[] = [];

    const reset = (): void => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        for (const edge of edges) {
            edge.state = "idle";
        }
    };
    const setNode = (label: string, state: EntityState): void => {
        const node = byId.get(`node-${label}`);
        if (node) {
            node.state = state;
        }
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            claws: claws.length,
            clawFree: claws.length === 0,
            ...meta,
        },
    });
    const emit = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const frame = snap(description, line, meta);
        step += 1;
        return frame;
    };

    reset();
    yield emit(`Read ${labels.length} vertices and ${edges.length} undirected edges.`, 0);

    for (const v of labels) {
        center = v;
        const neighborhood = [...(neighbors.get(v) ?? [])].sort();
        reset();
        setNode(v, "comparing");
        for (const u of neighborhood) {
            setNode(u, "visited");
        }
        yield emit(`Check ${v} as a possible claw center.`, 1, { vertex: v });

        yield emit(
            `N(${v}) = {${neighborhood.join(", ")}} with ${neighborhood.length} neighbor(s).`,
            2,
            { vertex: v, degree: neighborhood.length },
        );

        let found = 0;
        for (let a = 0; a < neighborhood.length; a += 1) {
            for (let b = a + 1; b < neighborhood.length; b += 1) {
                for (let c = b + 1; c < neighborhood.length; c += 1) {
                    triple = [
                        neighborhood[a] as string,
                        neighborhood[b] as string,
                        neighborhood[c] as string,
                    ];
                    reset();
                    setNode(v, "comparing");
                    for (const u of triple) {
                        setNode(u, "highlight");
                    }
                    yield emit(`Triple (${triple.join(", ")}) inside N(${v}).`, 3, {
                        vertex: v,
                        triple: triple.join(","),
                    });

                    const [x, y, z] = triple as [string, string, string];
                    const xy = adjacent(x, y);
                    const yz = adjacent(y, z);
                    const zx = adjacent(z, x);
                    const pairwise = !xy && !yz && !zx;
                    yield emit(
                        `Edges ${x}-${y}: ${xy ? "yes" : "no"}, ${y}-${z}: ${yz ? "yes" : "no"}, ${z}-${x}: ${zx ? "yes" : "no"}.`,
                        4,
                        { vertex: v, triple: triple.join(","), pairwise },
                    );

                    if (pairwise) {
                        found += 1;
                        claws.push(`${v}:${x},${y},${z}`);
                        for (const u of [v, ...triple]) {
                            setNode(u, "error");
                        }
                        for (const edge of edges) {
                            const s = String(byId.get(edge.sourceId)?.value);
                            const t = String(byId.get(edge.targetId)?.value);
                            if ([v, ...triple].includes(s) && [v, ...triple].includes(t)) {
                                edge.state = "error";
                            }
                        }
                        yield emit(
                            `All three pairs are nonadjacent: ${v} is the center of a claw.`,
                            5,
                            { vertex: v, triple: triple.join(","), claw: true, found },
                        );
                    } else {
                        yield emit(
                            `At least one pair is adjacent, so this triple is not a claw.`,
                            5,
                            {
                                vertex: v,
                                triple: triple.join(","),
                                claw: false,
                                found,
                            },
                        );
                    }
                }
            }
        }

        reset();
        setNode(v, found > 0 ? "error" : "sorted");
        yield emit(
            found > 0
                ? `${v} is a claw center (${found} witness(es)).`
                : `${v} is safe: no independent triple in its neighborhood.`,
            6,
            { vertex: v, found },
        );
    }

    center = null;
    triple = [];
    reset();
    yield emit(
        claws.length === 0
            ? "Done: no claw exists – the graph is claw-free."
            : `Done: ${claws.length} claw(s) found – the graph is not claw-free.`,
        7,
        { clawFree: claws.length === 0, witnesses: claws },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A claw is a center with three mutually unrelated neighbors. To rule it out, inspect each vertex's neighborhood and ask whether any three of its members are pairwise nonadjacent. Claw-free graphs are surprisingly common: any line graph is claw-free, and many geometric intersection graphs are too.",
        invariants: [
            "The claw-free property is hereditary: induced subgraphs stay claw-free.",
            "A vertex of degree below 3 can never be a claw center.",
            "A found witness is a certificate that the graph is not claw-free.",
        ],
        correctness:
            "The algorithm enumerates exactly the triples of neighbors for every vertex and tests all three pairs. An independent triple together with the center is precisely an induced K(1,3), so every recorded claw is valid. If no triple passes for any vertex, no induced claw exists and the graph is claw-free.",
        complexityRationale:
            "For a vertex of degree d there are C(d, 3) triples and each test is constant time, giving O(Σ d^3) time overall. The adjacency sets and entity arrays use O(V + E) space.",
        uses: [
            "Recognizing line graphs and related intersection graphs",
            "Screening inputs for algorithms that are easier on claw-free graphs",
            "Studying independent sets and matchings in structured graph classes",
            "Teaching hereditary graph properties",
        ],
        references: [
            "Beineke, Characterizations of derived graphs (1970)",
            "Chudnovsky and Seymour, The structure of claw-free graphs (2005)",
            "Faudree, Flandrin, and Ryjáček, Claw-free graphs – a survey (1997)",
        ],
        workedExample:
            "A star K(1,3) has one claw at its center. Adding an edge between two leaves destroys that claw, because the leaves are no longer pairwise nonadjacent. A 5-cycle is claw-free: every neighborhood has only two vertices, so no triple exists at all.",
    },
    id: "claw-free-graph-recognition",
    name: "Claw-Free Graph Recognition",
    category: "graph",
    complexity: { time: "O(Σ d(v)^3)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "E"],
            C: ["A", "E"],
            D: ["A"],
            E: ["B", "C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the undirected graph",
        "for each vertex v",
        "N ← the neighbors of v",
        "for each triple a < b < c in N",
        "test whether a, b, c are pairwise nonadjacent",
        "if so, record the claw centered at v",
        "v is safe when no claw was recorded for it",
        "done: the graph is claw-free iff no claw was found",
    ],
};

export default module;
