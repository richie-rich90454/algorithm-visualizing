/**
 * defective-coloring.ts – Defective Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A defective coloring relaxes the usual rule that adjacent vertices must
 * differ. Each color class is allowed to induce a subgraph of maximum degree
 * at most d, so a handful of monochromatic edges are tolerated. Small d buys
 * far fewer colors than a proper coloring needs. The greedy sweep below gives
 * each vertex the first color that keeps both the vertex and its same-colored
 * neighbors within the defect budget, opening a fresh color when every open
 * one is saturated.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * E) – each vertex scans its neighbors once per open color
 *   Space: O(V + E) for the graph, colors, and per-color defect counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex under consideration is YELLOW (active).
 *   - Each color class gets its own palette entry (sorted / visited / comparing).
 *   - A monochromatic edge is drawn BLUE (path); a rejected color flashes RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every color class ends with maximum induced degree at most d.
 *   - d = 0 is exactly a proper greedy coloring.
 *   - The number of colors can be much smaller than the chromatic number.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const COLOR_STATES: EntityState[] = ["sorted", "visited", "comparing", "highlight", "pivot"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; defect?: number } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "D"],
        B: ["A", "C"],
        C: ["A", "B", "D"],
        D: ["A", "C", "E"],
        E: ["D", "F"],
        F: ["E"],
    };
    const defect = Math.max(0, Math.min(3, Math.floor(Number(task.defect ?? 1)) || 0));

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const indexOf = new Map(labels.map((label, i) => [label, i]));
    const neighbors = new Map<string, Set<string>>();
    for (const label of labels) {
        const set = new Set((adjacency[label] ?? []).filter((n) => indexOf.has(n)));
        neighbors.set(label, set);
    }
    const edgeAdjacency: Record<string, string[]> = {};
    for (const label of labels) {
        edgeAdjacency[label] = [...(neighbors.get(label) ?? [])].filter((n) => label < n).sort();
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(edgeAdjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const colorOf = new Map<string, number>();
    let colorCount = 0;
    let classDegree: number[][] = [];

    let step = 0;
    const snap = (
        message: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: message,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            defect,
            colors: colorCount,
            assignment: labels.map((l) => colorOf.get(l) ?? -1),
            maxClassDegree: classDegree.map((row) => Math.max(0, ...row)),
            ...extra,
        },
    });

    const paint = (current: string | null, candidate: number | null): void => {
        for (const node of nodes) {
            const c = colorOf.get(node.label);
            node.state =
                c === undefined
                    ? "unvisited"
                    : (COLOR_STATES[c % COLOR_STATES.length] as EntityState);
        }
        for (const edge of edges) edge.state = "idle";
        for (const edge of edges) {
            const u = edge.sourceId.slice(5);
            const v = edge.targetId.slice(5);
            if (colorOf.get(u) !== undefined && colorOf.get(u) === colorOf.get(v))
                edge.state = "path";
        }
        if (current) {
            const node = byId.get(`node-${current}`);
            if (node) node.state = "active";
        }
        if (candidate !== null) {
            for (const edge of edges) {
                const a = edge.sourceId.slice(5);
                const b = edge.targetId.slice(5);
                if (
                    (a === current && colorOf.get(b) === candidate) ||
                    (b === current && colorOf.get(a) === candidate)
                ) {
                    edge.state = "swapped";
                }
            }
        }
    };

    paint(null, null);
    yield snap(
        `Defective coloring with defect bound d = ${defect}: no color class may exceed degree ${defect}.`,
        0,
    );
    step += 1;

    for (const v of labels) {
        paint(v, null);
        yield snap(
            `Coloring ${v}; ${neighbors.get(v)?.size ?? 0} neighbor(s) constrain the choice.`,
            1,
        );
        step += 1;

        let chosen = -1;
        for (let c = 0; c < colorCount; c += 1) {
            const same = [...(neighbors.get(v) ?? [])].filter((u) => colorOf.get(u) === c);
            paint(v, c);
            const vDegree = same.length;
            const saturated = same.some(
                (u) => (classDegree[c]?.[indexOf.get(u) ?? 0] ?? 0) >= defect,
            );
            yield snap(
                `Color ${c}: ${v} would have ${vDegree} same-colored neighbor(s)${saturated ? ", and one is already saturated" : ""}.`,
                2,
            );
            step += 1;
            if (vDegree <= defect && !saturated) {
                chosen = c;
                yield snap(`Assign ${v} to color ${c}.`, 4);
                step += 1;
                break;
            }
            yield snap(`Reject color ${c} for ${v}: the defect bound would be exceeded.`, 3);
            step += 1;
        }
        if (chosen === -1) {
            chosen = colorCount;
            colorCount += 1;
            classDegree.push(new Array(labels.length).fill(0));
            paint(v, chosen);
            yield snap(`Every open color is saturated for ${v}; open a new color ${chosen}.`, 5);
            step += 1;
        }

        const same = [...(neighbors.get(v) ?? [])].filter((u) => colorOf.get(u) === chosen);
        colorOf.set(v, chosen);
        classDegree[chosen][indexOf.get(v) ?? 0] = same.length;
        for (const u of same) classDegree[chosen][indexOf.get(u) ?? 0] += 1;
    }

    paint(null, null);
    const maxDegree = Math.max(0, ...classDegree.map((row) => Math.max(0, ...row)));
    yield snap(
        `Finished: ${colorCount} color(s), maximum induced class degree ${maxDegree} (bound ${defect}).`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "defective-coloring",
    name: "Defective Coloring",
    category: "graph",
    complexity: { time: "O(V * E)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "D"],
            B: ["A", "C"],
            C: ["A", "B", "D"],
            D: ["A", "C", "E"],
            E: ["D", "F"],
            F: ["E"],
        },
        defect: 1,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "d ← defect bound; each color class may reach degree at most d",
        "for each vertex v in a fixed order:",
        "  for each open color c, count v's neighbors already colored c",
        "  keep c only if that count ≤ d and no such neighbor is saturated",
        "  assign v the first admissible color",
        "  if none is admissible, open a new color for v",
        "done: every color class has maximum degree ≤ d",
    ],
    education: {
        intuition:
            "Defective coloring trades strictness for compactness. Instead of forbidding monochromatic edges, it caps how many can touch any single vertex inside one color class. Allowing a little same-color clustering often collapses many colors into a few, which is useful when a small number of conflicts is tolerable.",
        invariants: [
            "After each assignment every color class induces a subgraph of maximum degree at most d.",
            "A vertex is never placed into a color where it would exceed the defect budget.",
            "Opening a new color is always safe because a singleton class has degree zero.",
            "Previously assigned vertices keep their colors; only the counters grow.",
        ],
        correctness:
            "When v joins color c, v's same-colored degree becomes the number of its c-colored neighbors, and each of those neighbors gains one. The greedy accepts c only if the first count is at most d and no neighbor already sits at d, so the invariant is preserved. If no color qualifies, a fresh color has an empty class, so adding v keeps degree zero. By induction every class respects the bound at termination.",
        complexityRationale:
            "Each vertex is processed once and, for each open color, scans its neighbor list, giving O(V * E) time in the worst case. The graph, color map, and per-color degree counters each need O(V + E) space.",
        uses: [
            "Clustering a graph with a few tolerated conflicts",
            "Register allocation where a small number of spills is acceptable",
            "Frequency assignment with bounded interference",
            "A building block for distributed and parallel coloring",
        ],
        references: [
            "Cowen, Cowen, and Woodall, Defective Colorings of Graphs in Surfaces, 1986",
            "Eaton and Hull, Defective List Colorings of Planar Graphs, 1999",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, greedy coloring",
        ],
        workedExample:
            "On a triangle with d = 1, the first vertex takes color 0. The second takes color 1 because two same-colored neighbors would exceed the budget. The third has one neighbor in each color, so it joins color 0, giving one monochromatic edge. The class degree of color 0 is exactly 1, meeting the bound with only two colors instead of three.",
    },
};

export default module;
