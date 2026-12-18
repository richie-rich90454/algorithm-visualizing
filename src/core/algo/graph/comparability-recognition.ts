/**
 * comparability-recognition.ts – Comparability Graph Recognition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A graph is a comparability graph when its edges can be oriented so that the
 * result is a transitive relation: whenever a → b and b → c are oriented edges,
 * a → c must also be an edge and must be oriented a → c. Such an orientation is
 * exactly the comparability graph of a partial order, so recognizing the class
 * is the same as deciding whether a poset hides inside the graph.
 *
 * This module decides the question by backtracking over edge orientations. Each
 * choice is followed by a propagation pass that forces every orientation implied
 * by transitivity. If a forced orientation clashes with an earlier one, or if
 * transitivity would demand a missing edge, the branch is abandoned and the
 * opposite orientation is tried.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^m · (n + m)) worst case over m edges
 *   Space: O(n + m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Oriented edges are drawn with an arrow in a PATH state.
 *   - The edge currently being decided is YELLOW (comparing).
 *   - A branch killed by a contradiction flashes RED (error).
 *   - A successful transitive orientation is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A partial orientation extends to a transitive one only if propagation
 *     never produces a contradiction.
 *   - Every comparability graph has at least one transitive orientation, and
 *     the search finds it.
 *   - Odd cycles of length at least 5 are the smallest obstructions.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Dir = 1 | -1;

const key = (lo: string, hi: string): string => `${lo}|${hi}`;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };

    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels);
    const edgeSet = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v) {
                continue;
            }
            const [lo, hi] = u < v ? [u, v] : [v, u];
            const k = key(lo as string, hi as string);
            if (!edgeSet.has(k)) {
                edgeSet.add(k);
                pairs.push([lo as string, hi as string]);
            }
        }
    }

    const arcs = (dir: Map<string, Dir>): Array<[string, string]> => {
        const result: Array<[string, string]> = [];
        for (const [lo, hi] of pairs) {
            const o = dir.get(key(lo, hi));
            if (o === 1) {
                result.push([lo, hi]);
            } else if (o === -1) {
                result.push([hi, lo]);
            }
        }
        return result;
    };

    /** Force every orientation implied by transitivity; report a clash. */
    const propagate = (dir: Map<string, Dir>): "ok" | "contradiction" => {
        let changed = true;
        while (changed) {
            changed = false;
            const out = new Map<string, string[]>();
            for (const [a, b] of arcs(dir)) {
                const list = out.get(a) ?? [];
                list.push(b);
                out.set(a, list);
            }
            for (const [a, mids] of out) {
                for (const b of mids) {
                    for (const c of out.get(b) ?? []) {
                        if (a === c) {
                            continue;
                        }
                        const [lo, hi] = a < c ? [a, c] : [c, a];
                        const k = key(lo as string, hi as string);
                        if (!edgeSet.has(k)) {
                            return "contradiction";
                        }
                        const required: Dir = a < c ? 1 : -1;
                        const existing = dir.get(k);
                        if (existing === undefined) {
                            dir.set(k, required);
                            changed = true;
                        } else if (existing !== required) {
                            return "contradiction";
                        }
                    }
                }
            }
        }
        return "ok";
    };

    let found = false;
    let finalDir: Map<string, Dir> | null = null;
    let step = 0;
    const snap = (
        description: string,
        line: number,
        dir: Map<string, Dir> | null,
        focus: [string, string] | null,
        bad: boolean,
    ): VisualFrame => {
        const orientation = dir ?? new Map<string, Dir>();
        const focusKey = focus ? key(focus[0], focus[1]) : "";
        const entities: VisualEntity[] = nodes.map((node) => {
            const label = node.label;
            const touching = pairs.some(
                ([lo, hi]) => (lo === label || hi === label) && orientation.has(key(lo, hi)),
            );
            const isFocus = focus ? focus[0] === label || focus[1] === label : false;
            return {
                ...node,
                state: isFocus ? "comparing" : touching ? "visited" : "unvisited",
            };
        });
        const edges: VisualEdge[] = pairs.map(([lo, hi]) => {
            const k = key(lo, hi);
            const o = orientation.get(k);
            const isFocus = k === focusKey;
            let state: VisualEdge["state"];
            if (isFocus && o === undefined) {
                state = "comparing";
            } else if (isFocus && bad) {
                state = "error";
            } else if (isFocus) {
                state = "active";
            } else if (o === undefined) {
                state = "idle";
            } else {
                state = "path";
            }
            return {
                id: `edge-${lo}-${hi}`,
                sourceId: `node-${o === -1 ? hi : lo}`,
                targetId: `node-${o === -1 ? lo : hi}`,
                label: "",
                state,
                directed: o !== undefined,
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                oriented: orientation.size,
                edges: pairs.length,
                comparable: found,
            },
        };
    };

    yield snap(
        "Comparability recognition – every edge starts unoriented.",
        0,
        new Map(),
        null,
        false,
    );

    function* search(dir: Map<string, Dir>): Generator<VisualFrame, void, unknown> {
        if (found) {
            return;
        }
        const working = new Map(dir);
        yield snap("Propagate the orientations forced by transitivity.", 3, working, null, false);
        if (propagate(working) === "contradiction") {
            yield snap(
                "A forced orientation clashes – abandon this branch.",
                4,
                working,
                null,
                true,
            );
            return;
        }
        if (working.size === pairs.length) {
            found = true;
            finalDir = working;
            yield snap(
                "All edges oriented transitively – this is a comparability graph.",
                5,
                working,
                null,
                false,
            );
            return;
        }
        const nextPair = pairs.find(([lo, hi]) => !working.has(key(lo, hi)));
        if (!nextPair) {
            return;
        }
        const [lo, hi] = nextPair;
        yield snap(`Pick the unoriented edge ${lo}–${hi}.`, 1, working, nextPair, false);

        for (const o of [1, -1] as Dir[]) {
            if (found) {
                return;
            }
            const next = new Map(working);
            next.set(key(lo, hi), o);
            const from = o === 1 ? lo : hi;
            const to = o === 1 ? hi : lo;
            yield snap(
                `Try the orientation ${from} → ${to}.`,
                o === 1 ? 2 : 6,
                next,
                nextPair,
                false,
            );
            yield* search(next);
        }
    }

    const MAX_EDGES = 20;
    if (pairs.length > MAX_EDGES) {
        const capped = snap(
            `Input has ${pairs.length} edges; the backtracking orientation search is capped at ${MAX_EDGES}, so comparability is undecided.`,
            0,
            null,
            null,
            false,
        );
        capped.meta.comparable = "undecided";
        capped.meta.capped = true;
        yield capped;
        return;
    }
    yield* search(new Map());

    yield finalDir
        ? snap("Done – a transitive orientation exists.", 7, finalDir, null, false)
        : snap(
              "Done – no transitive orientation exists; the graph is not comparability.",
              7,
              new Map(),
              null,
              false,
          );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Orient every edge so the arrows behave like a partial order: if a points to b and b points to c, then a must point to c. Some orientations are forced by this rule, and a wrong first guess quickly contradicts itself. Backtracking with propagation finds a consistent orientation if one exists.",
        invariants: [
            "Every orientation in the working map is either chosen or forced by transitivity.",
            "A branch is discarded only when transitivity would require a missing edge or a clashing direction.",
            "When the working map covers all edges without contradiction, it is a transitive orientation.",
        ],
        correctness:
            "A completed orientation with no contradiction is transitive by construction, since propagation has closed it under the rule a → b, b → c implies a → c. Conversely, any transitive orientation of the graph agrees with every forced choice, so the backtracking can never prune the branch containing it. Exhausting both orientations of an edge therefore loses no solution, and the search reports success exactly when one exists.",
        complexityRationale:
            "Each of the m edges is branched at most twice, so there are at most 2^m leaves. Propagation scans the current directed paths, costing O(n + m) per call. The orientation maps and adjacency structures use O(n + m) space.",
        uses: [
            "Recognizing comparability graphs in perfect-graph algorithms",
            "Testing whether a relation can be extended to a partial order",
            "Transitive orientation as a subroutine in modular decomposition",
            "Scheduling with precedence constraints",
        ],
        references: [
            "M. C. Golumbic, Algorithmic Graph Theory and Perfect Graphs, 1980",
            "A. K. Chandra and M. C. Golumbic, Transitive orientation of comparability graphs, 1975",
            "T. Gallai, Transitiv orientierbare Graphen, 1967",
        ],
        workedExample:
            "On the 4-cycle A–B–C–D–A, orienting A→B, A→D and then B→C forces A→C, but A and C are not adjacent, so that branch fails. Orienting C→B instead gives A→B, A→D, C→B, C→D, which has no length-2 directed path and is transitive. The square is therefore a comparability graph.",
    },
    id: "comparability-recognition",
    name: "Comparability Graph Recognition",
    category: "graph",
    complexity: { time: "O(2^m · (n + m))", space: "O(n + m)" },
    defaultInput: {
        graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph; every edge starts unoriented",
        "pick an unoriented edge e = {u, v}",
        "try orienting e as u → v",
        "propagate: if a → b and b → c, require a → c",
        "if a required orientation contradicts an existing one, fail and undo",
        "if every edge is oriented consistently, the graph is comparability",
        "otherwise try the opposite orientation v → u",
        "done: report a transitive orientation or that none exists",
    ],
};

export default module;
