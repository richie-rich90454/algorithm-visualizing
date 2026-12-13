/**
 * furthest-building.ts - Furthest Building You Can Reach
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Buildings stand in a row at given heights. Moving from one building to the
 * next costs the height difference in bricks when the next building is taller,
 * and costs nothing when it is shorter or equal. A fixed number of ladders can
 * cover one climb each, no matter how tall. The task is the largest index that
 * can be reached.
 *
 * The greedy idea is to spend bricks on every climb and keep the climbs in a
 * min-heap. Whenever the brick budget goes negative, the smallest climb seen so
 * far is refunded and paid for with a ladder instead. Using a ladder on the
 * smallest climb preserves the most bricks, and the exchange argument shows no
 * other choice reaches further.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one heap push per climb, at most n pops
 *   Space: O(n) for the heap of climbs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are the building heights.
 *   - The current gap's endpoints are YELLOW (comparing).
 *   - Buildings already crossed are GREEN (sorted).
 *   - A ladder conversion turns the gap endpoint PURPLE (pivot); a failed gap
 *     turns it RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Downhill and flat moves are free and never consume resources.
 *   - If every building is reachable, the answer is the last index.
 *   - The heap stores only climbs that bricks currently pay for.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    heights: [4, 2, 7, 6, 9, 14, 12],
    bricks: 5,
    ladders: 1,
};

function makeBars(heights: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return heights.map((value, index) => ({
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
    const task = (input as { heights?: number[]; bricks?: number; ladders?: number } | null) ?? {};
    const heights = Array.isArray(task.heights)
        ? task.heights
              .filter((value): value is number => typeof value === "number")
              .map((value) => Math.trunc(value))
        : DEFAULT_INPUT.heights;
    let bricks =
        typeof task.bricks === "number"
            ? Math.max(0, Math.trunc(task.bricks))
            : DEFAULT_INPUT.bricks;
    let ladders =
        typeof task.ladders === "number"
            ? Math.max(0, Math.trunc(task.ladders))
            : DEFAULT_INPUT.ladders;

    let step = 0;
    let reach = 0;

    // Min-heap of the climbs currently paid for with bricks.
    const heap: number[] = [];
    const swap = (a: number, b: number): void => {
        const tmp = heap[a] as number;
        heap[a] = heap[b] as number;
        heap[b] = tmp;
    };
    const push = (value: number): void => {
        heap.push(value);
        let i = heap.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if ((heap[parent] as number) <= (heap[i] as number)) break;
            swap(parent, i);
            i = parent;
        }
    };
    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop();
        if (heap.length > 0 && last !== undefined) {
            heap[0] = last;
            let i = 0;
            for (;;) {
                const left = 2 * i + 1;
                const right = left + 1;
                let smallest = i;
                if (left < heap.length && (heap[left] as number) < (heap[smallest] as number))
                    smallest = left;
                if (right < heap.length && (heap[right] as number) < (heap[smallest] as number))
                    smallest = right;
                if (smallest === i) break;
                swap(smallest, i);
                i = smallest;
            }
        }
        return top;
    };

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(heights, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { bricks, ladders, reach, heap: [...heap], ...extra },
    });

    yield frame("Initial buildings - start at index 0 with the full budget.", 0);
    step += 1;

    if (heights.length <= 1) {
        yield frame("Only one building, so the start is already the furthest point.", 7);
        return;
    }

    for (let i = 0; i + 1 < heights.length; i += 1) {
        const climb = (heights[i + 1] as number) - (heights[i] as number);
        const gapStates = new Map<number, EntityState>([
            [i, "comparing"],
            [i + 1, "comparing"],
        ]);
        yield frame(`Gap ${i} to ${i + 1} changes height by ${climb}.`, 1, gapStates, { climb });
        step += 1;

        if (climb <= 0) {
            reach = i + 1;
            yield frame(`Downhill or flat move - no bricks needed; reach ${reach}.`, 2);
            step += 1;
            continue;
        }

        push(climb);
        bricks -= climb;
        yield frame(`Pay ${climb} bricks for this climb; bricks left ${bricks}.`, 3, gapStates, {
            climb,
        });
        step += 1;

        while (bricks < 0 && ladders > 0) {
            const smallest = pop();
            bricks += smallest;
            ladders -= 1;
            yield frame(
                `Bricks exhausted - refund the smallest climb ${smallest} and use a ladder; bricks ${bricks}, ladders ${ladders}.`,
                5,
                new Map<number, EntityState>([[i + 1, "pivot"]]),
                { converted: smallest },
            );
            step += 1;
        }

        if (bricks < 0) {
            yield frame(
                `Still short of bricks at gap ${i} - cannot pass; furthest is ${reach}.`,
                6,
                new Map<number, EntityState>([[i + 1, "error"]]),
            );
            step += 1;
            yield frame(`Done: the furthest reachable building index is ${reach}.`, 7);
            return;
        }

        reach = i + 1;
        yield frame(
            `Reached building ${reach} with ${bricks} bricks and ${ladders} ladders left.`,
            4,
            new Map<number, EntityState>([[reach, "sorted"]]),
        );
        step += 1;
    }

    yield frame(`Done: all buildings are reachable; the furthest index is ${reach}.`, 7);
}

/** The Furthest Building module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat every climb as if bricks pay for it. When the brick budget runs out, the cheapest climb seen so far is the best one to move to a ladder: it frees the most bricks, and a ladder is equally powerful on any climb. Repeat until the budget is nonnegative or no ladder is left.",
        invariants: [
            "The heap holds exactly the climbs currently paid for by bricks.",
            "bricks equals the original budget minus the sum of those climbs.",
            "reach is the last building index successfully crossed.",
        ],
        correctness:
            "Suppose a feasible strategy crosses a prefix using at most the given ladders. Exchange argument: if it uses a ladder on climb x while a smaller climb y is paid by bricks, swapping the two (bricks for x, ladder for y) uses no more bricks. The greedy keeps the smallest climbs in the brick heap, so whenever it converts the minimum it matches the best possible exchange. Hence it crosses at least as far as any strategy, and it stops only when the next gap cannot be paid by bricks or ladders.",
        complexityRationale:
            "Each gap does one heap push, O(log n), and each ladder conversion does one heap pop, also O(log n). There are n - 1 gaps and at most n - 1 pops, so O(n log n) time. The heap holds at most n - 1 climbs, so O(n) space.",
        uses: [
            "Resource allocation along a route",
            "Budgeted path planning with a few powerful shortcuts",
            "Teaching exchange arguments for greedy heaps",
        ],
        references: [
            "LeetCode 1642, Furthest Building You Can Reach",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th ed., Chapter 16",
        ],
        workedExample:
            "Heights [4, 2, 7, 6, 9, 14, 12], 5 bricks, 1 ladder: the climb 1 to 2 costs 5 and uses all bricks. The climb 3 to 4 costs 3, so the 3-climb is refunded and covered by the ladder. The climb 4 to 5 costs 5 with no ladder left, so the furthest index is 4.",
    },
    id: "furthest-building",
    name: "Furthest Building You Can Reach",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: read heights, bricks, ladders; reach ← 0",
        "for i ← 0 to n-2: climb ← heights[i+1] - heights[i]",
        "if climb ≤ 0: continue to the next building",
        "push climb into the min-heap; bricks ← bricks - climb",
        "if bricks ≥ 0: reach ← i + 1 and continue",
        "while bricks < 0 and ladders > 0: smallest ← pop min; bricks ← bricks + smallest; ladders ← ladders - 1",
        "if bricks < 0: stop and report reach",
        "done: report the furthest building index reach",
    ],
};

export default module;
