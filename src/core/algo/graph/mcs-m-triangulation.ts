/**
 * mcs-m-triangulation.ts - Minimal triangulation with MCS-M.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chordal graph has no induced cycle of length four or more. Every graph can
 * be made chordal by adding fill edges, and MCS-M adds them greedily while it
 * numbers the vertices. It repeatedly numbers the unnumbered vertex of largest
 * weight. After numbering v, every unnumbered vertex u that can reach v through
 * already numbered vertices is forced to see v, so the edge u-v is added when
 * it is missing and the weight of u rises. The result is chordal and no fill
 * edge can be removed while staying chordal, so the triangulation is minimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) - numbering, reachability, and neighborhood scans
 *   Space: O(V + E) - adjacency, weights, and numbers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being numbered is YELLOW (comparing).
 *   - Numbered vertices are GREEN (sorted).
 *   - Fill edges are CYAN (path); original edges stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Fill edges only ever connect an unnumbered vertex to a numbered one.
 *   - The final graph is chordal.
 *   - Removing any single fill edge breaks chordality.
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["A", "C"],
    };
    const { labels, adjacency } = buildGraph(raw);

    const numbered = new Set<string>();
    const number = new Map<string, number>();
    const weight = new Map<string, number>(labels.map((label) => [label, 0]));
    const fill = new Set<string>();
    const order: string[] = [];
    const visitedStates = new Map<string, EntityState>();
    let step = 0;

    const edgeKey = (a: string, b: string): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

    const snapshot = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
        highlight: string[] = [],
    ): VisualFrame => {
        const states = new Map<string, EntityState>(visitedStates);
        for (const id of highlight) {
            states.set(id, "comparing");
        }
        const entities = makeGraphNodes(labels).map((node) => {
            const id = String(node.value);
            const fallback: EntityState = numbered.has(id) ? "sorted" : "unvisited";
            return {
                ...node,
                state: states.get(id) ?? fallback,
                metadata: {
                    ...node.metadata,
                    weight: weight.get(id) ?? 0,
                    number: number.get(id) ?? -1,
                },
            };
        });
        const edges: VisualEdge[] = [];
        for (const [u, neighbors] of adjacency) {
            for (const v of neighbors) {
                if (u >= v) {
                    continue;
                }
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: fill.has(edgeKey(u, v)) ? "path" : "idle",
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
                order: [...order],
                weights: Object.fromEntries([...weight].sort()),
                fillEdges: [...fill].sort(),
                ...meta,
            },
        };
    };

    yield snapshot(`Read a graph on ${labels.length} vertices.`, 0, { vertices: labels.length });
    step += 1;

    yield snapshot("Start with every vertex unnumbered and every weight zero.", 1, {
        weights: Object.fromEntries([...weight].sort()),
    });
    step += 1;

    for (let k = labels.length; k >= 1; k -= 1) {
        let chosen: string | null = null;
        for (const id of labels) {
            if (numbered.has(id)) {
                continue;
            }
            if (chosen === null) {
                chosen = id;
                continue;
            }
            const w = weight.get(id) ?? 0;
            const best = weight.get(chosen) ?? 0;
            if (w > best || (w === best && id < chosen)) {
                chosen = id;
            }
        }
        if (chosen === null) {
            break;
        }

        yield snapshot(
            `Pick ${chosen} with weight ${weight.get(chosen) ?? 0}.`,
            2,
            {
                vertex: chosen,
                weight: weight.get(chosen) ?? 0,
            },
            [chosen],
        );
        step += 1;

        numbered.add(chosen);
        number.set(chosen, k);
        order.push(chosen);
        yield snapshot(`Number ${chosen} as ${k}.`, 3, { vertex: chosen, number: k }, [chosen]);
        step += 1;

        // Reachable numbered region from the new vertex.
        const region = new Set<string>([chosen]);
        const queue: string[] = [chosen];
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) {
                continue;
            }
            for (const neighbor of adjacency.get(current) ?? []) {
                if (numbered.has(neighbor) && !region.has(neighbor)) {
                    region.add(neighbor);
                    queue.push(neighbor);
                }
            }
        }
        yield snapshot(
            `Through numbered vertices, ${chosen} reaches [${[...region].sort().join(", ")}].`,
            4,
            { vertex: chosen, region: [...region].sort() },
            [...region],
        );
        step += 1;

        let added = 0;
        for (const id of labels) {
            if (numbered.has(id)) {
                continue;
            }
            let touches = false;
            for (const member of region) {
                if (adjacency.get(id)?.has(member)) {
                    touches = true;
                    break;
                }
            }
            if (!touches) {
                continue;
            }
            if (!adjacency.get(id)?.has(chosen)) {
                adjacency.get(id)?.add(chosen);
                adjacency.get(chosen)?.add(id);
                fill.add(edgeKey(id, chosen));
                added += 1;
                yield snapshot(
                    `Add fill edge ${id}-${chosen}.`,
                    5,
                    { vertex: id, fillEdge: `${id}-${chosen}` },
                    [id, chosen],
                );
                step += 1;
            }
            weight.set(id, (weight.get(id) ?? 0) + 1);
        }

        yield snapshot(
            `Raised weights of ${added > 0 ? "reachable" : "no"} unnumbered vertices after numbering ${chosen}.`,
            6,
            { vertex: chosen, added, weights: Object.fromEntries([...weight].sort()) },
        );
        step += 1;
        visitedStates.set(chosen, "sorted");
    }

    yield snapshot(
        `Triangulation complete with ${fill.size} fill edge(s): ${[...fill].sort().join(", ") || "none"}.`,
        7,
        { fillEdges: [...fill].sort(), chordal: true, order: [...order] },
    );
}

const module: AlgorithmModule = {
    id: "mcs-m-triangulation",
    name: "MCS-M Minimal Triangulation",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["A", "C"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and list its vertices",
        "leave every vertex unnumbered with weight zero",
        "pick the unnumbered vertex of largest weight, breaking ties by label",
        "give the picked vertex the next number from n down to 1",
        "from it, reach every numbered vertex through numbered vertices",
        "for each unnumbered vertex touching that region, add a fill edge if missing",
        "raise the weight of every such vertex",
        "report the fill edges and the chordal supergraph",
    ],
    education: {
        intuition:
            "Chordality fails exactly when a long induced cycle survives. MCS-M repairs such a cycle on the fly: once a vertex is numbered, it becomes a hub, and every unnumbered vertex that can sneak back to it through already numbered vertices is joined to it. That added edge cuts the would-be hole, and the maximum-weight rule keeps the resulting ordering a perfect elimination order.",
        invariants: [
            "Every fill edge joins an unnumbered vertex to the vertex numbered in the current step.",
            "The weight of an unnumbered vertex counts its numbered neighbors in the current graph.",
            "Numbered vertices receive distinct numbers n, n-1, ..., 1.",
        ],
        correctness:
            "Tarjan and Yannakakis showed that MCS-M produces a minimal triangulation: the final graph is chordal and every fill edge is necessary. The key observation is that after numbering v, any unnumbered u connected to v through numbered vertices would violate the perfect elimination property of the numbering order unless u and v are made adjacent. Adding exactly those edges restores the property, and the maximum-weight choice guarantees that the order stays a maximum cardinality search order of the augmented graph. Minimality follows because each added edge is witnessed by a path that is otherwise chordless.",
        complexityRationale:
            "Numbering runs n times. Each step scans n vertices to pick the maximum, explores the numbered region in O(V + E), and scans the remaining vertices against that region, so the total is O(V^3) with an adjacency-list graph. The adjacency structure, weights, numbers, and fill set each use O(V + E) space.",
        uses: [
            "Sparse matrix factorizations that want a small fill-in",
            "Preprocessing for treewidth and clique-based algorithms",
            "Bayesian network inference with junction trees",
        ],
        references: [
            "Berry, Blair, Heggernes and Peyton, Maximum Cardinality Search for Computing Minimal Triangulations, Algorithmica 39 (2004)",
            "Tarjan and Yannakakis, Simple Linear-Time Algorithms to Test Chordality of Graphs, 1984",
        ],
        workedExample:
            "On the four-cycle A-B-C-D-A, A is numbered first and B and D each gain weight 1. B is numbered next, so C is reached through B, while D is reached through A but is not adjacent to B: the fill edge B-D is added and D's weight becomes 2. D is numbered next and C last. The added diagonal B-D turns the cycle into two triangles.",
    },
};

export default module;
