/**
 * distinguishing-coloring.ts - Smallest coloring that breaks every symmetry.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A coloring is distinguishing when the only automorphism of the graph that
 * preserves it is the identity. Equivalently, no non-identity permutation of
 * the vertices both preserves adjacency and maps every vertex to one of its own
 * color. This module searches colorings in a fixed vertex order with the
 * smallest color first, checks every complete coloring against all vertex
 * permutations, and grows the color budget until one survives. The smallest
 * such budget is the distinguishing number.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * V! * V) in the worst case for a budget k
 *   Space: O(V + E) for the graph plus O(V) for the coloring
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - Colored vertices are GREEN (sorted) with their color in the metadata.
 *   - A coloring rejected by an automorphism flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A distinguishing coloring need not be proper.
 *   - One color distinguishes a graph only when it is asymmetric.
 *   - The distinguishing number is at most the number of vertices.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Map<string, Set<string>>;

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

function permutations(items: string[]): string[][] {
    if (items.length <= 1) {
        return [items];
    }
    const out: string[][] = [];
    for (let i = 0; i < items.length; i += 1) {
        const head = items[i] as string;
        const rest = [...items.slice(0, i), ...items.slice(i + 1)];
        for (const tail of permutations(rest)) {
            out.push([head, ...tail]);
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? { A: ["B"], B: ["C"], C: ["D"] };
    const { labels, adjacency } = buildGraph(raw);
    const order = [...labels];

    const MAX_VERTICES = 8;
    const allPermutations =
        order.length > MAX_VERTICES
            ? []
            : permutations(order).filter((p) => p.some((v, i) => v !== order[i]));
    const preservesEdges = new Map<string, boolean>();
    for (const p of allPermutations) {
        const image = new Map(order.map((v, i) => [v, p[i] as string]));
        let ok = true;
        for (const u of order) {
            for (const v of adjacency.get(u) ?? []) {
                if (!adjacency.get(image.get(u) as string)?.has(image.get(v) as string)) {
                    ok = false;
                    break;
                }
            }
            if (!ok) break;
        }
        preservesEdges.set(JSON.stringify(p), ok);
    }

    const colors = new Map<string, number>();
    let best: Map<string, number> | null = null;
    let step = 0;

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
        error: string[] = [],
    ): VisualFrame => {
        const entities = makeGraphNodes(order).map((node) => {
            const id = String(node.value);
            const color = colors.get(id);
            const state: EntityState = error.includes(id)
                ? "error"
                : highlight.includes(id)
                  ? "comparing"
                  : color === undefined
                    ? "unvisited"
                    : "sorted";
            return { ...node, state, metadata: { ...node.metadata, color: color ?? -1 } };
        });
        const edges: VisualEdge[] = [];
        for (const u of order) {
            for (const v of adjacency.get(u) ?? []) {
                if (u < v) {
                    edges.push({
                        id: `edge-${u}-${v}`,
                        sourceId: `node-${u}`,
                        targetId: `node-${v}`,
                        label: "",
                        state: "idle",
                        directed: false,
                    });
                }
            }
        }
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { colors: Object.fromEntries([...colors].sort()), ...meta },
        };
    };

    yield snapshot(
        `Read the graph on ${order.length} vertices and list its ${allPermutations.length} non-identity permutations.`,
        0,
        {
            vertices: order.length,
            permutations: allPermutations.length,
        },
    );
    step += 1;

    if (order.length > MAX_VERTICES) {
        yield snapshot(
            `Input has ${order.length} vertices; the exhaustive symmetry-breaking search is capped at ${MAX_VERTICES}.`,
            0,
            { capped: true },
        );
        return;
    }

    const offending = (): string[] | null => {
        for (const p of allPermutations) {
            if (!preservesEdges.get(JSON.stringify(p))) {
                continue;
            }
            if (p.every((v, i) => colors.get(v) === colors.get(order[i] as string))) {
                return p;
            }
        }
        return null;
    };

    function* search(
        index: number,
        used: number,
        budget: number,
    ): Generator<VisualFrame, boolean, unknown> {
        if (index === order.length) {
            yield snapshot("Every vertex is colored, so test every permutation.", 3, { budget });
            step += 1;
            const bad = offending();
            if (bad === null) {
                best = new Map(colors);
                yield snapshot("No non-identity permutation preserves both edges and colors.", 4, {
                    budget,
                    rejected: false,
                });
                step += 1;
                yield snapshot(`Keep this coloring with ${budget} color(s).`, 6, { budget });
                step += 1;
                return true;
            }
            yield snapshot(
                `Permutation ${bad.join(" -> ")} preserves edges and colors, so reject the coloring.`,
                4,
                { budget, rejected: true, witness: bad.join("") },
                [],
                [...bad],
            );
            step += 1;
            return false;
        }

        const v = order[index] as string;
        for (let color = 0; color <= used && color < budget; color += 1) {
            yield snapshot(`Try color ${color} for ${v}.`, 1, { vertex: v, color, budget }, [v]);
            step += 1;
            colors.set(v, color);
            yield snapshot(`Assign ${v}=${color}.`, 2, { vertex: v, color }, [v]);
            step += 1;
            if (yield* search(index + 1, Math.max(used, color + 1), budget)) {
                return true;
            }
            colors.delete(v);
            yield snapshot(`Undo ${v}=${color} and try another color.`, 5, { vertex: v, color }, [
                v,
            ]);
            step += 1;
        }
        return false;
    }

    let answer = 0;
    for (let budget = 1; budget <= Math.max(1, order.length); budget += 1) {
        colors.clear();
        yield snapshot(`Raise the budget to ${budget} color(s) and restart.`, 7, { budget });
        step += 1;
        if (yield* search(0, 0, budget)) {
            answer = budget;
            break;
        }
    }

    if (best !== null) {
        colors.clear();
        for (const [id, color] of best as Map<string, number>) {
            colors.set(id, color);
        }
    }
    yield snapshot(
        `Distinguishing number ${answer}: ${order.map((id) => `${id}=${colors.get(id) ?? -1}`).join(", ")}.`,
        8,
        {
            distinguishingNumber: answer,
            coloring: [...colors].sort().map(([id, c]) => `${id}:${c}`),
        },
    );
}

const module: AlgorithmModule = {
    id: "distinguishing-coloring",
    name: "Distinguishing Coloring",
    category: "graph",
    complexity: { time: "O(k^V · V! · V)", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B"], B: ["C"], C: ["D"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and enumerate its non-identity permutations",
        "try the smallest color for the next vertex",
        "assign the color and continue",
        "when every vertex is colored, test every permutation",
        "reject the coloring if a non-identity permutation preserves edges and colors",
        "otherwise keep it: it is distinguishing",
        "undo the color and try another, or backtrack",
        "raise the color budget when nothing survives",
        "report the distinguishing number and the coloring",
    ],
    education: {
        intuition:
            "A symmetry of a graph relabels vertices without changing edges. A coloring breaks a symmetry when that relabeling cannot keep every vertex on its own color. So the question becomes: how few colors are needed to destroy every non-identity symmetry at once?",
        invariants: [
            "Colors are tried in nondecreasing order, so only partitions, not permutations of color names, are explored.",
            "A coloring is accepted only after every non-identity permutation has been checked.",
            "Adjacency preservation is precomputed once per permutation.",
        ],
        correctness:
            "The definition of distinguishing is exactly the absence of a non-identity color-preserving automorphism, and the search tests that condition literally for every permutation. The canonical color order explores every partition of the vertices into at most k classes up to renaming, so if any k-coloring is distinguishing the search finds one. Hence the first budget that succeeds is the distinguishing number.",
        complexityRationale:
            "A complete coloring tests up to V! permutations, and each test compares V positions and O(E) edges, while the search may visit up to k^V colorings in the worst case. The graph and the color map use O(V + E) and O(V) space; the permutation table is O(V! · V).",
        uses: [
            "Symmetry breaking in graph canonization and isomorphism tools",
            "Assigning asymmetric identifiers to nodes of a symmetric network",
            "Teaching the difference between proper coloring and symmetry-breaking coloring",
        ],
        references: [
            "Albertson and Collins, Symmetry Breaking in Graphs, Electronic Journal of Combinatorics 3 (1996)",
            "Babai, Automorphism Groups, Isomorphism, Reconstruction, Handbook of Combinatorics (1995)",
        ],
        workedExample:
            "On the path A-B-C-D the only non-identity automorphism is the reflection A<->D, B<->C. Coloring A=0, B=0, C=0, D=1 breaks it, because A and D receive different colors, so the distinguishing number is two.",
    },
};

export default module;
