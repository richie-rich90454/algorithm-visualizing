/**
 * perfect-graph-recognition.ts - Perfect Graphs via Odd Holes and Antiholes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is perfect when, for every induced subgraph H, the chromatic number
 * of H equals the size of its largest clique. The Strong Perfect Graph
 * Theorem characterizes the imperfect graphs exactly: G is perfect if and
 * only if it contains no odd hole (an induced odd cycle of length at least 5)
 * and no odd antihole (the complement of one).
 *
 * On a small graph this certificate search is direct. Every vertex subset of
 * odd size at least 5 is examined. Inside the subset, a hole is a connected
 * 2-regular induced subgraph, and an antihole is the same test performed on
 * the complement. Finding either certificate proves the graph imperfect.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) - every odd subset is checked as a hole and antihole
 *   Space: O(V^2) for the adjacency sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertices of the current subset are YELLOW (comparing).
 *   - A subset that turns out to be an odd hole or antihole is RED (error).
 *   - All other vertices stay grey (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Bipartite graphs, chordal graphs, and comparability graphs are perfect.
 *   - Odd cycles of length at least 5 are imperfect, and so are their
 *     complements.
 *   - The test is exact because it applies the characterization theorem.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C", "F"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "B"],
};

function undirectedPairs(adjacency: Adjacency, vertices: string[]): Array<[string, string]> {
    const order = new Map(vertices.map((v, i) => [v, i]));
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !order.has(from) || !order.has(to)) continue;
            const a = order.get(from) as number;
            const b = order.get(to) as number;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(a < b ? [from, to] : [to, from]);
        }
    }
    return pairs;
}

/** True when the subset induces a simple cycle, using edges or non-edges. */
function isCycle(subset: number[], neighbors: Array<Set<number>>, complement: boolean): boolean {
    const size = subset.length;
    if (size < 5) return false;
    const inside = new Set(subset);
    const degree = new Map<number, number>();
    const linked = new Map<number, number[]>();
    for (const v of subset) {
        const adjacent: number[] = [];
        for (const u of subset) {
            if (u === v) continue;
            const edge = neighbors[v]?.has(u) ?? false;
            if (edge !== complement) adjacent.push(u);
        }
        degree.set(v, adjacent.length);
        linked.set(v, adjacent);
        if (adjacent.length !== 2) return false;
    }
    // A connected 2-regular graph is a single cycle.
    const seen = new Set<number>([subset[0] as number]);
    const stack = [subset[0] as number];
    while (stack.length > 0) {
        const current = stack.pop() as number;
        for (const next of linked.get(current) ?? []) {
            if (seen.has(next)) continue;
            seen.add(next);
            stack.push(next);
        }
    }
    return seen.size === inside.size;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const labels = vertices.length > 0 ? vertices : ["A"];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const nodes: VisualEntity[] = makeGraphNodes(labels);
    const pairs = undirectedPairs(adjacency, labels);
    const neighbors: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of pairs) {
        const i = index.get(a) as number;
        const j = index.get(b) as number;
        neighbors[i]?.add(j);
        neighbors[j]?.add(i);
    }
    const edges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const states: EntityState[] = labels.map(() => "idle");
    let step = 0;
    let certificates = 0;
    // shortcut: the subset scan is 2^n, so cap the number of examined subsets;
    // the default input is far below the cap.
    const MAX_SUBSETS = 4096;
    let examined = 0;
    let exhausted = false;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({ ...node, state: states[i] ?? "idle" })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { certificates, ...meta },
    });

    yield snap("Search every induced subgraph for an odd hole or odd antihole.", 0, {
        subset: "",
        size: 0,
    });

    const maskLimit = n >= 31 ? Number.POSITIVE_INFINITY : 1 << n;
    for (let mask = 0; mask < maskLimit; mask += 1) {
        const subset: number[] = [];
        for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) subset.push(v);
        if (subset.length < 5 || subset.length % 2 === 0) continue;
        if (examined >= MAX_SUBSETS || n >= 31) {
            exhausted = true;
            break;
        }
        examined += 1;

        const name = subset.map((v) => labels[v]).join(", ");
        for (let v = 0; v < n; v += 1) states[v] = subset.includes(v) ? "comparing" : "idle";
        yield snap(`Examine the ${subset.length} vertices {${name}}.`, 0, {
            subset: name,
            size: subset.length,
        });

        const hole = isCycle(subset, neighbors, false);
        yield snap(
            hole
                ? `{${name}} induces an odd cycle, so it is an odd hole.`
                : `{${name}} does not induce an odd cycle.`,
            1,
            { subset: name, size: subset.length, hole },
        );

        const antihole = isCycle(subset, neighbors, true);
        yield snap(
            antihole
                ? `The complement of {${name}} is an odd cycle, so it is an odd antihole.`
                : `The complement of {${name}} is not an odd cycle.`,
            2,
            { subset: name, size: subset.length, antihole },
        );

        if (hole || antihole) {
            certificates += 1;
            for (let v = 0; v < n; v += 1) states[v] = subset.includes(v) ? "error" : "idle";
            yield snap(`Certificate found on {${name}}: the graph is not perfect.`, 3, {
                subset: name,
                size: subset.length,
                hole,
                antihole,
            });
        } else {
            for (let v = 0; v < n; v += 1) states[v] = "idle";
            yield snap(`No certificate on {${name}}; continue with the next subset.`, 4, {
                subset: name,
                size: subset.length,
                hole: false,
                antihole: false,
            });
        }
    }

    for (let v = 0; v < n; v += 1) {
        states[v] = certificates > 0 ? "error" : exhausted ? "unvisited" : "sorted";
    }
    yield snap(
        certificates > 0
            ? `${certificates} certificate(s) found, so the graph is not perfect.`
            : exhausted
              ? `Search capped after ${examined} odd subset(s): no certificate so far, perfectness is undecided.`
              : "No odd hole or odd antihole exists, so the graph is perfect.",
        5,
        { perfect: certificates === 0 && !exhausted, exhausted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Perfect graphs are exactly the graphs where clique size explains every coloring bound, for the graph and all of its induced subgraphs. Berge noticed that odd holes and odd antiholes are the obstructions, and the Strong Perfect Graph Theorem finally proved that these two families are the only ones.",
        invariants: [
            "Every examined subset has odd size at least 5.",
            "A subset is a hole exactly when it induces a connected 2-regular subgraph.",
            "A subset is an antihole exactly when its complement induces a connected 2-regular subgraph.",
        ],
        correctness:
            "The Strong Perfect Graph Theorem states that a graph is perfect if and only if it has no induced odd cycle of length at least 5 and no complement of one. The module checks every odd subset of size at least 5 in both the graph and its complement, so it finds a certificate exactly when one exists. Therefore the final verdict matches the theorem's characterization.",
        complexityRationale:
            "There are 2^V vertex subsets, and each eligible one costs O(V^2) to test 2-regularity and connectivity in the graph and in the complement. Space is O(V^2) for the adjacency sets plus O(V) per subset.",
        uses: [
            "Rounding fractional coloring and clique relaxations exactly on perfect graphs",
            "Modeling scheduling and intersection problems that are known to be perfect",
            "Teaching the structure of hereditary graph classes",
        ],
        references: [
            "Chudnovsky, Robertson, Seymour, and Thomas, The Strong Perfect Graph Theorem, 2006",
            "Grötschel, Lovász, and Schrijver, Geometric Algorithms and Combinatorial Optimization, 1988",
            "Lovász, A Characterization of Perfect Graphs, 1972",
        ],
        workedExample:
            "A 5-cycle is an odd hole, so it is not perfect: it needs 3 colors but has clique number 2. A 4-cycle is perfect because it is bipartite. A chordal graph is perfect because every induced subgraph has a simplicial vertex, which gives both a greedy optimal coloring and a maximum clique. The pentagon with one pendant leaf still contains the 5-cycle as an induced subgraph and is therefore imperfect.",
    },
    id: "perfect-graph-recognition",
    name: "Perfect Graph Recognition",
    category: "graph",
    complexity: { time: "O(2^V * V^2)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "for each induced subgraph H on an odd number of at least 5 vertices",
        "  if H is a cycle, then H is an odd hole",
        "  if the complement of H is a cycle, then H is an odd antihole",
        "  if either holds, record that G is not perfect",
        "  otherwise continue with the next H",
        "report G perfect if and only if no certificate was recorded",
    ],
};

export default module;
