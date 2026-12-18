/**
 * mm-bidirectional-search.ts – MM Bidirectional Heuristic Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MM runs A* from the start and from the goal at the same time, but it orders
 * each open list by a priority that balances the two frontiers:
 *
 *     pr(n) = max(f(n), 2 g(n))
 *
 * The factor 2 g keeps either search from wandering more than halfway to the
 * other side, so the two searches are guaranteed to meet in the middle instead
 * of one of them finishing the whole job. A global upper bound U is the best
 * start-goal path seen so far, updated whenever a node is generated that is
 * already open in the opposite direction. The search stops once U is no larger
 * than a proven lower bound on any undiscovered solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) per direction in the worst case, often much less
 *   Space: O(V) for the two open and closed sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being expanded is YELLOW (comparing).
 *   - Forward-closed nodes are BLUE (visited), backward-closed ones ORANGE
 *     (highlight), and nodes closed by both are GREEN (sorted).
 *   - The best known solution is shown in the caption and metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal with admissible heuristics.
 *   - Neither search expands a node farther than half the optimal cost.
 *   - The meeting check happens on generation, not only on expansion.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

/** One search direction with its own bookkeeping. */
interface Direction {
    name: "forward" | "backward";
    g: Map<string, number>;
    open: Set<string>;
    closed: Set<string>;
    parent: Map<string, string | null>;
    neighbors: (v: string) => Array<[string, number]>;
    h: Map<string, number>;
}

/**
 * The MM generator.
 *
 * @param input `{ graph, start, target, heuristicForward, heuristicBackward }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            start?: string;
            target?: string;
            heuristicForward?: Record<string, number>;
            heuristicBackward?: Record<string, number>;
        } | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 4],
            ["C", 2],
        ],
        B: [
            ["D", 5],
            ["E", 3],
        ],
        C: [
            ["B", 1],
            ["D", 8],
        ],
        D: [
            ["E", 2],
            ["F", 6],
        ],
        E: [["F", 1]],
        F: [],
    };
    const start = task.start ?? "A";
    const target = task.target ?? "F";

    // Reverse adjacency so the backward search walks edges toward the start.
    const reverse: Record<string, Array<[string, number]>> = {};
    for (const [u, out] of Object.entries(graph)) {
        if (!reverse[u]) {
            reverse[u] = [];
        }
        for (const [v, weight] of out) {
            reverse[v] = [...(reverse[v] ?? []), [u, weight]];
        }
    }

    const isDefault = task.graph === undefined;
    const heuristicForward: Record<string, number> =
        task.heuristicForward ?? (isDefault ? { A: 5, B: 3, C: 4, D: 2, E: 1, F: 0 } : {});
    const heuristicBackward: Record<string, number> =
        task.heuristicBackward ?? (isDefault ? { A: 0, B: 3, C: 2, D: 4, E: 3, F: 5 } : {});

    const vertices = [...new Set([...Object.keys(graph), ...Object.keys(reverse)])];
    const nodes = makeGraphNodes(vertices);
    const edges = makeWeightedEdges(graph);

    let epsilon = Infinity;
    for (const out of Object.values(graph)) {
        for (const [, weight] of out) {
            epsilon = Math.min(epsilon, weight);
        }
    }
    if (!Number.isFinite(epsilon)) {
        epsilon = 0;
    }

    const forward: Direction = {
        name: "forward",
        g: new Map([[start, 0]]),
        open: new Set([start]),
        closed: new Set(),
        parent: new Map([[start, null]]),
        neighbors: (v) => graph[v] ?? [],
        h: new Map(Object.entries(heuristicForward)),
    };
    const backward: Direction = {
        name: "backward",
        g: new Map([[target, 0]]),
        open: new Set([target]),
        closed: new Set(),
        parent: new Map([[target, null]]),
        neighbors: (v) => reverse[v] ?? [],
        h: new Map(Object.entries(heuristicBackward)),
    };

    const fValue = (dir: Direction, v: string): number =>
        (dir.g.get(v) ?? Infinity) + (dir.h.get(v) ?? 0);
    const prValue = (dir: Direction, v: string): number =>
        Math.max(fValue(dir, v), 2 * (dir.g.get(v) ?? Infinity));
    const minOver = (dir: Direction, fn: (v: string) => number): number => {
        let best = Infinity;
        for (const v of dir.open) {
            best = Math.min(best, fn(v));
        }
        return best;
    };

    const chain = (dir: Direction, v: string): string[] => {
        const out: string[] = [];
        let cursor: string | null = v;
        while (cursor !== null) {
            out.push(cursor);
            cursor = dir.parent.get(cursor) ?? null;
        }
        return out;
    };

    let U = Infinity;
    let bestPath: string[] = [];
    let expandedForward = 0;
    let expandedBackward = 0;
    let step = 0;

    const states = (expanded: string): Map<number, EntityState> => {
        const map = new Map<number, EntityState>();
        vertices.forEach((v, index) => {
            const inF = forward.closed.has(v) || forward.open.has(v);
            const inB = backward.closed.has(v) || backward.open.has(v);
            if (v === expanded) {
                map.set(index, "comparing");
            } else if (forward.closed.has(v) && backward.closed.has(v)) {
                map.set(index, "sorted");
            } else if (inF && inB) {
                map.set(index, "highlight");
            } else if (forward.closed.has(v)) {
                map.set(index, "visited");
            } else if (backward.closed.has(v)) {
                map.set(index, "pivot");
            } else if (inF) {
                map.set(index, "active");
            } else if (inB) {
                map.set(index, "unvisited");
            }
        });
        return map;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        expanded: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const stateMap = states(expanded);
        return {
            stepNumber: step++,
            entities: nodes.map((node, index) => {
                const v = node.label;
                const gf = forward.g.get(v);
                const gb = backward.g.get(v);
                return {
                    ...node,
                    label: `${v} ${gf === undefined ? "-" : gf}/${gb === undefined ? "-" : gb}`,
                    state: stateMap.get(index) ?? "unvisited",
                };
            }),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                U: Number.isFinite(U) ? U : -1,
                expandedForward,
                expandedBackward,
                ...extra,
            },
        };
    };

    yield frame(
        `MM from ${start} to ${target}: both searches start at g = 0 with U = infinity.`,
        0,
        "",
    );

    let rounds = 0;
    while (forward.open.size > 0 && backward.open.size > 0) {
        rounds += 1;
        if (rounds > 200) {
            break;
        }

        yield frame(
            `Round ${rounds}: forward open list has ${forward.open.size} node(s), backward has ${backward.open.size}.`,
            1,
            "",
        );

        const prminF = minOver(forward, (v) => prValue(forward, v));
        const prminB = minOver(backward, (v) => prValue(backward, v));
        const C = Math.min(prminF, prminB);
        const fminF = minOver(forward, (v) => fValue(forward, v));
        const fminB = minOver(backward, (v) => fValue(backward, v));
        const gminF = minOver(forward, (v) => forward.g.get(v) ?? Infinity);
        const gminB = minOver(backward, (v) => backward.g.get(v) ?? Infinity);

        yield frame(`C = ${C}: forward priority ${prminF}, backward priority ${prminB}.`, 2, "", {
            C,
            fminF,
            fminB,
            gminF,
            gminB,
        });

        if (U <= Math.max(C, fminF, fminB, gminF + gminB + epsilon)) {
            yield frame(
                `Stop: U = ${U} is at most the best remaining lower bound, so no cheaper solution exists.`,
                3,
                "",
                { C, bound: Math.max(C, fminF, fminB, gminF + gminB + epsilon) },
            );
            break;
        }
        yield frame(
            `Bound check: U = ${Number.isFinite(U) ? U : "infinity"} still exceeds the lower bound ${Math.max(C, fminF, fminB, gminF + gminB + epsilon)}, so keep searching.`,
            3,
            "",
            { C, bound: Math.max(C, fminF, fminB, gminF + gminB + epsilon) },
        );

        const dir = C === prminF ? forward : backward;
        yield frame(`Expand in the ${dir.name} direction because its priority is C.`, 4, "");

        // Pick the min-priority node, breaking ties by the smaller g.
        let chosen = "";
        let bestPr = Infinity;
        let bestG = Infinity;
        for (const v of dir.open) {
            const pr = prValue(dir, v);
            const g = dir.g.get(v) ?? Infinity;
            if (pr < bestPr || (pr === bestPr && g < bestG)) {
                chosen = v;
                bestPr = pr;
                bestG = g;
            }
        }
        if (chosen === "") {
            break;
        }

        dir.open.delete(chosen);
        dir.closed.add(chosen);
        if (dir === forward) {
            expandedForward += 1;
        } else {
            expandedBackward += 1;
        }

        yield frame(
            `${dir.name} expands ${chosen} (g = ${dir.g.get(chosen)}, f = ${fValue(dir, chosen)}, priority ${prValue(dir, chosen)}).`,
            5,
            chosen,
        );

        const other = dir === forward ? backward : forward;
        for (const [child, weight] of dir.neighbors(chosen)) {
            yield frame(
                `Look at the ${dir.name} edge ${chosen} to ${child} with weight ${weight}.`,
                6,
                chosen,
            );
            const tentative = (dir.g.get(chosen) ?? 0) + weight;
            const known = dir.g.get(child);
            const inSeen = dir.open.has(child) || dir.closed.has(child);

            if (known !== undefined && inSeen && known <= tentative) {
                yield frame(
                    `${child} is already ${dir.open.has(child) ? "open" : "closed"} with g = ${known}, so ${tentative} cannot improve it.`,
                    7,
                    chosen,
                );
                continue;
            }

            if (inSeen) {
                dir.open.delete(child);
                dir.closed.delete(child);
            }
            dir.g.set(child, tentative);
            dir.parent.set(child, chosen);
            dir.open.add(child);

            yield frame(
                `Set ${dir.name} g(${child}) = ${tentative} via ${chosen}${inSeen ? " and reopen it" : ""}.`,
                7,
                child,
            );

            if (other.open.has(child) || other.closed.has(child)) {
                const candidate = tentative + (other.g.get(child) ?? Infinity);
                if (candidate < U) {
                    U = candidate;
                    const forwardPart =
                        dir === forward ? chain(forward, child) : chain(backward, child);
                    const backwardPart =
                        dir === forward ? chain(backward, child) : chain(forward, child);
                    bestPath =
                        dir === forward
                            ? [...forwardPart.reverse(), ...backwardPart.slice(1)]
                            : [...backwardPart.reverse(), ...forwardPart.slice(1)];
                    yield frame(
                        `${child} is open in both directions – new solution ${bestPath.join(" -> ")} with cost ${U}.`,
                        8,
                        child,
                        { solution: bestPath.join("->") },
                    );
                }
            }
        }
    }

    yield frame(
        Number.isFinite(U)
            ? `Done: MM returns the optimal cost ${U} for path ${bestPath.join(" -> ")}.`
            : "Done: no path exists between the start and the target.",
        9,
        "",
        { solution: bestPath.join("->") },
    );
}

/** The MM module, registered with the engine. */
const module: AlgorithmModule = {
    id: "mm-bidirectional-search",
    name: "MM Bidirectional Search",
    category: "shortest-path",
    complexity: { time: "O(E log V)", space: "O(V)" },
    defaultInput: {
        start: "A",
        target: "F",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize both searches at start and goal with g = 0 and U = infinity",
        "while both open lists are non-empty",
        "compute C = min(prminF, prminB) with priority max(f, 2g)",
        "stop when U is at most max(C, fminF, fminB, gminF + gminB + epsilon)",
        "choose the direction whose minimum priority is C",
        "expand its best node n: move n from open to closed",
        "for each neighbor c of n in the expansion direction",
        "skip when g(c) cannot improve; else update g(c), reopen, record parent",
        "if c is open in the other direction, update U with gF(c) + gB(c)",
        "done: report the optimal path cost U",
    ],
    education: {
        intuition:
            "Bidirectional search sounds like free speed, but two A* searches can pass each other without ever meeting, and the usual stopping rule can then return a non-optimal path. MM fixes this by changing the priority to max(f, 2g): a search is held back once it has traveled more than halfway, so the frontiers are forced to meet in the middle. A shared upper bound U from any meeting lets the search stop as soon as no undiscovered path could be cheaper.",
        invariants: [
            "pr(n) = max(f(n), 2 g(n)) is at least the cost of any optimal path through n while g(n) is within half of it.",
            "U is the cost of a real start-goal path, so it never drops below the optimum.",
            "Each search's g values are the best path costs found so far in that direction.",
        ],
        correctness:
            "For any optimal path not yet found, there is a node on it open in the forward search and one open in the backward search. Since the gap between them has non-negative cost, one of the two has g at most half the optimal cost, so its priority max(f, 2g) is at most the optimal cost. Thus C stays at most the optimal cost until an optimal path is found, while U is always at least it. When U becomes no larger than C (or the other lower bounds), U equals the optimal cost. Reopening nodes and checking meetings on generation keep the g values and U consistent with this argument.",
        complexityRationale:
            "Each expansion removes one node from an open list and relaxes its incident edges, exactly like A*, so a direction costs O(E log V) with a heap. The priority and bound computations scan the open lists, O(V) per round in this direct implementation. Two open lists, closed sets, and g maps use O(V) space.",
        uses: [
            "Route planning where both endpoints are known",
            "Puzzle and planning domains solved from both ends",
            "Teaching why naive bidirectional A* can be incorrect",
        ],
        references: [
            "R. C. Holte, A. Felner, G. Sharon, N. R. Sturtevant, and J. Chen, MM: A bidirectional search algorithm that is guaranteed to meet in the middle, Artificial Intelligence 252 (2017)",
            "R. C. Holte, A. Felner, G. Sharon, and N. R. Sturtevant, Bidirectional Search That Is Guaranteed to Meet in the Middle, AAAI 2016",
            "I. Pohl, Bi-directional search, Machine Intelligence 6 (1971)",
        ],
        workedExample:
            "On the six-node graph A-B 4, A-C 2, B-D 5, B-E 3, C-B 1, C-D 8, D-E 2, D-F 6, E-F 1, the optimal A to F route is A-C-B-E-F with cost 7. The forward search reaches C and B cheaply while the backward search from F reaches E and D. Since priorities include 2g, neither side expands past the midpoint, and when a generated node is open on the other side U becomes 7, after which the stopping bound proves it cannot be improved.",
    },
};

export default module;
