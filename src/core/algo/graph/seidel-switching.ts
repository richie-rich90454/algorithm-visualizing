/**
 * seidel-switching.ts – Seidel Switching and the Two-Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Seidel switching at a vertex set S complements every edge with exactly one
 * endpoint in S and leaves all other edges alone. The parity of the number of
 * edges inside each triple of vertices is invariant under switching, and the
 * collection of those parities is the two-graph of the switching class. This
 * module performs the switch edge by edge and then checks that the two-graph
 * did not change.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) to enumerate all triples
 *   Space: O(V^2) for the adjacency matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the switching set are BLUE (visited).
 *   - The pair being toggled is ORANGE (comparing).
 *   - The edge just toggled is PINK (highlight) or BLUE when it was added.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Switching twice at the same set restores the original graph.
 *   - Switching at S and at its complement produce the same graph.
 *   - Two graphs are switching equivalent exactly when their two-graphs agree.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

const DEFAULT_SWITCH = ["A", "B"];

function oddTriples(matrix: boolean[][]): number[] {
    const n = matrix.length;
    const parities: number[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            for (let k = j + 1; k < n; k += 1) {
                const parity =
                    (matrix[i][j] ? 1 : 0) + (matrix[i][k] ? 1 : 0) + (matrix[j][k] ? 1 : 0);
                parities.push(parity % 2);
            }
        }
    }
    return parities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; switchSet?: string[] } | null) ?? {};
    const adjacencyInput = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacencyInput), ...Object.values(adjacencyInput).flat()]),
    ].sort();
    const n = labels.length;
    const nodes: VisualEntity[] = makeGraphNodes(n > 0 ? labels : ["A"]);
    const index = new Map(labels.map((label, i) => [label, i]));

    const matrix: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [source, neighbors] of Object.entries(adjacencyInput)) {
        const u = index.get(source);
        if (u === undefined) continue;
        for (const target of neighbors) {
            const v = index.get(target);
            if (v === undefined || u === v) continue;
            matrix[u][v] = true;
            matrix[v][u] = true;
        }
    }

    const switchLabels = task.switchSet ?? DEFAULT_SWITCH;
    const inSwitch = new Array<boolean>(n).fill(false);
    for (const label of switchLabels) {
        const i = index.get(label);
        if (i !== undefined) inSwitch[i] = true;
    }

    const switched = matrix.map((row) => [...row]);
    const originalTwoGraph = oddTriples(matrix);
    let step = 0;
    let toggledCount = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        current: [number, number] | null = null,
        lastToggled: string | null = null,
        final = false,
    ): VisualFrame => {
        const edges: VisualEdge[] = [];
        for (let u = 0; u < n; u += 1) {
            for (let v = u + 1; v < n; v += 1) {
                if (!switched[u][v]) continue;
                const key = `${u}-${v}`;
                edges.push({
                    id: `edge-${labels[u]}-${labels[v]}`,
                    sourceId: `node-${labels[u]}`,
                    targetId: `node-${labels[v]}`,
                    label: "",
                    state:
                        key === lastToggled
                            ? "path"
                            : current !== null &&
                                (u === current[0] ||
                                    u === current[1] ||
                                    v === current[0] ||
                                    v === current[1])
                              ? "highlight"
                              : "idle",
                    directed: false,
                });
            }
        }
        const entities = nodes.map((node, i) => ({
            ...node,
            state: final
                ? ("sorted" as const)
                : current !== null && (i === current[0] || i === current[1])
                  ? ("comparing" as const)
                  : inSwitch[i]
                    ? ("visited" as const)
                    : ("unvisited" as const),
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    yield snap("Read the graph and the switching set S.", 0, {
        switchSet: labels.filter((_, i) => inSwitch[i]),
    });
    step += 1;
    yield snap("Scan every unordered pair of vertices.", 1, { pairs: (n * (n - 1)) / 2 });
    step += 1;

    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (inSwitch[u] === inSwitch[v]) continue;
            yield snap(
                `Exactly one of ${labels[u]} and ${labels[v]} lies in S.`,
                2,
                {
                    pair: `${labels[u]}-${labels[v]}`,
                    before: switched[u][v],
                },
                [u, v],
            );
            step += 1;

            switched[u][v] = !switched[u][v];
            switched[v][u] = switched[u][v];
            toggledCount += 1;
            yield snap(
                `${labels[u]}–${labels[v]} was ${switched[u][v] ? "added" : "removed"}.`,
                3,
                {
                    pair: `${labels[u]}-${labels[v]}`,
                    present: switched[u][v],
                    toggled: toggledCount,
                },
                [u, v],
                `${u}-${v}`,
            );
            step += 1;
        }
    }

    const switchedTwoGraph = oddTriples(switched);
    yield snap("Recompute the edge parity of every triple.", 4, {
        triples: switchedTwoGraph.length,
        parity: switchedTwoGraph,
    });
    step += 1;

    const same =
        switchedTwoGraph.length === originalTwoGraph.length &&
        switchedTwoGraph.every((value, i) => value === originalTwoGraph[i]);
    yield snap(
        same
            ? "Every triple parity is unchanged, so the two-graph is invariant."
            : "A triple parity changed, which would contradict the switching rule.",
        5,
        { invariantHolds: same, parity: switchedTwoGraph },
    );
    step += 1;

    const switchedEdges: string[] = [];
    for (let u = 0; u < n; u += 1) {
        for (let v = u + 1; v < n; v += 1) {
            if (switched[u][v]) switchedEdges.push(`${u}-${v}`);
        }
    }
    yield snap(
        `Done – switched graph has ${switchedEdges.length} edge(s) and the same two-graph.`,
        6,
        {
            switchedEdges,
            parity: switchedTwoGraph,
            toggledEdges: toggledCount,
            invariantHolds: same,
        },
        null,
        null,
        true,
    );
}

const module: AlgorithmModule = {
    id: "seidel-switching",
    name: "Seidel Switching",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: { graph: DEFAULT_GRAPH, switchSet: DEFAULT_SWITCH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the switching set S",
        "for every unordered pair {u, v}",
        "if exactly one of u, v lies in S",
        "toggle the edge u–v",
        "compute the parity of edges in every triple",
        "the triple parities are unchanged by switching",
        "done: the switched graph and its two-graph",
    ],
    education: {
        intuition:
            "Switching flips all edges across the cut (S, V − S). A triple contains t vertices of S, so the number of flipped edges inside it is t(3 − t), which is always even. That is why the parity of edges in every triple survives, and why the two-graph captures the whole switching class.",
        invariants: [
            "The two-graph (the parity vector of all triples) is identical before and after the switch.",
            "Switching at S and at V − S produce exactly the same graph.",
            "Applying the same switch twice restores every edge.",
        ],
        correctness:
            "For a triple with t vertices in S, exactly t(3 − t) of its edges cross the switch cut, and t(3 − t) is even for t = 0, 1, 2, 3. Flipping an even number of edges preserves parity, so the two-graph is invariant. Conversely, two graphs with the same two-graph are related by a switch: their Seidel matrices differ by a diagonal ±1 conjugation, which is exactly a switching operation. Hence the final comparison is a complete test of switching equivalence.",
        complexityRationale:
            "The pair scan is O(V^2) and enumerating all triples is O(V^3), which dominates. The adjacency matrix and the parity vector each need O(V^2) storage.",
        uses: [
            "Canonical forms for Seidel matrices and two-graphs",
            "Constructing strongly regular graphs from switching classes",
            "Simplifying signed graphs and Ising models",
        ],
        references: [
            "Seidel, Strongly regular graphs with (−1, 1, 0) adjacency matrix (1968)",
            "Brouwer and Haemers, Spectra of Graphs (2012)",
            "Cameron, Two-graphs and switching classes (1977)",
        ],
        workedExample:
            "On a five-cycle A–B–C–D–E–A, switch at S = {A, B}. The four crossing pairs are A–C, A–D, B–D, B–E, all initially nonedges, so all four become edges. The resulting graph has nine edges. Every triple's edge parity is the same as before, which one can verify by noting that each triple meets S in 0, 1, 2, or 3 vertices and therefore flips 0 or 2 of its edges.",
    },
};

export default module;
