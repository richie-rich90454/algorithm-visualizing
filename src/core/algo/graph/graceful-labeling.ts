/**
 * graceful-labeling.ts – Graceful Labeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graceful labeling of a graph with m edges assigns the vertices distinct
 * labels from 0 to m so that the absolute differences across the edges are
 * exactly the values 1 to m, each used once. The problem sits between graph
 * coloring and combinatorial design, and the famous graceful tree conjecture
 * asks whether every tree admits one. This module searches for a labeling by
 * backtracking with two used-sets: one for vertex labels and one for edge
 * differences.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((m + 1)^V * E) in the worst case
 *   Space: O(V + E + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Labeled vertices are GREEN (sorted); the current vertex is YELLOW.
 *   - Edges whose difference is fixed show that difference as their label.
 *   - A rejected candidate flashes RED (error) on the offending edge.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The vertex labels are all distinct, and so are the edge differences.
 *   - A graph needs at least V - 1 edges for a graceful labeling to exist,
 *     because V distinct vertex labels are drawn from m + 1 values.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const vertices = labels;
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const [u, list] of Object.entries(adjacency)) {
        for (const v of list) {
            if (u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    const m = pairs.length;

    const value = new Map<string, number>();
    const usedLabel = new Array<boolean>(m + 1).fill(false);
    const usedDiff = new Array<boolean>(m + 1).fill(false);

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const e of edges) {
            e.state = "idle";
            e.label = "";
        }
        for (const [u, v] of pairs) {
            const a = value.get(u);
            const b = value.get(v);
            if (a === undefined || b === undefined) continue;
            const d = Math.abs(a - b);
            for (const e of edges) {
                if (
                    (e.sourceId === `node-${u}` && e.targetId === `node-${v}`) ||
                    (e.sourceId === `node-${v}` && e.targetId === `node-${u}`)
                ) {
                    e.label = String(d);
                    e.state = "active";
                }
            }
        }
        return {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                assigned: value.size,
                differences: [...usedDiff]
                    .map((used, d) => (used ? d : -1))
                    .filter((d) => d > 0)
                    .join(","),
                ...extra,
            },
        };
    };

    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };

    for (const v of vertices) setN(v, "unvisited");
    yield snap(`m = ${m}; labels 0..${m} and differences 1..${m} are all unused.`, 0);
    step += 1;

    let solution: Record<string, number> | null = null;
    const MAX_STEPS = 20000;
    let capped = false;

    function* search(index: number): Generator<VisualFrame, boolean, unknown> {
        if (step > MAX_STEPS) {
            capped = true;
            return false;
        }
        if (index === vertices.length) {
            solution = Object.fromEntries(value);
            return true;
        }
        const v = vertices[index] as string;
        setN(v, "comparing");
        yield snap(`Label vertex ${v}.`, 1);
        step += 1;

        for (let candidate = 0; candidate <= m; candidate += 1) {
            if (usedLabel[candidate]) continue;
            yield snap(`Try label ${candidate} on ${v}.`, 2);
            step += 1;

            const diffs: Array<[string, number]> = [];
            const localDiffs = new Set<number>();
            let ok = true;
            for (const [u, w] of pairs) {
                let other = "";
                if (u === v) other = w;
                else if (w === v) other = u;
                else continue;
                const otherValue = value.get(other);
                if (otherValue === undefined) continue;
                const d = Math.abs(candidate - otherValue);
                diffs.push([other, d]);
                if (d === 0 || usedDiff[d] || localDiffs.has(d)) ok = false;
                localDiffs.add(d);
            }

            yield snap(
                diffs.length > 0
                    ? `Differences from ${v}: ${diffs.map(([o, d]) => `${o}=${d}`).join(", ")}.`
                    : `${v} has no labeled neighbor yet.`,
                3,
            );
            step += 1;

            if (!ok) {
                yield snap(`Label ${candidate} repeats a difference; reject it.`, 4, {
                    rejected: candidate,
                });
                step += 1;
                continue;
            }

            value.set(v, candidate);
            usedLabel[candidate] = true;
            for (const [, d] of diffs) usedDiff[d] = true;
            setN(v, "sorted");
            yield snap(`Keep label ${candidate} on ${v}.`, 4, { accepted: candidate });
            step += 1;

            if (yield* search(index + 1)) return true;

            for (const [, d] of diffs) usedDiff[d] = false;
            usedLabel[candidate] = false;
            value.delete(v);
            setN(v, "unvisited");
        }

        setN(v, "unvisited");
        return false;
    }

    yield* search(0);

    if (solution) {
        for (const v of vertices) setN(v, "sorted");
        yield snap(
            `Graceful labeling: ${vertices.map((v) => `${v}=${(solution as Record<string, number>)[v]}`).join(", ")}.`,
            5,
            {
                graceful: true,
                labeling: vertices.map((v) => (solution as Record<string, number>)[v]).join(","),
            },
        );
    } else if (capped) {
        yield snap(
            `Search budget of ${MAX_STEPS} steps exhausted; whether a graceful labeling exists is undecided.`,
            5,
            { graceful: "undecided", capped: true },
        );
    } else {
        yield snap("No graceful labeling exists for this graph.", 5, { graceful: false });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Squeeze the vertices onto the integer points 0 through m, where m is the edge count, and demand that the m edge lengths are exactly 1 through m. It is a perfect matching between edges and lengths, so the search assigns vertex labels one at a time and refuses any choice that repeats a length.",
        invariants: [
            "Every assigned vertex label is distinct.",
            "Every edge whose endpoints are both labeled has a distinct difference between 1 and m.",
            "The number of used differences equals the number of fully labeled edges.",
        ],
        correctness:
            "The search tries every unused label for the next vertex and prunes only when a difference is zero or already used. Any complete assignment it keeps therefore has distinct vertex labels and distinct edge differences 1..m, which is exactly a graceful labeling. Because it backtracks over every candidate, it finds one whenever one exists.",
        complexityRationale:
            "At each of V vertices the search may try up to m + 1 labels, and validating one candidate scans at most E edges. The worst case is therefore O((m + 1)^V * E) time. The label and difference arrays use O(V + E + m) space.",
        uses: [
            "Designing radio frequency assignments with distinct separations",
            "Constructing graceful trees for network addressing schemes",
            "Benchmarking backtracking and constraint propagation engines",
        ],
        references: [
            "Rosa, On certain valuations of the vertices of a graph, Theory of Graphs, 1967",
            "Gallian, A dynamic survey of graph labeling, Electronic Journal of Combinatorics",
        ],
        workedExample:
            "For the path A-B-C-D with three edges, label A=0, B=3, C=1, D=2. The differences are 3, 2, and 1, so every value from 1 to 3 appears exactly once and the labeling is graceful.",
    },
    id: "graceful-labeling",
    name: "Graceful Labeling",
    category: "graph",
    complexity: { time: "O((m + 1)^V * E)", space: "O(V + E + m)" },
    defaultInput: {
        graph: { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "let m be the edge count and mark every label unused",
        "assign labels to vertices one at a time",
        "for the next vertex, try each unused label from 0 to m",
        "compute the difference for each edge to an already labeled neighbor",
        "reject the label if a difference repeats or is zero, otherwise keep it and continue with the next vertex",
        "done: report a complete graceful labeling, or none",
    ],
};

export default module;
