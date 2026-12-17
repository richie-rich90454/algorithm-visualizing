/**
 * cow-path-search.ts – Cow-Path Search (Doubling Strategy)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A searcher stands at position 0 on an infinite line and must find a target
 * whose position is unknown. Walking only in one direction is unboundedly bad
 * when the target lies behind, so the searcher alternates direction and doubles
 * the length of each leg: 1 right, 2 left, 4 right, 8 left, and so on. Whenever
 * a leg sweeps over the target it is found. The doubling schedule guarantees
 * that the total distance walked is at most nine times the target's distance,
 * independent of where the target sits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d) steps to reach a target at distance d
 *   Space: O(1) beyond the visited positions shown
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current searcher position is YELLOW (active).
 *   - Positions already swept are PINK (visited).
 *   - The target turns GREEN (sorted) once it is reached.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No ordering of the line is assumed; the target may be on either side.
 *   - The competitive ratio for this schedule is 9, the classic bound.
 *   - A larger first leg trades a worse constant for fewer direction changes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CowPathTask {
    target?: number;
    maxSteps?: number;
}

function makeCells(
    reach: number,
    position: number,
    visited: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let p = -reach; p <= reach; p += 1) {
        let state: EntityState = "idle";
        if (visited.has(p)) state = "visited";
        if (p === position) state = "active";
        state = states.get(p) ?? state;
        cells.push({
            id: `pos-${p}`,
            type: "cell" as const,
            label: String(p),
            value: p,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position: p },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CowPathTask | null) ?? {};
    const target =
        typeof task.target === "number" && Number.isFinite(task.target)
            ? Math.trunc(task.target)
            : 7;
    const maxSteps =
        typeof task.maxSteps === "number" ? Math.max(1, Math.trunc(task.maxSteps)) : 1_000_000;
    const reach = Math.min(48, Math.max(8, 2 * Math.abs(target) + 2));
    const visited = new Set<number>();
    let position = 0;
    let distance = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(reach, position, visited, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { target, position, distanceTraveled: distance, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit("Searcher starts at position 0; the target is hidden somewhere on the line.", 0);

    if (target === 0) {
        yield emit("The target is already at the starting position.", 3, new Map([[0, "sorted"]]), {
            found: true,
        });
        yield emit("Found the target with zero distance traveled.", 5, new Map([[0, "sorted"]]), {
            found: true,
        });
        return;
    }

    let direction = 1;
    let legLength = 1;
    let leg = 1;
    const maxLegs = 64;

    while (leg <= maxLegs) {
        const arrow = direction > 0 ? "right" : "left";
        yield emit(`Leg ${leg}: walk ${arrow} for ${legLength} units.`, 1, new Map(), {
            leg,
            legLength,
        });

        const from = position;
        const to = position + direction * legLength;
        const lo = Math.min(from, to);
        const hi = Math.max(from, to);
        const hit = target >= lo && target <= hi;
        const stop = hit ? target : to;
        const sweptLo = Math.min(from, stop);
        const sweptHi = Math.max(from, stop);
        for (let p = Math.max(sweptLo, -reach); p <= Math.min(sweptHi, reach); p += 1) {
            visited.add(p);
        }
        position = stop;
        distance += Math.abs(stop - from);

        yield emit(
            `Swept positions ${lo} through ${hi}; the target ${target} is ${hit ? "inside" : "outside"} this range.`,
            2,
            new Map(),
            { found: hit, leg },
        );

        if (hit) {
            yield emit(
                `At position ${target}: the target matches, so stop.`,
                3,
                new Map([[target, "sorted"]]),
                { found: true, leg },
            );
            const ratio = Math.abs(target) > 0 ? distance / Math.abs(target) : 0;
            yield emit(
                `Found at ${target}; traveled ${distance} units, ratio ${ratio.toFixed(2)} of the target distance (bound 9).`,
                5,
                new Map([[target, "sorted"]]),
                { found: true, leg, ratio },
            );
            return;
        }

        if (distance > maxSteps) {
            yield emit(
                "The step budget was exhausted before the target was reached.",
                5,
                new Map(),
                {
                    found: false,
                },
            );
            return;
        }

        direction = -direction;
        legLength *= 2;
        leg += 1;
        yield emit(
            `Leg finished: reverse direction and double the leg to ${legLength}.`,
            4,
            new Map(),
            { leg, legLength },
        );
    }

    yield emit("The search limit was reached without finding the target.", 5, new Map(), {
        found: false,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When you do not know which way a target lies, never commit to one direction for long. Walk a short leg, turn around, walk a leg twice as long, and keep doubling. Whichever side the target is on, one of the legs in that direction eventually sweeps past it, and the wasted travel stays proportional to the distance.",
        invariants: [
            "After each completed leg the searcher is at an endpoint of the swept interval and the next leg doubles.",
            "Every position within the swept interval has been visited.",
            "The total distance walked before finding a target at distance d is at most 9d.",
        ],
        correctness:
            "Suppose the target lies at distance d to the right. The legs to the right have lengths 1, 4, 16, and so on, so some right leg has length at least d. Before that leg the searcher is at most one shorter right leg's length to the left of 0, and the leg sweeps every position up to its endpoint, so it passes the target. The same argument holds on the left. The total travel is bounded by the sum of all legs up to twice the first leg longer than d, which is at most 9d.",
        complexityRationale:
            "The searcher reaches distance d after O(d) unit steps because leg lengths grow geometrically. The running total of visited positions is O(d), and the algorithm itself needs only the current position, direction, and leg length, so auxiliary space is constant apart from the emitted frames.",
        uses: [
            "Online search for an object on a line or in an unknown environment",
            "Doubling probes when searching an unbounded sorted stream or file",
            "Competitive analysis as a first example of an online algorithm",
        ],
        references: [
            "Baeza-Yates, Culberson, and Rawlins, Searching in the Plane, Information and Computation, 1993",
            "Kao, Reif, and Tate, Searching in an Unknown Environment: An Optimal Randomized Algorithm for the Cow-Path Problem, SODA 1993",
            "Borodin and El-Yaniv, Online Computation and Competitive Analysis, Cambridge University Press, 1998",
        ],
        workedExample:
            "Target at 7. The legs are 1 right (to 1), 2 left (to -1), 4 right (to 3), 8 left (to -5), and 16 right. The last leg passes 7 after 12 more steps, for 27 total travel; 27 is below the 9 × 7 = 63 bound.",
    },
    id: "cow-path-search",
    name: "Cow-Path Search (Doubling)",
    category: "searching",
    complexity: { time: "O(d)", space: "O(1)" },
    defaultInput: { target: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "place the searcher at position 0 with leg length d ← 1",
        "walk d units in the current direction, one position at a time",
        "at each position, compare it with the hidden target",
        "if it matches, stop and report the position",
        "otherwise reverse direction and double d",
        "done: total travel is at most 9 times the target distance",
    ],
};

export default module;
