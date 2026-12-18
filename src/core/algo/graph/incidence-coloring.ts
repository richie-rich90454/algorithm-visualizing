/**
 * incidence-coloring.ts - Minimum coloring of vertex-edge incidences.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An incidence is a pair (vertex, edge) where the edge touches the vertex.
 * Two incidences conflict when they share a vertex or when they are the two
 * ends of the same edge. Incidence coloring assigns a color to every incidence
 * so that conflicting incidences differ. At a vertex of maximum degree all of
 * its incidences must differ, so the value is at least the maximum degree, and
 * a greedy pass never needs more than one extra color. This module finds the
 * exact value for a small graph by backtracking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of incidences (the problem is NP-hard)
 *   Space: O(V + E) for the graph plus O(E) for the incidence colors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex of the incidence being colored is YELLOW (comparing).
 *   - Vertices with finished incidences are GREEN (sorted).
 *   - A conflicting incidence flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge contributes exactly two incidences.
 *   - The two incidences of one edge always receive different colors.
 *   - All incidences at one vertex receive different colors.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Map<string, Set<string>>;

const MAX_INCIDENCES = 24;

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

interface Incidence {
    id: string;
    vertex: string;
    edge: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const raw = task.graph ?? { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] };
    const { labels, adjacency } = buildGraph(raw);

    const pairs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of adjacency.get(u) ?? []) {
            if (u < v) {
                pairs.push([u, v]);
            }
        }
    }

    const incidences: Incidence[] = [];
    pairs.forEach(([u, v], edge) => {
        incidences.push({ id: `${u}@e${edge}`, vertex: u, edge });
        incidences.push({ id: `${v}@e${edge}`, vertex: v, edge });
    });
    incidences.sort((a, b) => a.edge - b.edge || a.vertex.localeCompare(b.vertex));

    const byId = new Map(incidences.map((incidence) => [incidence.id, incidence]));
    const conflicts = new Map<string, string[]>();
    for (const incidence of incidences) {
        const list: string[] = [];
        for (const other of incidences) {
            if (other.id === incidence.id) {
                continue;
            }
            if (other.vertex === incidence.vertex || other.edge === incidence.edge) {
                list.push(other.id);
            }
        }
        conflicts.set(incidence.id, list);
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
        const entities = makeGraphNodes(labels).map((node) => {
            const id = String(node.value);
            const state: EntityState = error.includes(id)
                ? "error"
                : highlight.includes(id)
                  ? "comparing"
                  : [...colors.keys()].some((incidence) => byId.get(incidence)?.vertex === id)
                    ? "sorted"
                    : "unvisited";
            return { ...node, state };
        });
        const edges: VisualEdge[] = pairs.map(([u, v], edge) => ({
            id: `edge-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: `e${edge}`,
            state: "idle",
            directed: false,
        }));
        return {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                colors: Object.fromEntries([...colors].sort()),
                ...meta,
            },
        };
    };

    yield snapshot(
        `Read the graph: ${labels.length} vertices, ${pairs.length} edges, ${incidences.length} incidences.`,
        0,
        {
            vertices: labels.length,
            edgeCount: pairs.length,
        },
    );
    step += 1;

    yield snapshot(
        `Create incidences: ${incidences.map((incidence) => incidence.id).join(", ")}.`,
        1,
        { incidenceCount: incidences.length },
    );
    step += 1;

    yield snapshot(
        `Order them by edge then vertex: ${incidences.map((incidence) => incidence.id).join(", ")}.`,
        2,
        {},
    );
    step += 1;

    if (incidences.length > MAX_INCIDENCES) {
        yield snapshot(
            `The graph has ${incidences.length} incidences; the exact search is capped at ${MAX_INCIDENCES}, so the incidence chromatic number is undecided.`,
            9,
            { incidenceChromatic: "undecided", capped: true },
        );
        return;
    }

    function* search(
        index: number,
        used: number,
        budget: number,
    ): Generator<VisualFrame, boolean, unknown> {
        if (index === incidences.length) {
            best = new Map(colors);
            yield snapshot(`Every incidence is colored with ${budget} color(s).`, 7, { budget });
            step += 1;
            return true;
        }
        const incidence = incidences[index] as Incidence;
        for (let color = 0; color <= used && color < budget; color += 1) {
            yield snapshot(
                `Try color ${color} for ${incidence.id}.`,
                3,
                { incidence: incidence.id, color, budget },
                [incidence.vertex],
            );
            step += 1;

            let vertexClash: string | null = null;
            let edgeClash: string | null = null;
            for (const otherId of conflicts.get(incidence.id) ?? []) {
                if (colors.get(otherId) !== color) {
                    continue;
                }
                const other = byId.get(otherId);
                if (other?.vertex === incidence.vertex) {
                    vertexClash = otherId;
                } else if (other?.edge === incidence.edge) {
                    edgeClash = otherId;
                }
            }

            if (vertexClash !== null) {
                yield snapshot(
                    `${incidence.id} and ${vertexClash} meet at vertex ${incidence.vertex}.`,
                    4,
                    { incidence: incidence.id, clash: vertexClash },
                    [incidence.vertex],
                    [incidence.vertex],
                );
                step += 1;
                continue;
            }
            if (edgeClash !== null) {
                yield snapshot(
                    `${incidence.id} and ${edgeClash} are the two ends of edge e${incidence.edge}.`,
                    5,
                    { incidence: incidence.id, clash: edgeClash },
                    [incidence.vertex],
                    [incidence.vertex],
                );
                step += 1;
                continue;
            }

            colors.set(incidence.id, color);
            yield snapshot(
                `Keep ${incidence.id}=${color}.`,
                6,
                { incidence: incidence.id, color },
                [incidence.vertex],
            );
            step += 1;
            if (yield* search(index + 1, Math.max(used, color + 1), budget)) {
                return true;
            }
            colors.delete(incidence.id);
            yield snapshot(`Undo ${incidence.id}=${color}.`, 8, { incidence: incidence.id }, [
                incidence.vertex,
            ]);
            step += 1;
        }
        return false;
    }

    let answer = 0;
    const upper = Math.max(1, incidences.length);
    for (let budget = 1; budget <= upper; budget += 1) {
        colors.clear();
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
        `Incidence chromatic number ${answer}: ${[...colors]
            .sort()
            .map(([id, c]) => `${id}=${c}`)
            .join(", ")}.`,
        9,
        { incidenceChromatic: answer, coloring: [...colors].sort().map(([id, c]) => `${id}:${c}`) },
    );
}

const module: AlgorithmModule = {
    id: "incidence-coloring",
    name: "Incidence Coloring",
    category: "graph",
    complexity: { time: "exponential", space: "O(V + E)" },
    defaultInput: { graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] } },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and its edges",
        "create one incidence for each (vertex, edge) pair",
        "order the incidences",
        "try the smallest color for the next incidence",
        "reject a color shared by another incidence at the same vertex",
        "reject a color shared by the other end of the same edge",
        "otherwise keep the color and continue",
        "when every incidence is colored, record the coloring",
        "if no color works, undo and backtrack",
        "report the incidence chromatic number and the coloring",
    ],
    education: {
        intuition:
            "Ordinary vertex coloring only cares about shared vertices. Incidence coloring also distinguishes the two ends of the same edge, because each end is a separate object. Think of every edge as carrying two colored stubs, one at each endpoint: stubs at a vertex must differ, and the two stubs of an edge must differ.",
        invariants: [
            "Each edge contributes exactly two incidences.",
            "All incidences at a vertex have distinct colors.",
            "The two incidences of an edge have distinct colors.",
        ],
        correctness:
            "The conflict relation captures exactly the two forbidden equalities of the definition. The backtracking tries every color of the current budget in canonical order, so it explores every coloring up to renaming. A branch is cut only on a genuine conflict, which no later choice can repair. Hence the first budget with a surviving coloring is the incidence chromatic number, and the recorded coloring satisfies every constraint.",
        complexityRationale:
            "There are 2E incidences and each can take up to the budget colors, so the search tree is exponential; incidence coloring is NP-hard. Conflict lists have length O(E) per incidence. Storing the graph, the incidences, and the color map costs O(V + E).",
        uses: [
            "Channel assignment where both endpoints and links matter",
            "Teaching the difference between vertex and incidence constraints",
            "Benchmarking exact coloring solvers on a compact instance",
        ],
        references: [
            "Brualdi and Massey, Incidence and Strong Edge Colorings of Graphs, Discrete Mathematics 122 (1993)",
            "Guiduli, On Incidence Coloring and Star Arboricity of Graphs, Discrete Mathematics 163 (1997)",
        ],
        workedExample:
            "On the triangle A-B-C with edges e0=A-B, e1=A-C, e2=B-C, three colors suffice: A@e0=0, B@e0=1, A@e1=1, C@e1=0, B@e2=0, C@e2=1. Every vertex sees different colors and both ends of each edge differ.",
    },
};

export default module;
