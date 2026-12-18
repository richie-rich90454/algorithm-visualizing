/**
 * split-decomposition.ts - Find every split of a graph.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A split of a graph is a partition of its vertices into two nonempty parts A
 * and B such that the edges between the parts form a complete join: either
 * every vertex of A is adjacent to every vertex of B, or there are no edges
 * between them at all. Splits are the building blocks of split decomposition,
 * which writes a graph as a tree of prime and degenerate pieces. This module
 * enumerates every partition once, classifies it, and reports the nontrivial
 * splits and whether the graph is prime.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * V^2) - every bipartition is tested
 *   Space: O(V + E) for the graph plus O(2^V) for the recorded splits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate side A is ORANGE (visited), the side B is BLUE (active).
 *   - Cross edges light up CYAN (path) when they exist.
 *   - A recorded split turns both sides GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The complement of a split is the same split.
 *   - A complete join and an empty cut are the only two allowed cases.
 *   - A graph with no nontrivial split is prime.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Map<string, Set<string>>;

const MAX_VERTICES = 12;

function buildGraph(raw: Record<string, string[]>): { labels: string[]; adjacency: Adjacency } {
    const labels = [
        ...new Set([...Object.keys(raw), ...Object.values(raw).flat().map(String)]),
    ].sort();
    const adjacency: Adjacency = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [source, targets] of Object.entries(raw)) {
        for (const target of targets) {
            if (source === target || !adjacency.has(source) || !adjacency.has(target)) {
                continue;
            }
            adjacency.get(source)?.add(target);
            adjacency.get(target)?.add(source);
        }
    }
    return { labels, adjacency };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] };
    const { labels, adjacency } = buildGraph(raw);
    const anchor = labels[0] ?? "";
    const rest = labels.slice(1);

    const splits: Array<{ a: string[]; b: string[]; complete: boolean }> = [];
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        sideA: string[] = [],
        sideB: string[] = [],
        split: boolean = false,
    ): VisualFrame => {
        const entities = makeGraphNodes(labels).map((node) => {
            const id = String(node.value);
            let state: EntityState = "unvisited";
            if (sideA.includes(id)) {
                state = split ? "sorted" : "visited";
            } else if (sideB.includes(id)) {
                state = split ? "sorted" : "active";
            }
            return { ...node, state };
        });
        const edges: VisualEdge[] = [];
        for (const u of labels) {
            for (const v of adjacency.get(u) ?? []) {
                if (u >= v) continue;
                const cross =
                    (sideA.includes(u) && sideB.includes(v)) ||
                    (sideB.includes(u) && sideA.includes(v));
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: cross ? "path" : "idle",
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                splits: splits.map((entry) => `${entry.a.join("")}|${entry.b.join("")}`).sort(),
                ...meta,
            },
        };
    };

    yield snapshot(`Read a graph on ${labels.length} vertices.`, 0, { vertices: labels.length });
    step += 1;

    yield snapshot(
        `Anchor the enumeration at ${anchor || "none"} to visit each partition once.`,
        1,
        { anchor },
    );
    step += 1;

    if (labels.length > MAX_VERTICES) {
        yield snapshot(
            `Input has ${labels.length} vertices; the exact partition enumeration is capped at ${MAX_VERTICES}, so the splits are undecided.`,
            6,
            { splitCount: "undecided", prime: "undecided", capped: true },
        );
        return;
    }

    for (let mask = 0; mask < 1 << rest.length; mask += 1) {
        const sideA = [anchor, ...rest.filter((_, i) => (mask & (1 << i)) !== 0)].sort();
        const sideB = rest.filter((_, i) => (mask & (1 << i)) === 0).sort();
        if (anchor === "" || sideB.length === 0) {
            continue;
        }

        yield snapshot(
            `Test the partition A={${sideA.join(",")}} and B={${sideB.join(",")}}.`,
            2,
            {
                sizeA: sideA.length,
                sizeB: sideB.length,
            },
            sideA,
            sideB,
        );
        step += 1;

        let cross = 0;
        for (const u of sideA) {
            for (const v of sideB) {
                if (adjacency.get(u)?.has(v)) {
                    cross += 1;
                }
            }
        }
        yield snapshot(`Count ${cross} edge(s) between the two sides.`, 3, { cross }, sideA, sideB);
        step += 1;

        const complete = cross === sideA.length * sideB.length;
        yield snapshot(
            complete
                ? `${cross} equals ${sideA.length} times ${sideB.length}: every cross pair is an edge.`
                : `${cross} is less than ${sideA.length} times ${sideB.length}: not a complete join.`,
            4,
            { complete },
            sideA,
            sideB,
        );
        step += 1;

        const zero = cross === 0;
        yield snapshot(
            zero
                ? "No cross edge exists: the graph falls apart along this cut."
                : "There is at least one cross edge.",
            5,
            { disconnected: zero },
            sideA,
            sideB,
        );
        step += 1;

        if (complete || zero) {
            splits.push({ a: sideA, b: sideB, complete });
            yield snapshot(
                `Record the ${complete ? "join" : "cut"} split {${sideA.join(",")}}|{${sideB.join(",")}}.`,
                5,
                { recorded: true, complete },
                sideA,
                sideB,
                true,
            );
        } else {
            yield snapshot(
                "Discard the partition: it is neither a join nor a cut.",
                5,
                { recorded: false },
                sideA,
                sideB,
            );
        }
        step += 1;
    }

    const nontrivial = splits.filter((entry) => entry.a.length >= 2 && entry.b.length >= 2);
    yield snapshot(
        `Nontrivial splits: ${
            nontrivial
                .map((entry) => `{${entry.a.join(",")}}|{${entry.b.join(",")}}`)
                .join(" ")
                .trim() || "none"
        }. The graph is ${nontrivial.length === 0 ? "prime" : "not prime"}.`,
        6,
        {
            splitCount: splits.length,
            nontrivial: nontrivial.map((entry) => `${entry.a.join("")}|${entry.b.join("")}`).sort(),
            prime: nontrivial.length === 0,
        },
    );
}

const module: AlgorithmModule = {
    id: "split-decomposition",
    name: "Split Decomposition",
    category: "graph",
    complexity: { time: "O(2^V · V^2)", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["A", "C"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and its vertices",
        "pick the smallest label as the anchor",
        "for each subset A that contains the anchor and leaves a nonempty B",
        "count the edges between A and B",
        "mark the partition complete when every cross pair is an edge",
        "mark the partition disconnected when no cross edge exists; record it as a split when either mark holds, otherwise discard it",
        "report every recorded split and whether the graph is prime",
    ],
    education: {
        intuition:
            "A split cuts the graph into two parts that interact in the simplest possible way: fully or not at all. That is exactly the shape needed to glue two smaller graphs together, so splitting a graph along all of its splits peels it into indecomposable pieces. Enumerating partitions while fixing one anchor avoids testing each split twice.",
        invariants: [
            "The anchor is always in A, so each unordered partition is tested once.",
            "A partition is a split exactly when the cross-edge count is zero or the product of the side sizes.",
            "A split with a side of size one is trivial and does not affect primeness.",
        ],
        correctness:
            "Fix an unordered partition of the vertices. Exactly one of its two orientations contains the anchor, so the enumeration reaches it once. The cross-edge count is maximal only when every pair across the partition is an edge, and minimal only when none is, so the two tests identify precisely the join and cut cases that define a split. Filtering to sides of size at least two leaves the nontrivial splits, and a graph is prime by definition when it has none.",
        complexityRationale:
            "There are 2^(V-1) subsets after fixing the anchor, and each cross-edge count scans at most V^2 vertex pairs, giving O(2^V * V^2) time. The adjacency structure is O(V + E), and the split list holds at most O(2^V) entries.",
        uses: [
            "Decomposing a graph for dynamic programming on prime components",
            "Recognizing distance-hereditary and other structured graph classes",
            "Splitting a network into modules with simple interfaces",
        ],
        references: [
            "Cunningham, Decomposition of Directed Graphs, SIAM Journal on Algebraic and Discrete Methods 3 (1982)",
            "Brandstadt, Le and Spinrad, Graph Classes: A Survey, section on split decomposition",
        ],
        workedExample:
            "On the four-cycle A-B-C-D-A, the partition A={A,C} and B={B,D} has all four cross edges, so it is a join split and the cycle is not prime. The partition {A,B}|{C,D} has two cross edges out of four, so it is discarded.",
    },
};

export default module;
