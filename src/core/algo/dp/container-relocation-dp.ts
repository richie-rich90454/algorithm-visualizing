/**
 * container-relocation-dp.ts – Container Relocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bay holds stacks of containers and a crane must retrieve them in a given
 * order. Only the top container of a stack can move, so a wanted container
 * that is buried forces the crane to relocate the blockers above it. The
 * minimum number of relocations is a shortest-path DP over bay states, solved
 * with 0-1 BFS because a retrieval costs 0 and a relocation costs 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states · stacks · capacity)
 *   Space: O(states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The next wanted container is YELLOW (comparing).
 *   - The blocking container is BLUE (active).
 *   - Retrieved containers move to the right tray in GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Retrieving a wanted top container is always free and always optimal.
 *   - A state is the bay plus the index of the next target.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Default bay, bottom to top. */
const DEFAULT_STACKS = [[3, 1, 2], [4], [5]];
/** Default retrieval order. */
const DEFAULT_TARGETS = [1, 2, 3, 4, 5];
/** Maximum containers per stack. */
const CAPACITY = 4;

/** Immutable bay state during the search. */
interface BayState {
    stacks: number[][];
    next: number;
}

/**
 * Build the grid cells for one bay state.
 *
 * @param state Bay state.
 * @param targets Retrieval order.
 * @param states Optional visual overrides keyed by container id.
 * @returns One cell per visible container.
 */
function makeCells(
    state: BayState,
    targets: number[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    state.stacks.forEach((stack, col) => {
        stack.forEach((container, row) => {
            cells.push({
                id: `container-${container}`,
                type: "cell" as const,
                label: `C${container}`,
                value: container,
                state: states.get(`container-${container}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, container },
            });
        });
    });
    targets.slice(0, state.next).forEach((container, row) => {
        cells.push({
            id: `retrieved-${container}`,
            type: "cell" as const,
            label: `C${container}`,
            value: container,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col: state.stacks.length, container, retrieved: true },
        });
    });
    return cells;
}

/** Stable key for a bay state. */
function stateKey(state: BayState): string {
    return `${state.stacks.map((stack) => stack.join(",")).join("|")}#${state.next}`;
}

/** Deep copy of a bay. */
function copyStacks(stacks: number[][]): number[][] {
    return stacks.map((stack) => [...stack]);
}

/**
 * The Container Relocation generator.
 *
 * @param input `{ stacks, targets }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { stacks?: number[][]; targets?: number[] } | null) ?? {};
    const rawStacks = task.stacks ?? DEFAULT_STACKS;
    const targets = task.targets ?? DEFAULT_TARGETS;
    const start: BayState = {
        stacks: rawStacks.map((stack) => [...stack]),
        next: 0,
    };

    let step = 0;
    let frames = 0;
    const MAX_FRAMES = 300;

    const emit = function* (
        line: number,
        description: string,
        state: BayState,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
        force = false,
    ): Generator<VisualFrame, void, unknown> {
        if (!force && frames >= MAX_FRAMES) {
            return;
        }
        frames += 1;
        yield {
            stepNumber: step,
            entities: makeCells(state, targets, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
        step += 1;
    };

    yield* emit(
        0,
        `Bay with ${start.stacks.reduce((sum, s) => sum + s.length, 0)} containers and ${targets.length} targets.`,
        start,
        new Map(),
        {
            capacity: CAPACITY,
        },
    );
    yield* emit(
        1,
        "The start state has distance 0; every other state is unvisited.",
        start,
        new Map(),
        {
            distance: 0,
        },
    );

    const distance = new Map<string, number>();
    const settled = new Set<string>();
    distance.set(stateKey(start), 0);
    const queue: BayState[] = [start];

    let answer = -1;
    while (queue.length > 0) {
        const current = queue.shift();
        if (!current) {
            break;
        }
        const key = stateKey(current);
        const currentDistance = distance.get(key) ?? 0;
        yield* emit(2, `Pop the closest state (distance ${currentDistance}).`, current, new Map(), {
            distance: currentDistance,
        });

        if (settled.has(key)) {
            yield* emit(4, "This state was already settled; skip it.", current, new Map(), {
                distance: currentDistance,
            });
            continue;
        }
        yield* emit(4, "This state is not settled yet; expand it.", current, new Map(), {
            distance: currentDistance,
        });
        settled.add(key);

        if (current.next === targets.length) {
            answer = currentDistance;
            yield* emit(
                7,
                `Every target is retrieved: ${currentDistance} relocations.`,
                current,
                new Map(),
                {
                    distance: currentDistance,
                },
            );
            break;
        }

        const wanted = targets[current.next] ?? -1;
        const source = current.stacks.findIndex((stack) => stack.includes(wanted));
        yield* emit(
            6,
            `Next target is C${wanted}; it sits in stack ${source + 1}.`,
            current,
            new Map([[`container-${wanted}`, "comparing"]]),
            {
                target: wanted,
                stack: source,
            },
        );

        const stack = current.stacks[source] ?? [];
        if (stack[stack.length - 1] === wanted) {
            const nextStacks = copyStacks(current.stacks);
            nextStacks[source]?.pop();
            const nextState: BayState = { stacks: nextStacks, next: current.next + 1 };
            const nextKey = stateKey(nextState);
            yield* emit(
                3,
                `C${wanted} is on top: retrieve it at no cost.`,
                nextState,
                new Map([[`container-${wanted}`, "sorted"]]),
                {
                    cost: 0,
                },
            );
            if (!distance.has(nextKey) || currentDistance < (distance.get(nextKey) ?? Infinity)) {
                distance.set(nextKey, currentDistance);
                queue.unshift(nextState);
                yield* emit(
                    5,
                    `Relax the retrieved state to distance ${currentDistance}.`,
                    nextState,
                    new Map(),
                    {
                        distance: currentDistance,
                    },
                );
            }
            continue;
        }

        const blocker = stack[stack.length - 1] ?? -1;
        yield* emit(
            9,
            `C${wanted} is buried under C${blocker}.`,
            current,
            new Map([[`container-${blocker}`, "active"]]),
            {
                blocker,
                target: wanted,
            },
        );

        for (let destination = 0; destination < current.stacks.length; destination += 1) {
            if (destination === source) {
                continue;
            }
            const destinationStack = current.stacks[destination] ?? [];
            if (destinationStack.length >= CAPACITY) {
                continue;
            }
            const nextStacks = copyStacks(current.stacks);
            nextStacks[source]?.pop();
            nextStacks[destination]?.push(blocker);
            const nextState: BayState = { stacks: nextStacks, next: current.next };
            const nextKey = stateKey(nextState);
            const candidate = currentDistance + 1;
            yield* emit(
                8,
                `Try C${blocker} on stack ${destination + 1}.`,
                nextState,
                new Map([[`container-${blocker}`, "swapped"]]),
                {
                    destination,
                    cost: candidate,
                },
            );
            if (candidate < (distance.get(nextKey) ?? Infinity)) {
                distance.set(nextKey, candidate);
                queue.push(nextState);
                yield* emit(5, `Relax this state to distance ${candidate}.`, nextState, new Map(), {
                    distance: candidate,
                });
            }
        }
    }

    yield* emit(10, `Minimum relocations: ${answer}.`, start, new Map(), { answer }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Containers can only leave a stack from the top, so a wanted container that is buried must first be uncovered. Each uncovering move is a relocation, and the crane should choose destinations that keep future targets accessible. The bay configuration plus the next target fully describes the situation, so the best continuation depends only on that state.",
        invariants: [
            "The next target is the first container not yet in the retrieved tray.",
            "Relocating a blocker never changes the next target.",
            "The recorded distance is the smallest known relocation count for a state.",
            "Retrieving a target from the top always costs zero and never hurts.",
        ],
        correctness:
            "Every legal plan is a path in the state graph from the start to a state whose next index equals the number of targets, with retrieval edges of weight 0 and relocation edges of weight 1. 0-1 BFS settles states in nondecreasing distance, so when the goal is popped its distance is optimal. The tray is determined by the next index, which is why the state needs only the bay and that index.",
        complexityRationale:
            "With s stacks, capacity c, and n containers, a state is one arrangement of the containers plus a target index. Each settled state scans s destination stacks, and every edge is relaxed at most a constant number of times, so the time is O(states · s · c) and the distance table uses O(states) space.",
        uses: [
            "Container-terminal crane planning",
            "Warehouse reshuffling and block stacking",
            "Teaching shortest-path DP on an implicit state graph",
        ],
        references: [
            "Kim and Hong, A heuristic rule for relocating blocks, Computers & Operations Research, 2006",
            "Caserta, Schwarze, and Voß, Container rehandling in yard blocks, 2012",
            "Cormen et al., Introduction to Algorithms, Chapter 24 on shortest paths",
        ],
        workedExample:
            "The bay C2 over C1 over C3, plus C4 and C5 alone, wants 1, 2, 3, 4, 5. C1 is buried under C2, so one relocation of C2 exposes and retrieves C1; C2 then sits on top of another stack and is retrieved next. The optimum is one relocation, and the DP confirms no zero-relocation plan exists.",
    },
    id: "container-relocation-dp",
    name: "Container Relocation (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(states·stacks·capacity)", space: "O(states)" },
    defaultInput: { stacks: DEFAULT_STACKS, targets: DEFAULT_TARGETS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the bay, target order, and a distance table",
        "the start state has distance zero",
        "pop the state with the smallest distance",
        "if it is on top, retrieve it at no extra cost",
        "skip a state that was already settled",
        "relax a neighbor when the new distance is smaller",
        "find the next target in the bay",
        "if every target is retrieved, return its distance",
        "try moving it onto every other stack with room",
        "otherwise take the blocking container on top",
        "return the minimum relocations",
    ],
};

export default module;
