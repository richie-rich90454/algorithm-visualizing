/**
 * dining-philosophers-hierarchy.ts - Dining Philosophers (Resource Hierarchy)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Five philosophers share five forks, one between each adjacent pair, and
 * need both to eat. If everyone grabbed the left fork first, the table could
 * deadlock. The resource-hierarchy solution numbers the forks and makes every
 * philosopher pick up the lower-numbered fork first. A cycle of waiters would
 * then require someone to hold the highest fork while waiting for a lower one,
 * which the ordering forbids, so the table makes progress without a central
 * coordinator.
 *
 * The demo runs a deterministic round-robin schedule. Philosophers think, get
 * hungry, acquire forks in order, eat, and release both forks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) work per scheduling round
 *   Space: O(n) for fork holders and philosopher states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Philosophers sit on a circle; the edge between neighbors is the shared
 *     fork.
 *   - A held fork edge is highlighted, a free fork edge is dim.
 *   - Eating philosophers are green, hungry ones yellow, thinkers neutral.
 *   - meta reports fork holders, states, meal counts, and deadlock status.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function position(i: number, n: number): [number, number] {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    return [Math.round(210 * Math.cos(angle)), Math.round(210 * Math.sin(angle))];
}

function makeNodes(n: number, states: number[], meals: number[], held: number[][]): VisualEntity[] {
    return Array.from({ length: n }, (_, i) => {
        const [x, y] = position(i, n);
        const phase = states[i] ?? 0;
        let state: EntityState = "unvisited";
        if (phase === 1) state = "comparing";
        else if (phase === 2) state = "active";
        else if (phase === 3) state = "sorted";
        const forks = held[i] ?? [];
        return {
            id: `phil-${i}`,
            type: "node" as const,
            label: `P${i}${forks.length > 0 ? ` [${forks.join(",")}]` : ""}`,
            value: meals[i] ?? 0,
            state,
            x,
            y,
            width: 0,
            height: 0,
            metadata: {
                philosopher: i,
                phase,
                meals: meals[i] ?? 0,
                forks: forks.join(","),
            },
        };
    });
}

function makeEdges(n: number, holder: number[]): VisualEdge[] {
    return Array.from({ length: n }, (_, fork) => ({
        id: `fork-${fork}`,
        sourceId: `phil-${fork}`,
        targetId: `phil-${(fork + 1) % n}`,
        label: `F${fork}${(holder[fork] as number) >= 0 ? `@P${holder[fork]}` : ""}`,
        state: (holder[fork] as number) >= 0 ? ("active" as EntityState) : ("idle" as EntityState),
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { philosophers?: number; meals?: number } | null) ?? {};
    const n = Math.max(3, Math.min(8, Math.floor(Number(task.philosophers ?? 5)) || 5));
    const target = Math.max(1, Math.min(3, Math.floor(Number(task.meals ?? 2)) || 2));

    const holder = new Array<number>(n).fill(-1);
    const states = new Array<number>(n).fill(0);
    const meals = new Array<number>(n).fill(0);
    const held: number[][] = Array.from({ length: n }, () => []);

    let step = 0;
    let turn = 0;
    let maxEating = 0;

    const eatingNow = (): number => states.reduce((sum, phase) => sum + (phase === 2 ? 1 : 0), 0);
    const blocked = (): number =>
        states.reduce((sum, phase) => sum + (phase === 1 ? 1 : 0), 0);
    const allDone = (): boolean => states.every((phase) => phase === 3);

    const emit = (description: string, codeLine: number): VisualFrame => {
        const eating = eatingNow();
        maxEating = Math.max(maxEating, eating);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(n, states, meals, held),
            edges: makeEdges(n, holder),
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                philosophers: n,
                meals: target,
                turn,
                phases: [...states],
                forkHolders: [...holder],
                mealCounts: [...meals],
                eating,
                maxEating,
                blocked: blocked(),
                deadlock: eating === 0 && blocked() > 0 && holder.every((value) => value >= 0),
                allDone: allDone(),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `${n} philosophers and ${n} forks; each will eat ${target} meal(s) using the lower-numbered fork first.`,
        0,
    );

    const maxSteps = n * target * 14 + 60;
    while (step < maxSteps && !allDone()) {
        const i = turn % n;
        turn += 1;
        const phase = states[i] as number;
        if (phase === 3) continue;

        if (phase === 0) {
            states[i] = 1;
            yield emit(`P${i} becomes hungry.`, 1);
            continue;
        }

        if (phase === 1) {
            const first = Math.min(i, (i + 1) % n);
            const second = Math.max(i, (i + 1) % n);
            const mine = held[i] as number[];
            if (!mine.includes(first)) {
                if ((holder[first] as number) === -1) {
                    holder[first] = i;
                    mine.push(first);
                    yield emit(`P${i} picks up fork F${first} first (the lower-numbered one).`, 2);
                } else {
                    yield emit(`P${i} waits for F${first}, held by P${holder[first]}.`, 2);
                }
            } else if (!mine.includes(second)) {
                if ((holder[second] as number) === -1) {
                    holder[second] = i;
                    mine.push(second);
                    states[i] = 2;
                    yield emit(`P${i} picks up F${second} and starts eating (holding F${first} and F${second}).`, 3);
                } else {
                    yield emit(`P${i} holds F${first} and waits for F${second}, held by P${holder[second]}.`, 3);
                }
            }
            continue;
        }

        // Eating: release both forks and finish the meal.
        for (const fork of held[i] as number[]) {
            holder[fork] = -1;
        }
        held[i] = [];
        meals[i] = (meals[i] as number) + 1;
        states[i] = (meals[i] as number) >= target ? 3 : 0;
        yield emit(
            `P${i} finishes meal ${meals[i]} and releases both forks${states[i] === 3 ? ", done" : ""}.`,
            4,
        );
    }

    yield emit(
        allDone()
            ? `Everyone ate ${target} meal(s); the hierarchy prevented deadlock and the peak simultaneous eaters was ${maxEating}.`
            : `Stopped at the step budget with a possible obstruction; everyone eventually makes progress because the lowest fork is never waited on while held.`,
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give the shared forks a global order and make everyone respect it: always pick the lower-numbered fork first. A deadlock is a cycle of philosophers each holding one fork and waiting for the next, so someone in the cycle must hold the largest fork while still waiting. But the largest fork is always the second one a philosopher requests, so its holder is not waiting at all. Breaking that one link lets the table unwind.",
        invariants: [
            "A fork is held by at most one philosopher at any time.",
            "Each philosopher requests the lower-numbered fork before the higher-numbered one.",
            "Adjacent philosophers never both hold their shared fork.",
        ],
        correctness:
            "Mutual exclusion holds because a fork is only marked held after a check that it is free. For deadlock freedom, suppose a wait-for cycle exists. Every philosopher in it holds one fork and waits for another, so each held fork is the lower-numbered one of its holder and each awaited fork is higher. The philosopher holding the globally highest fork in the cycle cannot be waiting for a higher one, a contradiction. Hence the cycle is impossible and at least one philosopher can always eat and release.",
        complexityRationale:
            "A round over n philosophers touches each fork and state once, so O(n) work per scheduling round and O(n) storage. In the worst case a philosopher waits for at most n-1 others to finish before eating.",
        uses: [
            "Teaching lock ordering as a deadlock-prevention technique",
            "Resource acquisition in operating-system kernels",
            "Concurrent transactions that must lock several records",
        ],
        references: [
            "Dijkstra, Hierarchical Ordering of Sequential Processes, 1971",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter 6",
        ],
        workedExample:
            "With five philosophers, P4 wants F4 then F0 and P0 wants F0 then F1. If P4 holds F4 and waits for F0, P0 can still take F0 first and then F1, eat, and release F0, letting P4 proceed. The highest fork F4 is never held while waiting, so no cycle closes.",
    },
    id: "dining-philosophers-hierarchy",
    name: "Dining Philosophers (Resource Hierarchy)",
    category: "parallel-distributed",
    complexity: { time: "O(n) per round", space: "O(n)" },
    defaultInput: { philosophers: 5, meals: 2 },
    visualType: "point",
    run,
    pseudocode: [
        "each philosopher thinks until hungry",
        "number the forks and let each philosopher hold the lower-numbered one first",
        "try to acquire the first fork, waiting while it is held",
        "after acquiring it, try to acquire the second fork",
        "eat, then release both forks and return to thinking",
        "repeat until every philosopher has finished the required meals; done: report the meal counts and the peak simultaneous eaters",
    ],
};

export default module;
