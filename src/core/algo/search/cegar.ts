/**
 * cegar.ts – Counterexample-Guided Abstraction Refinement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Checks a finite transition system against a bad-state property using a
 * coarser abstraction than the concrete states. Abstract states are the truth
 * patterns of a growing set of predicates. A reachability search either proves
 * there is no abstract path to a bad state (which soundly proves safety) or
 * produces one. That path is replayed on concrete states; if the replay really
 * ends in a bad state the system is unsafe, and otherwise the path was spurious
 * and a predicate separating it from the bad state is added. Each iteration
 * keeps or removes a whole family of spurious paths.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(refinements × (states + transitions) × predicates)
 *   Space: O(states × predicates) for the masks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The initial state is PURPLE (pivot).
 *   - Bad states are RED (error).
 *   - States on the abstract path are PINK (highlight).
 *   - The replayed concrete states are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A SAFE verdict is sound: the abstraction over-approximates.
 *   - An UNSAFE verdict always comes with a concrete witness.
 *   - Predicates only grow, so the loop terminates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Predicate {
    text: string;
    test: (x: number, y: number) => boolean;
}

interface Point {
    x: number;
    y: number;
}

/**
 * The CEGAR generator.
 *
 * @param input `{ size, badX, badY }` – grid bound and the bad state.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number; badX?: number; badY?: number } | null) ?? {};
    const size =
        typeof task.size === "number" && task.size >= 2 && task.size <= 6
            ? Math.floor(task.size)
            : 4;
    const badX =
        typeof task.badX === "number" ? Math.min(Math.max(Math.floor(task.badX), 0), size) : 2;
    const badY =
        typeof task.badY === "number" ? Math.min(Math.max(Math.floor(task.badY), 0), size) : 0;

    const states: Point[] = [];
    for (let x = 0; x <= size; x += 1) {
        for (let y = 0; y <= size; y += 1) {
            states.push({ x, y });
        }
    }
    const stateIndex = (x: number, y: number): number => x * (size + 1) + y;
    const isBad = (point: Point): boolean => point.x === badX && point.y === badY;
    const initial: Point = { x: 0, y: 0 };

    const successors = (point: Point): Point[] => {
        const result: Point[] = [];
        if (point.x + 1 <= size && point.y + 1 <= size)
            result.push({ x: point.x + 1, y: point.y + 1 });
        return result;
    };

    const predicates: Predicate[] = [];
    const pool: Predicate[] = [];
    for (let value = 0; value <= size; value += 1) {
        pool.push({ text: `x == ${value}`, test: (x) => x === value });
        pool.push({ text: `y == ${value}`, test: (_x, y) => y === value });
    }

    let step = 0;
    let refinements = 0;
    let verdict = "UNKNOWN";
    let lastReplay: Point[] = [];

    const maskOf = (point: Point): number => {
        let mask = 0;
        predicates.forEach((predicate, index) => {
            if (predicate.test(point.x, point.y)) {
                mask |= 1 << index;
            }
        });
        return mask;
    };

    const classes = (): Map<number, Point[]> => {
        const map = new Map<number, Point[]>();
        for (const state of states) {
            const mask = maskOf(state);
            const list = map.get(mask) ?? [];
            list.push(state);
            map.set(mask, list);
        }
        return map;
    };

    const frame = (
        pathMasks: number[],
        replay: Point[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const pathSet = new Set(pathMasks);
        const replaySet = new Set(replay.map((point) => stateIndex(point.x, point.y)));
        const entities: VisualEntity[] = states.map((state) => {
            const index = stateIndex(state.x, state.y);
            const bad = isBad(state);
            const stateName: EntityState =
                state.x === initial.x && state.y === initial.y
                    ? "pivot"
                    : bad
                      ? "error"
                      : replaySet.has(index)
                        ? "comparing"
                        : pathSet.has(maskOf(state))
                          ? "highlight"
                          : "idle";
            return {
                id: `state-${state.x}-${state.y}`,
                type: "cell" as const,
                label: `(${state.x},${state.y})`,
                value: index,
                state: stateName,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { x: state.x, y: state.y, bad, mask: maskOf(state) },
            };
        });

        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                size,
                predicates: predicates.map((predicate) => predicate.text),
                classes: classes().size,
                refinements,
                verdict,
                bad: `${badX},${badY}`,
                path: pathMasks.join(">"),
                replay: replay.map((point) => `${point.x},${point.y}`).join(">"),
                ...extra,
            },
        };
    };

    yield frame([], [], `Start: search for (${badX},${badY}) with no predicates yet.`, 0);

    while (true) {
        const classMap = classes();
        yield frame(
            [],
            [],
            `The ${predicates.length} predicate(s) merge the ${states.length} concrete states into ${classMap.size} abstract class(es).`,
            1,
        );

        const adjacency = new Map<number, Set<number>>();
        for (const state of states) {
            const from = maskOf(state);
            for (const next of successors(state)) {
                const to = maskOf(next);
                const set = adjacency.get(from) ?? new Set<number>();
                set.add(to);
                adjacency.set(from, set);
            }
        }

        const startMask = maskOf(initial);
        const parent = new Map<number, number | null>([[startMask, null]]);
        const queue: number[] = [startMask];
        let target: number | null = null;

        while (queue.length > 0 && target === null) {
            const mask = queue.shift() as number;
            if (classMap.get(mask)?.some((point) => isBad(point))) {
                target = mask;
                break;
            }
            for (const next of adjacency.get(mask) ?? []) {
                if (!parent.has(next)) {
                    parent.set(next, mask);
                    queue.push(next);
                }
            }
        }

        const pathMasks: number[] = [];
        if (target !== null) {
            let cursor: number | null = target;
            while (cursor !== null) {
                pathMasks.unshift(cursor);
                cursor = parent.get(cursor) ?? null;
            }
        }

        yield frame(
            pathMasks,
            [],
            pathMasks.length > 0
                ? `Abstract search reaches a bad class along a path of ${pathMasks.length} class(es).`
                : "Abstract search finds no path to a bad class.",
            2,
            { pathFound: pathMasks.length > 0 },
        );

        const replay: Point[] = [];
        let current = initial;
        replay.push(current);
        let stuck = false;
        for (let index = 1; index < pathMasks.length; index += 1) {
            const nextMask = pathMasks[index] as number;
            const options = successors(current).filter((point) => maskOf(point) === nextMask);
            if (options.length === 0) {
                stuck = true;
                break;
            }
            current = options[0] as Point;
            replay.push(current);
        }

        yield frame(
            pathMasks,
            replay,
            pathMasks.length === 0
                ? "There is no abstract path, so there is nothing to replay."
                : stuck
                  ? `Replay gets stuck at (${current.x},${current.y}): no concrete transition enters the next class.`
                  : `Replay follows ${replay.length - 1} concrete transition(s) to (${current.x},${current.y}).`,
            3,
            { stuck },
        );

        const real = pathMasks.length > 0 && !stuck && isBad(current);
        lastReplay = replay;
        yield frame(
            pathMasks,
            replay,
            real
                ? `Check: (${current.x},${current.y}) is bad, so the counterexample is real.`
                : `Check: the replay does not end in a bad state, so the path is spurious.`,
            4,
            { real },
        );

        if (real) {
            verdict = "UNSAFE";
            break;
        }

        if (pathMasks.length === 0) {
            verdict = "SAFE";
            yield frame(
                [],
                [],
                "No abstract path remains; the abstraction proves the system safe.",
                6,
            );
            break;
        }

        const finalMask = pathMasks[pathMasks.length - 1] as number;
        const badState = (classMap.get(finalMask) ?? []).find((point) => isBad(point)) ?? {
            x: badX,
            y: badY,
        };
        let chosen: Predicate | null = null;
        for (const predicate of pool) {
            const exists = predicates.some((existing) => existing.text === predicate.text);
            if (
                !exists &&
                predicate.test(current.x, current.y) !== predicate.test(badState.x, badState.y)
            ) {
                chosen = predicate;
                break;
            }
        }
        if (!chosen) {
            chosen =
                pool.find(
                    (predicate) => !predicates.some((existing) => existing.text === predicate.text),
                ) ?? null;
        }
        if (!chosen) {
            verdict = "SAFE";
            break;
        }
        predicates.push(chosen);
        refinements += 1;
        yield frame(
            pathMasks,
            replay,
            `Refine with "${chosen.text}", which separates (${current.x},${current.y}) from (${badState.x},${badState.y}).`,
            5,
            { added: chosen.text },
        );
    }

    yield frame([], [], `Done: the verdict is ${verdict}.`, 7, {
        verdict,
        replay: lastReplay.map((point) => `${point.x},${point.y}`).join(">"),
    });
}

/** The CEGAR module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Start with a cheap, coarse view of the system. If it says the bad state is impossible, the real system is safe too. If it offers a path, check that path against the real states: a real path is a bug, and a fake one tells you exactly which distinction the coarse view was missing. Add that distinction and try again.",
        invariants: [
            "Every concrete state belongs to exactly one abstract class.",
            "Abstract transitions include every concrete transition.",
            "The predicate set only grows, so the abstraction only gets finer.",
        ],
        correctness:
            "Because the abstraction over-approximates transitions, the absence of an abstract path implies the absence of a concrete one, which makes SAFE sound. An UNSAFE verdict is only reported after a concrete replay ends in a bad state, so it has a witness. A spurious path is refined with a predicate that the reached state and a bad state disagree on, eliminating that family of paths; finitely many predicates therefore force termination.",
        complexityRationale:
            "Each iteration builds masks for all states (states × predicates), searches the abstract graph (states + transitions), and replays one path (path length). With at most one new predicate per iteration and a finite pool, there are at most |pool| iterations, giving the stated bound. Masks take one bit per predicate per state.",
        uses: [
            "Software model checking of safety properties",
            "Hardware verification with predicate abstraction",
            "Finding why a coarse analysis produces a false alarm",
        ],
        references: [
            "Clarke, Grumberg, Jha, Lu, and Veith, Counterexample-guided abstraction refinement, CAV, 2000",
            "Ball and Rajamani, The SLAM project: debugging system software, POPL, 2002",
            "Henzinger, Jhala, Majumdar, and Sutre, Lazy abstraction, POPL, 2002",
        ],
        workedExample:
            "On the default 5×5 grid the bad state (2,0) is unreachable because moves are diagonal. With no predicates every state is one class, so the abstract path is trivially bad; replay stays at (0,0) and the predicate x == 0 is added. Further refinements separate the diagonal states from (2,0) until no abstract path remains.",
    },
    id: "cegar",
    name: "Counterexample-Guided Abstraction Refinement",
    category: "searching",
    complexity: { time: "O(refinements × states × predicates)", space: "O(states × predicates)" },
    defaultInput: { size: 4, badX: 2, badY: 0 },
    visualType: "grid",
    run,
    pseudocode: [
        "start: fix the concrete system; predicates ← initial set",
        "build abstract states by evaluating the predicates on every concrete state",
        "search the abstract graph from the initial state for a bad state",
        "replay the abstract path (empty if none) on concrete states",
        "check whether the replay ends in a bad state",
        "if the abstraction has no bad path: the system is safe",
        "if the path is spurious: add a separating predicate and repeat",
        "done: report UNSAFE for a real witness, otherwise SAFE",
    ],
};

export default module;
