/**
 * enforced-hill-climbing.ts – Enforced Hill Climbing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Enforced hill climbing (EHC) is a local search that refuses to stay on a
 * plateau. From the current state it first looks for a neighbor with a
 * strictly smaller heuristic and moves to the best one. When every neighbor
 * is equal or worse, it does not stop: it runs a breadth-first search outward
 * until it finds any state with a strictly smaller heuristic, then jumps
 * there. Because the heuristic strictly decreases on every move, the walk
 * cannot cycle and reaches a goal or a dead end in at most |V| moves.
 *
 * EHC is the fast search inside planners such as Fast Downward. It is
 * incomplete: the breadth-first escape is only as good as the heuristic, and
 * a misleading heuristic can trap the walk in a local minimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V·(V+E)) worst – each escape runs a full breadth-first search
 *   Space: O(V) – the visited set of one breadth-first search
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current state is PINK (highlight); an improving neighbor is YELLOW
 *     (comparing).
 *   - A state reached by the breadth-first escape flashes RED (swapped).
 *   - The final goal (or dead end) is GREEN (sorted) or RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The heuristic is strictly decreasing along the reported states.
 *   - The breadth-first escape finds the nearest better state, not the best.
 *   - Deterministic: neighbors are visited in sorted order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A tiny directed state graph with one plateau that forces an escape. */
const NODES = ["A", "B", "C", "D", "E", "F", "G"] as const;
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "E"],
    ["B", "F"],
    ["C", "D"],
    ["E", "F"],
    ["F", "D"],
    ["D", "G"],
];
const H: Record<string, number> = { A: 5, B: 3, C: 4, D: 2, E: 4, F: 3, G: 0 };
const GOAL = "G";

/** Undirected neighbors of a state, in a deterministic sorted order. */
function neighbors(id: string): string[] {
    const out: string[] = [];
    for (const [from, to] of EDGES) {
        if (from === id) out.push(to);
        else if (to === id) out.push(from);
    }
    return out.sort((a, b) => a.localeCompare(b));
}

/** Build the node entities for a frame. */
function makeNodes(states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return NODES.map((id, index) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: `${id} (h=${H[id] ?? 0})`,
        value: index,
        state: states.get(id) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { name: id, heuristic: H[id] ?? 0 },
    }));
}

/**
 * Breadth-first escape: nearest state with a strictly smaller heuristic.
 *
 * @param start The plateau state to escape from.
 * @returns The first better state in breadth-first order, or null.
 */
function bfsEscape(start: string): string | null {
    const startH = H[start] ?? 0;
    const queue: string[] = [...neighbors(start)];
    const seen = new Set<string>([start, ...queue]);
    while (queue.length > 0) {
        const node = queue.shift() as string;
        if ((H[node] ?? 0) < startH) return node;
        for (const next of neighbors(node)) {
            if (!seen.has(next)) {
                seen.add(next);
                queue.push(next);
            }
        }
    }
    return null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: string } | null) ?? {};
    const start =
        typeof task.start === "string" && (NODES as readonly string[]).includes(task.start)
            ? task.start
            : "A";

    let step = 0;
    let moves = 0;
    let escapes = 0;
    let current = start;

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeNodes(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: { current, heuristic: H[current] ?? 0, moves, escapes, ...extra },
    });

    yield frame(0, `Start at ${current} with h=${H[current] ?? 0}; the goal is ${GOAL}.`);

    let guard = 0;
    while (current !== GOAL && guard < NODES.length) {
        guard += 1;
        yield frame(
            1,
            `At ${current} (h=${H[current] ?? 0}): not the goal, so look for a move.`,
            new Map([[current, "highlight"]]),
        );

        const improving = neighbors(current)
            .filter((next) => (H[next] ?? 0) < (H[current] ?? 0))
            .sort((a, b) => (H[a] ?? 0) - (H[b] ?? 0) || a.localeCompare(b));

        if (improving.length > 0) {
            const next = improving[0] as string;
            yield frame(
                2,
                `${next} improves h from ${H[current] ?? 0} to ${H[next] ?? 0}; move there.`,
                new Map([[next, "comparing"]]),
            );
            current = next;
            moves += 1;
            continue;
        }

        yield frame(
            3,
            `No neighbor of ${current} beats h=${H[current] ?? 0}; run a breadth-first escape.`,
            new Map([[current, "comparing"]]),
        );

        const found = bfsEscape(current);
        if (found === null) {
            yield frame(
                4,
                `The escape exhausted the reachable set without beating h=${H[current] ?? 0}; ${current} is a local minimum.`,
                new Map([[current, "error"]]),
                { stuck: true },
            );
            return;
        }

        escapes += 1;
        moves += 1;
        yield frame(
            4,
            `The escape found ${found} with h=${H[found] ?? 0} < ${H[current] ?? 0}; jump to the nearest better state.`,
            new Map([[found, "swapped"]]),
            { found },
        );
        current = found;
    }

    const doneStates = new Map<string, EntityState>([[current, "sorted"]]);
    yield frame(
        5,
        current === GOAL
            ? `Done: reached ${GOAL} in ${moves} move(s) with ${escapes} escape(s).`
            : `Done: stopped at ${current} after ${moves} move(s).`,
        doneStates,
        { reachedGoal: current === GOAL },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Climb whenever a neighbor looks better; when the hill flattens, walk outward until something better appears and jump there. The strict decrease keeps the walk from looping, while the breadth-first escape lets it cross plateaus that a plain hill climber would abandon.",
        invariants: [
            "The heuristic of the current state strictly decreases after every move.",
            "Every reported state is reachable from the start by the graph edges.",
            "The breadth-first escape explores states in nondecreasing distance from the plateau.",
        ],
        correctness:
            "Each iteration either moves to a strictly better neighbor or to the nearest strictly better state found by an exhaustive breadth-first search. Since the heuristic is bounded below and strictly decreases, the walk terminates. If it stops before the goal, no better state is reachable at all, so the stop is a genuine local minimum of the heuristic, not a bug. EHC is not complete: a local minimum need not be a goal.",
        complexityRationale:
            "A move scans the neighbors of one state, O(E) in total per level, and an escape does a full breadth-first search, O(V+E). At most V moves occur because the heuristic strictly decreases, giving O(V·(V+E)) worst-case time. The escape's queue and visited set hold O(V) entries.",
        uses: [
            "Fast heuristic search in automated planners",
            "Escaping plateaus in local search for combinatorial problems",
            "A building block for anytime and portfolio search",
        ],
        references: [
            "Hoffmann and Nebel, The FF Planning System, Journal of Artificial Intelligence Research, 2001",
            "Russell and Norvig, Artificial Intelligence: A Modern Approach, Chapter 4",
        ],
        workedExample:
            "On the demo graph, A has h=5 and the best neighbor B has h=3, so move to B. Every neighbor of B is equal or worse, so a breadth-first escape scans E (h=4), F (h=3), then D (h=2) and jumps to D. From D the goal G has h=0, so the walk finishes.",
    },
    id: "enforced-hill-climbing",
    name: "Enforced Hill Climbing",
    category: "searching",
    complexity: { time: "O(V·(V+E))", space: "O(V)" },
    defaultInput: { start: "A" },
    visualType: "graph",
    run,
    pseudocode: [
        "start at state s and read its heuristic h(s)",
        "while s is not a goal:",
        "  if some neighbor has h < h(s): s ← the improving neighbor with the smallest h",
        "  else: breadth-first search from s for any state with h < h(s)",
        "  s ← the state found, or stop and report a local minimum if none exists",
        "done: report the goal reached, or the local minimum",
    ],
};

export default module;
