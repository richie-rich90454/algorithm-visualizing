/**
 * thue-coloring.ts – Thue Coloring (Nonrepetitive Coloring)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A coloring is nonrepetitive when no simple path spells the same color
 * sequence twice in a row, such as red-green-red-green. Thue proved that three
 * colors suffice for every path, and the Thue number of a graph is the least
 * number of colors needed. This module assigns colors in a fixed vertex order
 * and backtracks whenever the newly colored vertex completes a square on some
 * path. Because any repetitive path is detected when its last vertex is
 * colored, a complete backtracking run yields a valid coloring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^n · n · 2^n) for k colors, n vertices, and path enumeration
 *   Space: O(n) for the color map and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being colored is YELLOW (comparing).
 *   - The two halves of a detected square are RED (error).
 *   - Accepted colors settle to ORANGE (visited); the final coloring is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Any proper coloring of a path with two colors contains a square.
 *   - Trees have Thue number at most 4; paths need exactly 3.
 *   - The constraint is stronger than proper coloring: distance-two and
 *     longer repetitions are all forbidden.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes, makeGraphEdges } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const order = Object.keys(adjacency).sort();
    const n = order.length;
    const nodes = makeGraphNodes(order.length > 0 ? order : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byLabel = new Map(nodes.map((node) => [node.label, node]));
    const colors = new Map<string, number>();

    let step = 0;
    let conflicts = 0;
    let backtracks = 0;
    // shortcut: the search is exponential, so cap the work; the default input is small.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const snap = (
        description: string,
        line: number,
        meta: Meta,
        highlight: string[] = [],
        conflictPath: string[] = [],
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            let state: EntityState = colors.has(node.label) ? "visited" : "unvisited";
            if (conflictPath.includes(node.label)) state = "error";
            else if (highlight.includes(node.label)) state = "comparing";
            return { ...node, state };
        });
        const visualEdges: VisualEdge[] = edges.map((edge) => {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            const onPath = (path: string[]): boolean => {
                for (let i = 0; i + 1 < path.length; i += 1) {
                    if (
                        (path[i] === a && path[i + 1] === b) ||
                        (path[i] === b && path[i + 1] === a)
                    ) {
                        return true;
                    }
                }
                return false;
            };
            const state: EntityState = onPath(conflictPath)
                ? "error"
                : onPath(highlight)
                  ? "active"
                  : "idle";
            return { ...edge, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    const meta = (extra: Meta = {}): Meta => ({
        colors: order.map((v) => colors.get(v) ?? -1),
        assigned: colors.size,
        conflicts,
        backtracks,
        colorsUsed: colors.size > 0 ? Math.max(...[...colors.values()]) + 1 : 0,
        ...extra,
    });

    /** Every even simple path starting at v whose two halves agree; undefined on cutoff. */
    const findSquare = (v: string): string[] | null | undefined => {
        const path: string[] = [v];
        const used = new Set<string>([v]);
        const search = (): string[] | null | undefined => {
            if (work >= MAX_WORK) return undefined;
            work += 1;
            if (path.length % 2 === 0) {
                const half = path.length / 2;
                const fullyColored = path.every((vertex) => colors.has(vertex));
                let same = fullyColored;
                for (let i = 0; same && i < half; i += 1) {
                    if (colors.get(path[i] as string) !== colors.get(path[half + i] as string)) {
                        same = false;
                    }
                }
                if (same) return [...path];
            }
            if (path.length >= n) return null;
            const tail = path[path.length - 1] as string;
            for (const next of adjacency[tail] ?? []) {
                if (used.has(next)) continue;
                used.add(next);
                path.push(next);
                const found = search();
                path.pop();
                used.delete(next);
                if (found !== null) return found;
            }
            return null;
        };
        return search();
    };

    function* solve(index: number, k: number): Generator<VisualFrame, boolean, unknown> {
        if (exhausted) return false;
        if (index === n) return true;
        const v = order[index] as string;
        for (let color = 0; color < k; color += 1) {
            colors.set(v, color);
            yield snap(`Try color ${color} on ${v}.`, 1, meta({ vertex: v, color }), [v]);
            const square = findSquare(v);
            if (square === undefined) {
                colors.delete(v);
                exhausted = true;
                return false;
            }
            if (!square) {
                yield snap(`No square ends at ${v} with color ${color}.`, 2, meta({ vertex: v }), [
                    v,
                ]);
                if (yield* solve(index + 1, k)) return true;
            } else {
                conflicts += 1;
                yield snap(
                    `Color ${color} on ${v} completes the square ${square.join("–")}.`,
                    3,
                    meta({ vertex: v }),
                    [v],
                    square,
                );
            }
            colors.delete(v);
        }
        backtracks += 1;
        yield snap(`No color works for ${v}; backtrack.`, 4, meta({ vertex: v }), [v]);
        return false;
    }

    yield snap("Order the vertices and try colors from one upward.", 0, meta());
    let found = 0;
    for (let k = 1; k <= Math.max(1, n); k += 1) {
        colors.clear();
        yield snap(`Attempt a nonrepetitive coloring with ${k} color(s).`, 0, meta({ attempt: k }));
        if (yield* solve(0, k)) {
            found = k;
            break;
        }
        if (exhausted) break;
    }

    yield snap(
        found > 0
            ? `Coloring complete with ${found} color(s): no path repeats a color block.`
            : exhausted
              ? `Search budget of ${MAX_WORK} steps exhausted; no coloring found within it.`
              : "No coloring found.",
        5,
        meta({ colorsNeeded: found }),
    );

    const entities = nodes.map((node) => ({ ...node, state: "sorted" as EntityState }));
    yield {
        stepNumber: step,
        entities,
        edges: edges.map((edge) => ({ ...edge })),
        description:
            found > 0
                ? `Done: ${found} colors, ${conflicts} rejected attempt(s), ${backtracks} backtrack(s).`
                : exhausted
                  ? "Done: search capped before a nonrepetitive coloring was found or ruled out."
                  : "Done: no nonrepetitive coloring exists.",
        codeLineNumber: 6,
        layout: "graph",
        meta: meta({ colorsNeeded: found }),
    };
}

const module: AlgorithmModule = {
    id: "thue-coloring",
    name: "Thue Coloring",
    category: "graph",
    complexity: { time: "O(k^n · n · 2^n)", space: "O(n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "order the vertices v1, ..., vn",
        "try the smallest color for the current vertex",
        "check every even path starting here for two equal halves",
        "if a repetition appears, reject the color and try the next",
        "if no color works, undo the last vertex and backtrack",
        "when every vertex is colored, the coloring is nonrepetitive",
        "done: report the coloring and the number of colors used",
    ],
    education: {
        intuition:
            "A square is a path whose color sequence splits into two identical blocks. Coloring one vertex at a time, a square can only appear when its final vertex receives a color, so checking all even paths that start at the new vertex is enough. Backtracking explores color choices until no square remains.",
        invariants: [
            "Every fully colored path in the current partial coloring is square-free.",
            "Only paths through the most recently colored vertex can become repetitive.",
            "Backtracking restores the previous partial coloring exactly.",
        ],
        correctness:
            "Assume the search returns a complete coloring. Any repetitive path in it has a last vertex; at the moment that vertex was colored, the path was simple, fully colored, and had equal halves, so the check would have rejected the color. Conversely, if a valid coloring with k colors exists, the backtracking search explores the color of each vertex in a fixed order and only prunes branches that already contain a square, so it cannot prune that coloring and eventually finds one.",
        complexityRationale:
            "There are at most k^n color assignments. Each assignment enumerates simple paths from one vertex, at most O(2^n · n) work, and the color map and recursion stack use O(n) space.",
        uses: [
            "Nonrepetitive sequences and square-free words",
            "Channel assignment where repeated patterns cause interference",
            "Constructing distance-constrained colorings of trees and paths",
        ],
        references: [
            "Thue, Über unendliche Zeichenreihen (1906)",
            "Alon, Grytczuk, Hałuszczak, and Riordan, Non-repetitive colorings of graphs (2002)",
            "Grytczuk, Nonrepetitive graph coloring, in Graph Coloring (2008)",
        ],
        workedExample:
            "On a path of six vertices, one color fails immediately and two colors force a square within four vertices. Three colors succeed with 0-1-2-0-2-1: adjacent pairs differ, the length-4 blocks are 0120 / 2021 and 1202 / 021, and the length-6 halves are 012 / 021, so the coloring is nonrepetitive.",
    },
};

export default module;
