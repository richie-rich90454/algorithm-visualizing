/**
 * kinetic-sort.ts - Kinetic Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Kinetic sorting treats the values as points gliding along a line, each with
 * a constant speed equal to its value. Whenever two neighbors meet, their
 * trajectories cross and their order swaps. Processing the crossings in
 * chronological order is exactly sorting by inversion count: every inverted
 * pair crosses once, and no pair ever crosses twice.
 *
 * This is the event-driven idea behind kinetic data structures: instead of
 * comparing values, the algorithm certifies that the current order is valid
 * until the next event, then repairs it locally.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) - O(n^2) crossing events, each scheduled once
 *   Space: O(n^2) for the event list, O(n) for the permutation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two values that meet are YELLOW (comparing).
 *   - After the swap they flash RED (swapped).
 *   - The finished order is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MovingItem {
    value: number;
    start: number;
    velocity: number;
}

interface Crossing {
    time: number;
    left: number;
    right: number;
}

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 1, 4, 2, 6, 3];
    const n = arr.length;
    let step = 0;
    let swaps = 0;
    let clock = 0;

    const items: MovingItem[] = arr.map((value, index) => ({
        value,
        start: index,
        velocity: value,
    }));
    const order = items.map((_, index) => index);
    const position = new Array<number>(n);
    for (let p = 0; p < n; p += 1) {
        position[order[p] as number] = p;
    }

    const values = (): number[] => order.map((item) => (items[item] as MovingItem).value);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values(), states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { clock: Math.round(clock * 1000) / 1000, swaps, ...extra },
    });

    yield frame(new Map(), "Kinetic sort: each value glides at a speed equal to its size.", 0);
    step += 1;

    const crossings: Crossing[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const gap = (items[i] as MovingItem).velocity - (items[j] as MovingItem).velocity;
            if (gap > 0) {
                crossings.push({ time: (j - i) / gap, left: i, right: j });
            }
        }
    }
    crossings.sort((a, b) => a.time - b.time || a.left - b.left || a.right - b.right);

    yield frame(new Map(), `Scheduled ${crossings.length} crossings among ${n} moving values.`, 1);
    step += 1;

    let explainedNeighbors = false;
    for (const crossing of crossings) {
        clock = crossing.time;
        const leftPos = position[crossing.left] as number;
        const rightPos = position[crossing.right] as number;
        yield frame(
            new Map<number, EntityState>([
                [leftPos, "comparing"],
                [rightPos, "comparing"],
            ]),
            `At t=${clock.toFixed(3)} values ${(items[crossing.left] as MovingItem).value} and ${(items[crossing.right] as MovingItem).value} meet.`,
            2,
            { event: swaps + 1 },
        );
        step += 1;

        order[leftPos] = crossing.right;
        order[rightPos] = crossing.left;
        position[crossing.left] = rightPos;
        position[crossing.right] = leftPos;
        swaps += 1;

        yield frame(
            new Map<number, EntityState>([
                [leftPos, "swapped"],
                [rightPos, "swapped"],
            ]),
            "Crossed: the faster value is now to the right of the slower one.",
            3,
            { event: swaps },
        );
        step += 1;

        if (!explainedNeighbors) {
            explainedNeighbors = true;
            yield frame(
                new Map<number, EntityState>([
                    [leftPos, "highlight"],
                    [rightPos, "highlight"],
                ]),
                "Every pair crosses at most once, so no neighbor event has to be recreated.",
                4,
            );
            step += 1;
        }
    }

    const done = new Map<number, EntityState>(
        order.map((_, index) => [index, "sorted"] as [number, EntityState]),
    );
    yield frame(done, `Done: ${swaps} crossings resolved and the order is sorted.`, 5);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every value a constant speed equal to its size and let it slide along a line. A large value to the left of a small one will catch up and pass it, so the moment of passing is exactly the moment those two need to swap. Sorting becomes scheduling those meetings in time order instead of comparing values.",
        invariants: [
            "Between events the elements are ordered by their positions on the line.",
            "Each inverted pair crosses exactly once because velocities never change.",
            "After an event is processed, its pair is no longer inverted.",
            "The number of processed events equals the number of inversions resolved.",
        ],
        correctness:
            "For two elements i < j with v_i > v_j, their positions i + v_i t and j + v_j t are equal at t = (j - i)/(v_i - v_j), which is positive and unique. Processing crossings by increasing time means a pair is adjacent when it is processed, so exchanging them restores position order. Pairs with v_i <= v_j never cross and never need to. When the event list is exhausted every pair is in non-decreasing velocity order, which is the sorted order.",
        complexityRationale:
            "There are at most n(n-1)/2 crossing events, one per inverted pair. Building them costs O(n^2) and sorting them costs O(n^2 log n); replaying them costs O(n^2) swaps in the worst case. The event list needs O(n^2) space, while the permutation and position arrays need O(n).",
        uses: [
            "Kinetic data structures and event-driven geometry",
            "Collision scheduling in particle and physics simulations",
            "Teaching how inversions relate to adjacent exchanges",
        ],
        references: [
            "Basch, Guibas, and Hershberger, Data Structures for Mobile Data, Journal of Algorithms, 1997",
            "Guibas, Kinetic Data Structures, in Handbook of Data Structures and Applications, 2004",
        ],
        workedExample:
            "For [3, 1, 2] the velocities are 3, 1, 2. The pair (3, 1) meets at t = 0.5 and swaps, giving [1, 3, 2]. The pair (3, 2) meets at t = 2 and swaps, giving [1, 2, 3]. The pair (1, 2) never crosses because 1 is slower and already on the left.",
    },
    id: "kinetic-sort",
    name: "Kinetic Sort",
    category: "sorting",
    complexity: { time: "O(n² log n)", space: "O(n²)" },
    defaultInput: [5, 1, 4, 2, 6, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start each element at its index with velocity equal to its value",
        "schedule the crossing time of every pair that moves toward each other",
        "pick the adjacent pair that crosses soonest",
        "advance the clock and swap the pair",
        "continue with the next event; every pair crosses at most once",
        "done: no pair crosses again, so the order is sorted",
    ],
};

export default module;
