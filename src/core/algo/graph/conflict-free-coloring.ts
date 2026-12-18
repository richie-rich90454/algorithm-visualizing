/**
 * conflict-free-coloring.ts – Conflict-Free Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A coloring is conflict-free when every closed neighborhood N[v] contains a
 * color that appears exactly once in it. This is weaker than a proper coloring
 * (adjacent vertices may share a color) but stronger than an arbitrary one:
 * the unique color in each neighborhood acts as a local identifier, which is
 * exactly what wireless base-station assignment and frequency planning need.
 *
 * The module computes the conflict-free chromatic number exactly for a small
 * graph by trying k = 1, 2, ... and backtracking over color assignments. Color
 * names are kept canonical: a vertex may use only colors already in use plus
 * one new color, which removes permutations that differ only by renaming.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * n^2) worst case over the backtracking tree
 *   Space: O(n) for the assignment plus O(frames * n) for the snapshots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Assigned vertices are tinted by their color (state cycles through the
 *     palette) and labeled with the color index.
 *   - The neighborhood under inspection is YELLOW (comparing).
 *   - A rejected neighborhood flashes RED (error); the winning coloring ends
 *     GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["D", "E", "F"],
    B: ["D", "E", "F"],
    C: ["D", "E", "F"],
    D: ["A", "B", "C"],
    E: ["A", "B", "C"],
    F: ["A", "B", "C"],
};

const COLOR_STATES: EntityState[] = ["visited", "comparing", "highlight", "pivot", "path"];

const MAX_VERTICES = 12;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;

    const vertices: string[] = [];
    const seen = new Set<string>();
    for (const [source, neighbors] of Object.entries(raw)) {
        if (!seen.has(source)) {
            seen.add(source);
            vertices.push(source);
        }
        for (const target of Array.isArray(neighbors) ? neighbors : []) {
            if (typeof target === "string" && !seen.has(target)) {
                seen.add(target);
                vertices.push(target);
            }
        }
    }
    const present = new Set(vertices);
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [
            ...new Set((raw[vertex] ?? []).filter((target) => present.has(target))),
        ];
    }
    const closed = new Map<string, string[]>(
        vertices.map((vertex) => [vertex, [vertex, ...(adjacency[vertex] ?? [])]]),
    );

    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const coloring = new Map<string, number>();
    let witness: Map<string, number> | null = null;
    let answer = 0;
    let inspected = "";
    let step = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const color = coloring.get(node.label);
            let state: EntityState = "unvisited";
            if (color !== undefined) {
                state = COLOR_STATES[color % COLOR_STATES.length] ?? "visited";
            }
            if (node.label === inspected) {
                state = "error";
            }
            return {
                ...node,
                label: color === undefined ? node.label : `${node.label}:${color}`,
                state,
                metadata: { ...node.metadata, color: color ?? -1 },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                k: answer,
                colored: coloring.size,
                coloring: Object.fromEntries(coloring),
                ...meta,
            },
        };
    };

    function* search(
        position: number,
        k: number,
        used: number,
    ): Generator<VisualFrame, boolean, unknown> {
        if (position === vertices.length) {
            yield snap("Every vertex has a color: inspect each closed neighborhood.", 3, { k });
            for (const vertex of vertices) {
                const tally = new Map<number, number>();
                for (const member of closed.get(vertex) ?? []) {
                    const color = coloring.get(member) ?? -1;
                    tally.set(color, (tally.get(color) ?? 0) + 1);
                }
                const unique = [...tally.values()].some((count) => count === 1);
                if (!unique) {
                    inspected = vertex;
                    yield snap(
                        `N[${vertex}] has no color used exactly once: discard this coloring.`,
                        3,
                        {
                            k,
                            neighborhood: vertex,
                        },
                    );
                    inspected = "";
                    return false;
                }
                yield snap(`N[${vertex}] has a unique color: keep checking.`, 3, {
                    k,
                    neighborhood: vertex,
                });
            }
            witness = new Map(coloring);
            answer = k;
            yield snap(`Every neighborhood is conflict-free with k = ${k} colors.`, 3, { k });
            return true;
        }

        const vertex = vertices[position] as string;
        const limit = Math.min(k - 1, used);
        for (let color = 0; color <= limit; color += 1) {
            coloring.set(vertex, color);
            yield snap(`Assign color ${color} to ${vertex} (colors in use: ${used}).`, 2, {
                k,
                vertex,
                color,
            });
            if (yield* search(position + 1, k, Math.max(used, color + 1))) {
                return true;
            }
            coloring.delete(vertex);
            yield snap(`No completion with ${vertex} = ${color}: undo and try the next color.`, 2, {
                k,
                vertex,
                color,
            });
        }
        return false;
    }

    yield snap(`Read ${vertices.length} vertices and their closed neighborhoods.`, 0, {
        vertices: vertices.length,
    });

    if (vertices.length > MAX_VERTICES) {
        yield snap(
            `Input has ${vertices.length} vertices; the exact conflict-free search is capped at ${MAX_VERTICES}, so the chromatic number is undecided.`,
            1,
            { conflictFree: "undecided", capped: true },
        );
        return;
    }

    for (let k = 1; k <= vertices.length; k += 1) {
        coloring.clear();
        yield snap(`Try to color the graph with k = ${k} color(s).`, 1, { k });
        if (yield* search(0, k, 0)) {
            break;
        }
    }

    const finalWitness: Map<string, number> = witness ?? new Map();
    coloring.clear();
    for (const [vertex, color] of finalWitness) {
        coloring.set(vertex, color);
    }
    inspected = "";
    yield snap(
        witness
            ? `Conflict-free chromatic number is ${answer}, witnessed by ${vertices
                  .map((vertex) => `${vertex}:${finalWitness.get(vertex)}`)
                  .join(", ")}.`
            : "No coloring was found.",
        4,
        { k: answer, coloring: Object.fromEntries(finalWitness) },
    );
}

const module: AlgorithmModule = {
    id: "conflict-free-coloring",
    name: "Conflict-Free Coloring",
    category: "graph",
    complexity: { time: "O(n! * n^2) worst case", space: "O(n) search space" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph G and its closed neighborhoods N[v]",
        "for k = 1, 2, 3, ...:",
        "  try to color the vertices with k colors, one vertex at a time, allowing only colors 0..used (canonical names)",
        "  when every vertex has a color, check each N[v] for a color used exactly once; discard if some N[v] lacks one, otherwise return k",
        "done: report the minimum k and a witness coloring",
    ],
    education: {
        intuition:
            "In a conflict-free coloring each vertex's closed neighborhood must contain a color that occurs nowhere else nearby. That unique color identifies the neighborhood even though the coloring is not proper. The exact search tries the smallest number of colors first and backtracks over assignments, renaming colors canonically so that symmetric choices are explored only once.",
        invariants: [
            "Every assigned vertex has a color in 0..k-1, and colors are introduced one at a time.",
            "A coloring is accepted only after every closed neighborhood was checked.",
            "If a coloring with k colors is rejected, no renaming of it would be accepted either.",
        ],
        correctness:
            "The backtracking enumerates every canonical color assignment with at most k colors: symmetry breaking only removes assignments that are permutations of an explored one, and permutations preserve the multiset of counts in every neighborhood, so they cannot change acceptance. Acceptance requires a color with count exactly one in each N[v], which is the definition of conflict-free. Since k increases from 1, the first accepted k is the minimum. If no k up to n succeeds, using more colors than vertices could not help.",
        complexityRationale:
            "The search tree has at most k^n leaves and each leaf check costs O(n^2) over all neighborhoods, giving the worst-case bound; symmetry breaking cuts this substantially in practice. Each frame copies n entities, so the stored snapshots dominate memory.",
        uses: [
            "Frequency assignment for wireless base stations",
            "Register allocation where neighborhoods need a distinguishing color",
            "Robust identification codes and sensor placement",
        ],
        references: [
            "Even, Lotker, Ron, and Smorodinsky, Conflict-free colorings of simple geometric regions with applications to frequency assignment, SIAM Journal on Computing, 2003",
            "Kuhn, On the complexity of conflict-free coloring, ICALP 2009",
            "Pach and Tardos, Conflict-free colorings of graphs, Combinatorica 2009",
        ],
        workedExample:
            "On K(3,3), one color fails because every closed neighborhood has four vertices of one color. Two colors suffice: give one side color 0 and the other side color 1. Then N[x] for x on the first side has one vertex of color 0 and three of color 1, so color 0 is unique, and symmetrically for the other side. The search rejects k = 1 and accepts k = 2.",
    },
};

export default module;
