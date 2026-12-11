/**
 * chain-graph-recognition.ts – Chain Graph Recognition by Nested Neighborhoods
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chain graph is a bipartite graph with no induced 2K2, two disjoint edges
 * and no other edge between them. Equivalently, the neighborhoods of the
 * vertices on each side can be totally ordered by inclusion. This module
 * two-colors the graph, sorts each side by degree, and checks that every
 * neighborhood is contained in the next one. One missing neighbor is a
 * certificate that the neighborhoods are not nested.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + V log V) after sorting the two sides
 *   Space: O(V + E) for colors, sides, and adjacency sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Color class 0 is ORANGE (sorted); color class 1 is BLUE (visited).
 *   - The two vertices being compared are YELLOW (comparing).
 *   - A missing neighbor, the 2K2 witness, is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Chain graphs are exactly the bipartite 2K2-free graphs.
 *   - Every induced subgraph of a chain graph is a chain graph.
 *   - If both sides have nested neighborhoods, the degree order is a
 *     witness ordering for the whole graph.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_GRAPH: Record<string, string[]> = {
    x1: ["y1"],
    x2: ["y1", "y2"],
    x3: ["y1", "y2", "y3"],
    y1: ["x1", "x2", "x3"],
    y2: ["x2", "x3"],
    y3: ["x3"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const neighborSet = (vertex: string): Set<string> =>
        new Set((adjacency[vertex] ?? []).map(String));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
        missing: string | null = null,
    ): VisualFrame => {
        for (const node of nodes) {
            const vertex = node.label;
            if (missing === vertex) node.state = "error";
            else if (highlight.includes(vertex)) node.state = "comparing";
            else if (color.get(vertex) === 0) node.state = "sorted";
            else if (color.get(vertex) === 1) node.state = "visited";
            else node.state = "unvisited";
        }
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: makeGraphEdges(adjacency).map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const color = new Map<string, number>();
    let bipartite = true;
    yield snap("Start two-coloring the graph breadth-first.", 0);
    step += 1;
    for (const start of labels) {
        if (color.has(start)) continue;
        color.set(start, 0);
        const queue: string[] = [start];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) break;
            for (const raw of adjacency[current] ?? []) {
                const next = String(raw);
                if (!color.has(next)) {
                    color.set(next, 1 - (color.get(current) ?? 0));
                    queue.push(next);
                    yield snap(
                        `Color ${next} with ${1 - (color.get(current) ?? 0)} opposite to ${current}.`,
                        0,
                        {
                            colored: color.size,
                        },
                    );
                    step += 1;
                } else if (color.get(next) === color.get(current)) {
                    bipartite = false;
                    yield snap(
                        `Edge ${current}–${next} joins equal colors, so the graph is not bipartite.`,
                        0,
                        {
                            conflict: `${current}–${next}`,
                        },
                        [current, next],
                        next,
                    );
                    step += 1;
                }
            }
        }
    }

    const sideX = labels.filter((vertex) => color.get(vertex) === 0);
    const sideY = labels.filter((vertex) => color.get(vertex) === 1);
    yield snap(`Bipartition: X = [${sideX.join(", ")}], Y = [${sideY.join(", ")}].`, 1, {
        bipartite,
        sideX: sideX.join(","),
        sideY: sideY.join(","),
    });
    step += 1;

    const ordered = (side: string[]): string[] =>
        [...side].sort((a, b) => neighborSet(a).size - neighborSet(b).size || a.localeCompare(b));

    let nested = true;
    let witness: { previous: string; current: string; missing: string } | null = null;
    for (const [sideIndex, side] of [sideX, sideY].entries()) {
        const sorted = ordered(side);
        yield snap(
            `Sort side ${sideIndex === 0 ? "X" : "Y"} by degree: [${sorted.join(", ")}].`,
            2,
            {
                side: sideIndex === 0 ? "X" : "Y",
                order: sorted.join(","),
            },
        );
        step += 1;
        for (let i = 1; i < sorted.length; i += 1) {
            const previous = sorted[i - 1];
            const current = sorted[i];
            const before = neighborSet(previous);
            const after = neighborSet(current);
            let missing: string | null = null;
            for (const neighbor of before) {
                if (!after.has(neighbor)) {
                    missing = neighbor;
                    break;
                }
            }
            yield snap(
                missing
                    ? `N(${previous}) is not contained in N(${current}): ${missing} is missing.`
                    : `N(${previous}) ⊆ N(${current}).`,
                3,
                { previous, current, nested: missing === null },
                [previous, current],
                missing,
            );
            step += 1;
            if (missing !== null) {
                nested = false;
                witness = { previous, current, missing };
                yield snap(
                    `Witness: ${previous} and ${current} form a 2K2 with ${missing}.`,
                    4,
                    {
                        previous,
                        current,
                        missing,
                    },
                    [previous, current],
                    missing,
                );
                step += 1;
                break;
            }
        }
        if (!nested) break;
        yield snap(
            `Side ${sideIndex === 0 ? "X" : "Y"} is fully nested; continue with the other side.`,
            5,
            {
                side: sideIndex === 0 ? "X" : "Y",
            },
        );
        step += 1;
    }

    const chain = bipartite && nested;
    if (witness === null) {
        yield snap("No missing neighbor was found, so the nesting checks pass on both sides.", 4, {
            nested: true,
            bipartite,
        });
        step += 1;
    }
    yield snap(
        chain
            ? "Done: both sides are nested, so the graph is a chain graph."
            : witness
              ? `Done: not a chain graph; the 2K2 witness is ${witness.previous}–${witness.missing}–${witness.current}.`
              : "Done: the graph is not bipartite, so it is not a chain graph.",
        6,
        {
            chain,
            bipartite,
            sideX: sideX.join(","),
            sideY: sideY.join(","),
        },
    );
}

const module: AlgorithmModule = {
    id: "chain-graph-recognition",
    name: "Chain Graph Recognition",
    category: "graph",
    complexity: { time: "O(V + E + V log V)", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "two-color the graph; if that fails it is not a chain graph",
        "split the vertices into the two color classes X and Y",
        "sort X and Y by degree, smallest first",
        "for each consecutive pair, check N(prev) ⊆ N(next)",
        "if a neighbor is missing, the neighborhoods are not nested",
        "repeat for both sides",
        "done: chain graph exactly when both sides are nested",
    ],
    education: {
        intuition:
            "A chain graph is a bipartite graph whose neighborhoods line up like nested boxes: as degree grows, the neighbor set only gains elements. The forbidden pattern is an induced 2K2, two separate edges with nothing between them. Sorting by degree and checking inclusion turns that structural definition into a linear scan.",
        invariants: [
            "Every vertex in X has color 0 and every vertex in Y has color 1, unless the graph is not bipartite.",
            "After sorting, if N(prev) ⊆ N(next) holds for every consecutive pair then the whole side is totally ordered by inclusion.",
            "Any missing neighbor found during a check is the corner of an induced 2K2.",
        ],
        correctness:
            "If both sides are nested, suppose there were an induced 2K2 with edges a–b and c–d. Then a and c lie on the same side with incomparable neighborhoods, contradicting nestedness. Conversely, if some side has two vertices u, v with N(u) ⊄ N(v) and N(v) ⊄ N(u), pick x in N(u) \\ N(v) and y in N(v) \\ N(u); the edges u–x and v–y have no cross edges, an induced 2K2. Checking consecutive pairs after sorting by degree suffices because inclusion chains are totally ordered by size.",
        complexityRationale:
            "Bipartitioning with BFS touches each vertex and edge once. Sorting the two sides costs O(V log V), and each inclusion check scans a neighborhood, for O(E) total across the checks. Colors, sides, and adjacency sets use O(V + E) space.",
        uses: [
            "Recognizing difference graphs in preference modeling",
            "Testing dominance structures in bipartite ecological and social networks",
            "A building block for threshold and split graph recognition",
        ],
        references: [
            "Yannakakis, 'The Complexity of the Partial Order Dimension Problem', SIAM Journal on Algebraic Discrete Methods (1982)",
            "Brandstädt, Le, and Spinrad, Graph Classes: A Survey (1999)",
            "Golumbic, Algorithmic Graph Theory and Perfect Graphs (2004)",
        ],
        workedExample:
            "Take X = {x1, x2, x3} and Y = {y1, y2, y3} with N(x1) = {y1}, N(x2) = {y1, y2}, N(x3) = {y1, y2, y3}. Sorting by degree gives x1, x2, x3 and the inclusions {y1} ⊆ {y1, y2} ⊆ {y1, y2, y3} all hold. On the Y side the neighbors are {x1, x2, x3}, {x2, x3}, {x3}, which are nested in the reverse order. The graph is a chain graph.",
    },
};

export default module;
