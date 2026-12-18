/**
 * incremental-scc.ts – Incremental Strongly Connected Components
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Maintains the strongly connected components (SCCs) of a directed graph as
 * edges are inserted. The SCCs are kept in a condensation DAG: one node per
 * component, one arc per edge that crosses components.
 *
 * Inserting u -> v can only create new cycles when v's component already
 * reaches u's component in the condensation. If it does, every component on a
 * path from v's component to u's component joins one SCC, so those components
 * are relabeled as one and the condensation is rebuilt. If it does not, the
 * edge merely adds one arc to the condensation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * (V + E)) for I insertions
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertex labels show the component as name#component.
 *   - Components reachable from v are BLUE (visited).
 *   - Components that reach u are YELLOW (comparing).
 *   - The components being merged are RED (swapped) in the merge frame.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every component is a maximal set of mutually reachable vertices.
 *   - The condensation is always acyclic.
 *   - Components only merge, they never split, under edge insertions.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Pair = [string, string];

interface Task {
    vertices?: string[];
    edges?: Pair[];
    insertions?: Pair[];
}

const DEFAULT_VERTICES = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Pair[] = [
    ["A", "B"],
    ["B", "A"],
    ["C", "D"],
    ["D", "C"],
    ["B", "C"],
];
const DEFAULT_INSERTIONS: Pair[] = [
    ["D", "A"],
    ["E", "A"],
    ["A", "E"],
    ["B", "A"],
];

const MAX_VERTICES = 18;
const MAX_INSERTIONS = 40;

function cleanPairs(value: unknown): Pair[] {
    if (!Array.isArray(value)) return [];
    const out: Pair[] = [];
    for (const item of value) {
        if (!Array.isArray(item) || item.length !== 2) continue;
        const [a, b] = item;
        if (
            typeof a === "string" &&
            typeof b === "string" &&
            a.length > 0 &&
            b.length > 0 &&
            a !== b
        ) {
            out.push([a, b]);
        }
    }
    return out;
}

function normalize(input: unknown): { vertices: string[]; edges: Pair[]; insertions: Pair[] } {
    const task = (input as Task | null) ?? {};
    const rawVertices = Array.isArray(task.vertices)
        ? task.vertices.filter((v) => typeof v === "string" && v.length > 0)
        : [];
    const edges = cleanPairs(task.edges);
    const insertions = cleanPairs(task.insertions);
    const known = new Set<string>(rawVertices.length > 0 ? rawVertices : DEFAULT_VERTICES);
    for (const [a, b] of [...edges, ...insertions]) {
        known.add(a);
        known.add(b);
    }
    return {
        vertices: [...known].sort(),
        edges: edges.length > 0 ? edges : DEFAULT_EDGES,
        insertions: insertions.length > 0 ? insertions : DEFAULT_INSERTIONS,
    };
}

interface Analysis {
    cu: number;
    cv: number;
    same: boolean;
    forward: Set<number>;
    backward: Set<number>;
    merge: Set<number>;
    pathExists: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { vertices, edges, insertions } = normalize(input);
    const comp = new Map<string, number>(vertices.map((v, i) => [v, i]));
    const currentEdges: Pair[] = [];
    let condOut = new Map<number, Set<number>>();
    let step = 0;

    const rebuild = (): void => {
        condOut = new Map<number, Set<number>>();
        for (const c of new Set(comp.values())) condOut.set(c, new Set<number>());
        for (const [u, v] of currentEdges) {
            const a = comp.get(u) as number;
            const b = comp.get(v) as number;
            if (a !== b) condOut.get(a)?.add(b);
        }
    };

    const reachable = (start: number, adjacency: Map<number, Set<number>>): Set<number> => {
        const seen = new Set<number>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const x = stack.pop() as number;
            for (const y of [...(adjacency.get(x) ?? [])].sort((a, b) => a - b)) {
                if (!seen.has(y)) {
                    seen.add(y);
                    stack.push(y);
                }
            }
        }
        return seen;
    };

    const analyze = (u: string, v: string): Analysis => {
        const cu = comp.get(u) as number;
        const cv = comp.get(v) as number;
        if (cu === cv) {
            return {
                cu,
                cv,
                same: true,
                forward: new Set(),
                backward: new Set(),
                merge: new Set(),
                pathExists: false,
            };
        }
        const forward = reachable(cv, condOut);
        const reverse = new Map<number, Set<number>>();
        for (const [a, targets] of condOut) {
            for (const b of targets) {
                if (!reverse.has(b)) reverse.set(b, new Set());
                reverse.get(b)?.add(a);
            }
        }
        const backward = reachable(cu, reverse);
        const pathExists = forward.has(cu);
        const merge = pathExists
            ? new Set([...forward].filter((c) => backward.has(c)))
            : new Set<number>();
        return { cu, cv, same: false, forward, backward, merge, pathExists };
    };

    const apply = (u: string, v: string, result: Analysis): void => {
        currentEdges.push([u, v]);
        if (result.merge.size > 0) {
            const target = Math.min(...result.merge);
            for (const [vertex, c] of comp) if (result.merge.has(c)) comp.set(vertex, target);
        }
        rebuild();
    };

    // Build the initial SCCs silently, using the same merge rule.
    for (const [u, v] of edges) {
        if (!comp.has(u) || !comp.has(v)) continue;
        const result = analyze(u, v);
        apply(u, v, result);
    }

    const nodes = makeGraphNodes(vertices);

    const canonicalComponents = (): string[][] => {
        const groups = new Map<number, string[]>();
        for (const [vertex, c] of comp) {
            if (!groups.has(c)) groups.set(c, []);
            groups.get(c)?.push(vertex);
        }
        return [...groups.values()]
            .map((group) => group.sort())
            .sort((a, b) => (a[0] as string).localeCompare(b[0] as string));
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        options: {
            analysis?: Analysis;
            tentative?: Pair | null;
            status?: string;
            meta?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const analysis = options.analysis;
        const shown = options.tentative ? [...currentEdges, options.tentative] : currentEdges;
        const adjacency: Record<string, string[]> = {};
        for (const v of vertices) adjacency[v] = [];
        for (const [u, v] of shown) if (adjacency[u] && adjacency[v]) adjacency[u].push(v);
        for (const v of vertices) adjacency[v].sort();
        const visualEdges = makeGraphEdges(adjacency).map((edge) => {
            const u = String(edge.sourceId).replace("node-", "");
            const v = String(edge.targetId).replace("node-", "");
            const tentative =
                options.tentative !== null &&
                options.tentative !== undefined &&
                options.tentative[0] === u &&
                options.tentative[1] === v;
            const a = comp.get(u) as number;
            const b = comp.get(v) as number;
            let state: EntityState = "idle";
            if (tentative) state = "comparing";
            else if (analysis && a !== b && analysis.merge.has(a) && analysis.merge.has(b))
                state = "active";
            return { ...edge, state };
        });
        const stateOf = (label: string): EntityState => {
            const c = comp.get(label) as number;
            if (!analysis) return "unvisited";
            if (analysis.merge.has(c)) return "swapped";
            if (analysis.backward.has(c)) return "comparing";
            if (analysis.forward.has(c)) return "visited";
            return "unvisited";
        };
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                label: `${node.label}#${comp.get(node.label)}`,
                metadata: { ...node.metadata },
                state: stateOf(node.label),
            })),
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                components: canonicalComponents(),
                status: options.status ?? "running",
                ...(analysis
                    ? {
                          forward: [...analysis.forward].sort((a, b) => a - b),
                          backward: [...analysis.backward].sort((a, b) => a - b),
                          merge: [...analysis.merge].sort((a, b) => a - b),
                      }
                    : {}),
                ...options.meta,
            },
        };
    };

    yield snap("Start from the current graph and its strongly connected components.", 0, {
        meta: { vertices: vertices.length, insertions: insertions.length },
    });

    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the incremental demo is capped at ${MAX_VERTICES}.`,
            8,
            { status: "undecided", meta: { capped: true } },
        );
        return;
    }

    for (const [u, v] of insertions.slice(0, MAX_INSERTIONS)) {
        if (!comp.has(u) || !comp.has(v)) continue;

        // Line 1: the insertion.
        yield snap(`Insert edge ${u} -> ${v}.`, 1, {
            tentative: [u, v],
            meta: { inserted: `${u}->${v}` },
        });

        const result = analyze(u, v);

        // Line 2: same component.
        if (result.same) {
            apply(u, v, result);
            yield snap(
                `${u} and ${v} already share component ${result.cu}; the edge stays inside it.`,
                2,
                {
                    analysis: result,
                    status: "same",
                    meta: { inserted: `${u}->${v}` },
                },
            );
            continue;
        }

        // Line 3: reachability in the condensation.
        yield snap(
            `Search forward from component ${result.cv} and backward from ${result.cu}; path exists: ${result.pathExists}.`,
            3,
            { analysis: result, tentative: [u, v], meta: { inserted: `${u}->${v}` } },
        );

        // Line 4: no path back, only a condensation arc.
        if (!result.pathExists) {
            apply(u, v, result);
            yield snap(
                `Component ${result.cv} cannot reach ${result.cu}; add only the condensation arc ${result.cv} -> ${result.cu}.`,
                4,
                { analysis: result, status: "no-merge", meta: { inserted: `${u}->${v}` } },
            );
            continue;
        }

        // Line 5: the merge set.
        yield snap(
            `The ${result.merge.size} component(s) on paths from ${result.cv} to ${result.cu} now form one SCC.`,
            5,
            { analysis: result, tentative: [u, v], meta: { inserted: `${u}->${v}` } },
        );

        apply(u, v, result);

        // Line 6: relabel.
        yield snap(`Relabel every merged vertex to component ${Math.min(...result.merge)}.`, 6, {
            analysis: result,
            status: "merged",
            meta: { inserted: `${u}->${v}`, merged: result.merge.size },
        });

        // Line 7: rebuild.
        yield snap(`Rebuild the condensation from the current edge list.`, 7, {
            analysis: result,
            meta: {
                inserted: `${u}->${v}`,
                arcs: [...condOut.values()].reduce((sum, s) => sum + s.size, 0),
            },
        });
    }

    yield snap(
        `Done: ${canonicalComponents().length} SCC(s) remain and the condensation is acyclic.`,
        8,
        {
            status: "done",
            meta: { capped: insertions.length > MAX_INSERTIONS },
        },
    );
}

const module: AlgorithmModule = {
    id: "incremental-scc",
    name: "Incremental Strongly Connected Components",
    category: "graph",
    complexity: { time: "O(I · (V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: DEFAULT_VERTICES,
        edges: DEFAULT_EDGES,
        insertions: DEFAULT_INSERTIONS,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from the current graph and its SCCs",
        "insert a directed edge (u, v)",
        "if u and v already share a component, nothing changes",
        "otherwise search forward from v's component and backward from u's",
        "if v's component cannot reach u's, only add a condensation arc",
        "the components on a path from v to u all merge",
        "relabel every merged vertex to one component id",
        "rebuild the condensation DAG from the current edges",
        "done: the condensation is acyclic and each component is an SCC",
    ],
    education: {
        intuition:
            "Components of a directed graph are the maximal sets whose members can all reach each other. Collapsing them gives a DAG. A new edge can only disturb that DAG when it points from a component back to an ancestor: then the edge closes a cycle through every component that lies on a path from its target to its source, and all of those join a single SCC. Otherwise the edge is just another arc between components.",
        invariants: [
            "Each component is a maximal set of mutually reachable vertices.",
            "The condensation has one node per component and is acyclic.",
            "Inserting an edge can only merge components, never split one.",
            "Every condensation arc comes from an actual graph edge.",
        ],
        correctness:
            "Let cu and cv be the components of u and v. If cu equals cv the edge is internal and changes nothing. Otherwise, adding cu -> cv creates a cycle exactly through the components that are reachable from cv and can reach cu: for each such component x there is a walk cv -> x -> cu -> cv. All vertices on those walks become mutually reachable, so they must belong to one SCC. Components outside that intersection cannot lie on such a cycle and keep their reachability relation. Relabeling the intersection and rebuilding the condensation therefore restores the exact SCC partition.",
        complexityRationale:
            "One insertion runs two graph searches and one condensation rebuild, each O(V + E). Over I insertions that is O(I (V + E)). The component map, condensation sets, and edge list each use O(V + E) space.",
        uses: [
            "Online cycle detection in dependency graphs",
            "Incremental analysis of call graphs and module imports",
            "Maintaining web-link or citation components as data arrives",
        ],
        references: [
            "Haeupler, Kavitha, Mathew, Sen, and Tarjan, Incremental cycle detection, topological ordering, and strong component maintenance (2012)",
            "Bender, Fineman, Gilbert, and Tarjan, A new approach to incremental cycles and topological sorting (2016)",
            "Tarjan, Depth-first search and linear graph algorithms (1972)",
        ],
        workedExample:
            "Start with A <-> B, C <-> D, and B -> C. Insert D -> A: C's component reaches A's through B, so all four vertices merge. Inserting E -> A does not merge E because A cannot reach E yet. Inserting A -> E then does merge E, since E now reaches A. Inserting B -> A changes nothing because both are already in the merged component.",
    },
};

export default module;
