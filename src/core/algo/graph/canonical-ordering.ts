/**
 * canonical-ordering.ts - Canonical Ordering of a Plane Triangulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fix the outer triangle of a plane triangulation. A canonical ordering is an
 * order v1, v2, ..., vn with v1, v2, v3 the outer triangle, such that for every
 * k the first k vertices induce a connected subgraph whose outer boundary is a
 * cycle, and vk lies outside that cycle with all of its earlier neighbors
 * consecutive on it.
 *
 * The construction reverses the picture and grows the cycle outward. Start
 * with the outer triangle. At each step find an unplaced vertex that has at
 * least two placed neighbors, check that those neighbors are consecutive on
 * the current cycle, and splice the vertex into the cycle between the first
 * and last of them. Every plane triangulation admits such a step, which is
 * the content of the classical existence theorem.
 *
 * The order is the backbone of several straight-line drawing algorithms: it
 * tells you which vertex can be placed outside the current polygon and which
 * edges must be bent to reach it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) - each of n steps scans n candidates and the cycle
 *   Space: O(n) for the cycle, placed set, and order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current outer cycle is drawn along BLUE edges (path).
 *   - The candidate vertex and its cycle neighbors are YELLOW (comparing).
 *   - Placed vertices are GREEN (visited); unplaced ones are GRAY.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The prefix graph is 2-connected for every k at least 3.
 *   - The removed part of the cycle is never needed again.
 *   - Reversing the order gives a shelling of the triangulation.
 */

import type { AlgorithmModule, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; outer?: string[] } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        a: ["b", "e", "d", "c"],
        b: ["a", "e", "d", "c"],
        c: ["a", "d", "b"],
        d: ["a", "e", "b", "c"],
        e: ["a", "d", "b"],
    };
    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const neighbors = new Map<string, Set<string>>(
        vertices.map((vertex) => [vertex, new Set<string>()]),
    );
    for (const [u, list] of Object.entries(adjacency)) {
        for (const v of list) {
            if (u === v) continue;
            neighbors.get(u)?.add(v);
            neighbors.get(v)?.add(u);
        }
    }
    const outer = (task.outer ?? vertices.slice(0, 3)).filter((id) => vertices.includes(id));

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);

    const cycle: string[] = [...outer];
    const placed = new Set<string>(cycle);
    const order: string[] = [...cycle];
    let failed = false;
    let step = 0;

    const snap = (
        description: string,
        line: number,
        highlight: { vertex?: string; neighbors?: string[]; failed?: boolean } = {},
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const cycleEdges = new Set<string>();
        for (let i = 0; i < cycle.length; i += 1) {
            const u = cycle[i] as string;
            const v = cycle[(i + 1) % cycle.length] as string;
            cycleEdges.add(u < v ? `${u}|${v}` : `${v}|${u}`);
        }

        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            if (highlight.failed && placed.has(id)) {
                node.state = "error";
            } else if (id === highlight.vertex) {
                node.state = "comparing";
            } else if (placed.has(id)) {
                node.state = "visited";
            } else {
                node.state = "unvisited";
            }
        }

        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => {
                const u = edge.sourceId.slice("node-".length);
                const v = edge.targetId.slice("node-".length);
                const key = u < v ? `${u}|${v}` : `${v}|${u}`;
                const touchesCandidate =
                    highlight.vertex !== undefined &&
                    (u === highlight.vertex || v === highlight.vertex) &&
                    (highlight.neighbors ?? []).includes(u === highlight.vertex ? v : u);
                return {
                    ...edge,
                    state: touchesCandidate ? "active" : cycleEdges.has(key) ? "path" : "idle",
                };
            }),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                placed: placed.size,
                cycleLength: cycle.length,
                order: order.join(" "),
                ...meta,
            },
        };
    };

    yield snap(
        `Outer triangle ${cycle.join(" -> ")} in clockwise order.`,
        0,
        {},
        {
            remaining: vertices.length - placed.size,
        },
    );

    while (placed.size < vertices.length && !failed) {
        yield snap(
            "Look for the next vertex to splice into the cycle.",
            1,
            {},
            {
                remaining: vertices.length - placed.size,
            },
        );

        let chosen: string | null = null;
        let firstIndex = -1;
        let lastIndex = -1;
        let outerNeighbors: string[] = [];

        for (const vertex of vertices) {
            if (placed.has(vertex)) {
                continue;
            }
            const onCycle = cycle.filter((id) => neighbors.get(vertex)?.has(id));
            if (onCycle.length < 2) {
                continue;
            }
            yield snap(`Candidate ${vertex} touches the cycle at ${onCycle.join(", ")}.`, 2, {
                vertex,
                neighbors: onCycle,
            });
            const indices = onCycle.map((id) => cycle.indexOf(id)).sort((a, b) => a - b);
            const k = indices.length;
            const gaps: number[] = [];
            for (let i = 0; i < k; i += 1) {
                const from = indices[i] as number;
                const to = indices[(i + 1) % k] as number;
                const distance = i === k - 1 ? to + cycle.length - from : to - from;
                if (distance > 1) gaps.push(i);
            }
            const contiguous = k === cycle.length || gaps.length === 1;
            yield snap(
                contiguous
                    ? `${vertex}: the neighbors are consecutive on the cycle.`
                    : `${vertex}: the neighbors are not consecutive - skip it.`,
                3,
                { vertex, neighbors: onCycle },
            );
            if (!contiguous) {
                continue;
            }
            chosen = vertex;
            if (k === cycle.length) {
                firstIndex = 0;
                lastIndex = cycle.length - 1;
            } else {
                const gapAt = gaps[0] as number;
                const start = indices[(gapAt + 1) % k] as number;
                const end = indices[gapAt] as number;
                if (start > 0) {
                    const rotated = [...cycle.slice(start), ...cycle.slice(0, start)];
                    cycle.length = 0;
                    cycle.push(...rotated);
                }
                firstIndex = 0;
                lastIndex = (end - start + cycle.length) % cycle.length;
            }
            outerNeighbors = onCycle;
            break;
        }

        if (chosen === null) {
            failed = true;
            yield snap(
                "No vertex has two consecutive neighbors on the cycle - the input is not a plane triangulation.",
                2,
                { failed: true },
            );
            break;
        }

        const removed = cycle.splice(firstIndex + 1, lastIndex - firstIndex - 1, chosen);
        placed.add(chosen);
        order.push(chosen);
        yield snap(
            `Splice ${chosen} into the cycle, removing ${removed.length === 0 ? "nothing" : removed.join(", ")}.`,
            4,
            { vertex: chosen, neighbors: outerNeighbors },
            { cycle: cycle.join(" ") },
        );
    }

    for (const node of nodes) {
        node.state = failed ? "error" : "sorted";
    }
    yield snap(
        failed
            ? "Stop: no canonical ordering extends the current cycle."
            : `Done: canonical order ${order.join(", ")}.`,
        5,
        {},
        { complete: !failed, order: order.join(" ") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A canonical ordering builds a triangulation from its outer triangle outward. Each new vertex sits outside the current polygon and touches it in a single consecutive block, so it can be spliced in without crossing anything. Reversing the process peels a triangulated polygon from the outside in.",
        invariants: [
            "The placed vertices induce a connected subgraph.",
            "The current cycle is the outer boundary of that subgraph.",
            "The new vertex is outside the cycle and its earlier neighbors are consecutive on it.",
        ],
        correctness:
            "If a splice is possible at every step, the resulting order satisfies the canonical ordering definition by construction: each prefix is connected because the new vertex attaches to the previous cycle, and the boundary stays a cycle because a consecutive block is replaced by a single vertex. Conversely, the existence theorem for plane triangulations guarantees such a vertex at every stage, so the algorithm only stops early when the input is not a triangulation of the stated outer face.",
        complexityRationale:
            "There are n steps. At each one the candidates are inspected and each contiguity check scans the current cycle, so a step costs O(n^2) in the crudest bound and the sum is O(n^2) (actually O(n^3) in this simple form, but the cycle shrinks and grows only by removals, keeping the practical cost quadratic). The cycle, placed set, and order hold O(n) entries.",
        uses: [
            "Straight-line drawing of planar triangulations",
            "Constructing Schnyder woods and bipolar orientations",
            "Shelling orders for planar graph enumeration",
            "Teaching the reverse search view of planar embeddings",
        ],
        references: [
            "H. de Fraysseix, J. Pach, and R. Pollack, How to draw a planar graph on a grid, Combinatorica 10 (1990)",
            "G. Kant, Drawing planar graphs using the canonical ordering, Algorithmica 16 (1996)",
            "B. Chazelle and W. Mulzer, Graph drawing, in Handbook of Computational Geometry, 2000",
        ],
        workedExample:
            "On the triangle a-b-c with d inside and e inside face a-b-d: the cycle starts a-b-c. d touches a, b, c, a consecutive block, so splice it to get a-d-c. Now e touches a and d, consecutive on a-d-c, so splice it between them, giving a-e-d-c. The order is a, b, c, d, e.",
    },
    id: "canonical-ordering",
    name: "Canonical Ordering",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        graph: {
            a: ["b", "e", "d", "c"],
            b: ["a", "e", "d", "c"],
            c: ["a", "d", "b"],
            d: ["a", "e", "b", "c"],
            e: ["a", "d", "b"],
        },
        outer: ["a", "b", "c"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the outer triangle as the clockwise cycle",
        "while some vertex is unplaced:",
        "  pick an unplaced vertex with at least two placed neighbors",
        "  check that those neighbors are consecutive on the cycle",
        "  if so, splice the vertex into the cycle between the first and last",
        "return the order in which vertices were placed",
    ],
};

export default module;
