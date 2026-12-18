/**
 * series-parallel-recognition.ts - Recognizing Series-Parallel Graphs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is series-parallel when it can be built from a single edge by
 * repeated series and parallel composition, equivalently when it has no K4
 * minor, equivalently when its treewidth is at most two.
 *
 * The recognition is a reduction on an undirected multigraph:
 *
 *   - delete isolated vertices and degree-1 vertices with their edge,
 *   - merge parallel edges into one,
 *   - suppress a degree-2 vertex: its two edges u-v and v-w become one edge u-w.
 *
 * Every rule preserves the family: subdividing or duplicating an edge does
 * not create or destroy a K4 minor, and leaves are irrelevant. If the graph
 * reduces to nothing it is series-parallel. If a core remains in which every
 * vertex has degree at least three and no parallel edges are left, that core
 * has treewidth at least three, hence a K4 minor by Wagner's theorem, so the
 * graph is rejected.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m) - each pass rescans the multigraph and every rule removes
 *          an edge, a multiplicity, or a vertex
 *   Space: O(n + m) for the edge multiset and the degree table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices still in the multigraph are BLUE (visited).
 *   - The vertex or edge being reduced is YELLOW (comparing).
 *   - Reduced vertices are GREEN (sorted); a rejecting core turns RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every forest, every cycle, and every K(2,k) is series-parallel.
 *   - K4 and K(3,3) are not.
 *   - The class is closed under taking minors.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "B", "D"],
        B: ["A", "A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };

    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const nodes = makeGraphNodes(vertices);

    const edgeMap = new Map<string, number>();
    const keyOf = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to) {
                continue;
            }
            const key = keyOf(from, to);
            edgeMap.set(key, (edgeMap.get(key) ?? 0) + 1);
        }
    }

    const removed = new Set<string>();
    const active = (): string[] => vertices.filter((vertex) => !removed.has(vertex));

    const degreeOf = (vertex: string): number => {
        let degree = 0;
        for (const [key, multiplicity] of edgeMap) {
            const [u, v] = key.split("|") as [string, string];
            if (u === vertex || v === vertex) {
                degree += multiplicity;
            }
        }
        return degree;
    };

    const buildEdges = (edgeKey: string | null): VisualEdge[] => {
        const list: VisualEdge[] = [];
        for (const [key, multiplicity] of edgeMap) {
            const [u, v] = key.split("|") as [string, string];
            for (let copy = 0; copy < multiplicity; copy += 1) {
                list.push({
                    id: `edge-${u}-${v}-${copy}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: multiplicity > 1 ? `x${multiplicity}` : "",
                    state: key === edgeKey ? "active" : "idle",
                    directed: false,
                });
            }
        }
        return list;
    };

    let step = 0;
    const snap = (
        description: string,
        line: number,
        highlight: { vertex?: string; edgeKey?: string; reject?: boolean } = {},
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = node.id.slice("node-".length);
            if (removed.has(id)) {
                node.state = "sorted";
            } else if (highlight.reject) {
                node.state = "error";
            } else if (highlight.vertex === id) {
                node.state = "comparing";
            } else {
                node.state = "visited";
            }
        }
        const totalEdges = [...edgeMap.values()].reduce((sum, count) => sum + count, 0);
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({ ...node })),
            edges: buildEdges(highlight.edgeKey ?? null),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: active().length, edges: totalEdges, ...meta },
        };
    };

    yield snap("Start from the undirected multigraph.", 0);

    let accepted = true;
    for (;;) {
        const living = active();

        // Rule 1: drop isolated and degree-1 vertices.
        let lowDegree: string | null = null;
        for (const vertex of living) {
            if (degreeOf(vertex) <= 1) {
                lowDegree = vertex;
                break;
            }
        }
        if (lowDegree !== null) {
            const vertex = lowDegree;
            const degree = degreeOf(vertex);
            removed.add(vertex);
            for (const [key, multiplicity] of [...edgeMap]) {
                const [u, v] = key.split("|") as [string, string];
                if (u === vertex || v === vertex) {
                    if (multiplicity <= 1) {
                        edgeMap.delete(key);
                    } else {
                        edgeMap.set(key, multiplicity - 1);
                    }
                    break;
                }
            }
            yield snap(
                degree === 0
                    ? `${vertex} is isolated - delete it.`
                    : `${vertex} has degree 1 - delete it and its edge.`,
                1,
                { vertex },
            );
            continue;
        }

        // Rule 2: merge a parallel pair.
        let parallelKey: string | null = null;
        for (const [key, multiplicity] of edgeMap) {
            if (multiplicity >= 2) {
                parallelKey = key;
                break;
            }
        }
        if (parallelKey !== null) {
            const multiplicity = edgeMap.get(parallelKey) as number;
            edgeMap.set(parallelKey, multiplicity - 1);
            yield snap(`Parallel edges on ${parallelKey.replace("|", "-")} - merge one pair.`, 2, {
                edgeKey: parallelKey,
            });
            continue;
        }

        // Rule 3: suppress a degree-2 vertex.
        let suppressible: string | null = null;
        for (const vertex of living) {
            if (degreeOf(vertex) === 2) {
                suppressible = vertex;
                break;
            }
        }
        if (suppressible !== null) {
            const vertex = suppressible;
            const incident: string[] = [];
            for (const [key, multiplicity] of edgeMap) {
                const [u, v] = key.split("|") as [string, string];
                for (let copy = 0; copy < multiplicity; copy += 1) {
                    if (u === vertex || v === vertex) {
                        incident.push(key);
                    }
                }
            }
            const firstKey = incident[0] as string;
            const secondKey = incident[1] as string;
            const other = (key: string): string => {
                const [u, v] = key.split("|") as [string, string];
                return u === vertex ? v : u;
            };
            const left = other(firstKey);
            const right = other(secondKey);
            for (const key of [firstKey, secondKey]) {
                const multiplicity = edgeMap.get(key) as number;
                if (multiplicity <= 1) {
                    edgeMap.delete(key);
                } else {
                    edgeMap.set(key, multiplicity - 1);
                }
            }
            const merged = keyOf(left, right);
            edgeMap.set(merged, (edgeMap.get(merged) ?? 0) + 1);
            removed.add(vertex);
            yield snap(
                `Suppress degree-2 ${vertex}: ${left}-${vertex}-${right} becomes ${left}-${right}.`,
                3,
                { vertex, edgeKey: merged },
            );
            continue;
        }

        // No rule applies.
        accepted = edgeMap.size === 0;
        yield snap(
            accepted
                ? "No rule applies and nothing is left."
                : "No rule applies: a core with minimum degree 3 remains.",
            4,
            { reject: !accepted },
        );
        break;
    }

    yield snap(
        accepted
            ? "Accept: the graph reduces completely, so it is series-parallel."
            : "Reject: the remaining core has a K4 minor.",
        5,
        { reject: !accepted },
        { seriesParallel: accepted },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Series-parallel graphs are exactly the graphs you can erase by undoing their construction: a series step subdivides an edge, a parallel step duplicates one. Removing leaves, merging duplicates, and suppressing degree-2 vertices therefore reduces any series-parallel graph to nothing.",
        invariants: [
            "Each rule preserves the presence or absence of a K4 minor.",
            "The multiset of edges shrinks by at least one on every rule application, so the loop terminates.",
            "If a core with minimum degree 3 and no parallel edges remains, its treewidth is at least 3.",
        ],
        correctness:
            "Series-parallel graphs are exactly the K4-minor-free graphs (Wagner). Leaves and isolated vertices never participate in a K4 minor, subdivision and duplication do not change the minor relation, so every rule preserves the answer. A graph with no applicable rule has minimum degree at least 3, which forces treewidth at least 3, hence a K4 minor; so the algorithm rejects exactly when one exists. If the graph empties, reversing the reductions builds it from one edge by series and parallel steps, which is the definition.",
        complexityRationale:
            "Each rule application deletes an edge, lowers a multiplicity, or removes a vertex, so there are O(n + m) applications. Each scan costs O(n + m) with the simple multiset representation, giving O(nm + n^2) time. The edge multiset and degree table take linear space.",
        uses: [
            "Testing whether a network has treewidth at most two",
            "Recognizing graphs that admit efficient dynamic programming",
            "Checking partial two-tree models in constraint networks",
            "Teaching minor-closed graph classes and reduction rules",
        ],
        references: [
            "K. Wagner, Uber eine Eigenschaft der ebenen Komplexe, Mathematische Annalen 114 (1937)",
            "J. A. Bondy and U. S. R. Murty, Graph Theory with Applications, North-Holland, 1976",
            "H. L. Bodlaender, A partial k-arboretum of graphs with bounded treewidth, Theoretical Computer Science 209 (1998)",
        ],
        workedExample:
            "On K(2,3) with parts {A, B} and {C, D, E}: suppress C into an edge A-B, then D creates a parallel A-B pair, merge it, then E creates another pair, merge it. Now A and B have degree 1, so both disappear and the graph reduces to nothing. On K4 every vertex has degree 3 and no edge is duplicated, so the first scan finds nothing to reduce and the graph is rejected.",
    },
    id: "series-parallel-recognition",
    name: "Series-Parallel Recognition",
    category: "graph",
    complexity: { time: "O(nm)", space: "O(n + m)" },
    defaultInput: {
        graph: {
            A: ["B", "B", "D"],
            B: ["A", "A", "C"],
            C: ["B", "D"],
            D: ["C", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the undirected multigraph",
        "delete isolated vertices and degree-1 vertices with their edges",
        "merge parallel edges into a single edge",
        "suppress a degree-2 vertex: its two edges become one",
        "repeat until no rule applies",
        "return true if nothing is left, false if a minimum-degree-3 core remains",
    ],
};

export default module;
