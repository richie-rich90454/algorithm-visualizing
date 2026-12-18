/**
 * maximum-performance-of-a-team.ts - Maximum Performance of a Team
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pick at most k engineers. A team's performance is (sum of speeds) times
 * (minimum efficiency in the team). Maximize it.
 *
 * The trick is to fix the weakest link. Sort engineers by efficiency
 * descending and walk the list: every engineer seen so far has efficiency at
 * least the current one, so the current engineer can serve as the minimum.
 * A min-heap of speeds keeps the k fastest of that prefix, and the candidate
 * is (sum of kept speeds) × (current efficiency).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + n log k) - one sort plus heap operations
 *   Space: O(n) for the sorted list and O(k) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Engineers are bars labeled speed@efficiency, ordered by efficiency.
 *   - The engineer under consideration is YELLOW (comparing).
 *   - The k fastest kept so far are PINK (highlight).
 *   - An evicted engineer flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The heap never holds more than k engineers after each step.
 *   - The running sum is the sum of the speeds in the heap.
 *   - k = 0 or no engineers gives a performance of 0.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { k: 2, speed: [2, 10, 3, 1, 5, 8], efficiency: [5, 4, 3, 9, 7, 2] };

interface TeamInput {
    k: number;
    speed: number[];
    efficiency: number[];
}

function normalize(input: unknown): TeamInput {
    if (input && typeof input === "object" && !Array.isArray(input)) {
        const raw = input as Partial<TeamInput>;
        if (Array.isArray(raw.speed) && Array.isArray(raw.efficiency)) {
            const count = Math.min(raw.speed.length, raw.efficiency.length);
            const speed: number[] = [];
            const efficiency: number[] = [];
            for (let i = 0; i < count; i += 1) {
                const s = Number(raw.speed[i]);
                const e = Number(raw.efficiency[i]);
                if (Number.isFinite(s) && Number.isFinite(e)) {
                    speed.push(Math.trunc(s));
                    efficiency.push(Math.trunc(e));
                }
            }
            return { k: Math.max(0, Math.trunc(Number(raw.k ?? 0))), speed, efficiency };
        }
    }
    return {
        k: DEFAULT_INPUT.k,
        speed: [...DEFAULT_INPUT.speed],
        efficiency: [...DEFAULT_INPUT.efficiency],
    };
}

function makeBars(
    engineers: Array<{ speed: number; efficiency: number }>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return engineers.map((engineer, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${engineer.speed}@${engineer.efficiency}`,
        value: engineer.speed,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, speed: engineer.speed, efficiency: engineer.efficiency },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const data = normalize(input);
    const engineers = data.speed
        .map((speed, index) => ({
            speed,
            efficiency: data.efficiency[index] ?? 0,
            original: index,
        }))
        .sort(
            (a, b) => b.efficiency - a.efficiency || b.speed - a.speed || a.original - b.original,
        );

    let step = 0;
    let sum = 0;
    let best = 0;
    const heap: number[] = [];

    const speedOf = (index: number): number => engineers[index]?.speed ?? 0;

    const push = (index: number): void => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (speedOf(heap[parent] as number) <= speedOf(heap[child] as number)) break;
            const swap = heap[parent] as number;
            heap[parent] = heap[child] as number;
            heap[child] = swap;
            child = parent;
        }
    };

    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop() as number;
        if (heap.length > 0) {
            heap[0] = last;
            let parent = 0;
            for (;;) {
                const left = 2 * parent + 1;
                const right = 2 * parent + 2;
                let smallest = parent;
                if (
                    left < heap.length &&
                    speedOf(heap[left] as number) < speedOf(heap[smallest] as number)
                )
                    smallest = left;
                if (
                    right < heap.length &&
                    speedOf(heap[right] as number) < speedOf(heap[smallest] as number)
                )
                    smallest = right;
                if (smallest === parent) break;
                const swap = heap[parent] as number;
                heap[parent] = heap[smallest] as number;
                heap[smallest] = swap;
                parent = smallest;
            }
        }
        return top;
    };

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(engineers, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { sum, best, teamSize: heap.length, k: data.k, ...extra },
    });

    const heapStates = (extra: Map<number, EntityState> = new Map()): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of heap) states.set(index, "highlight");
        for (const [index, state] of extra) states.set(index, state);
        return states;
    };

    yield frame(new Map(), "Maximum performance: each bar shows speed@efficiency.", 0);
    step += 1;

    yield frame(
        new Map<number, EntityState>(
            engineers.map((_, index): [number, EntityState] => [index, "highlight"]),
        ),
        "Sorted by efficiency descending, so the current engineer is the weakest so far.",
        1,
    );
    step += 1;

    for (let index = 0; index < engineers.length; index += 1) {
        const engineer = engineers[index] as { speed: number; efficiency: number };
        push(index);
        sum += engineer.speed;
        yield frame(
            heapStates(new Map([[index, "comparing"]])),
            `Adding speed ${engineer.speed}; the running sum is ${sum}.`,
            2,
            {
                index,
            },
        );
        step += 1;

        if (heap.length > data.k) {
            const evicted = pop();
            sum -= speedOf(evicted);
            yield frame(
                heapStates(new Map([[evicted, "swapped"]])),
                `More than ${data.k} kept: dropping speed ${speedOf(evicted)}; sum falls to ${sum}.`,
                3,
                {
                    index,
                    evicted,
                },
            );
            step += 1;
        } else {
            yield frame(
                heapStates(new Map([[index, "comparing"]])),
                `The team is within the limit of ${data.k}; no engineer is dropped.`,
                3,
                {
                    index,
                },
            );
            step += 1;
        }

        const candidate = sum * engineer.efficiency;
        if (candidate > best) best = candidate;
        yield frame(
            heapStates(new Map([[index, "highlight"]])),
            `Candidate ${sum} × ${engineer.efficiency} = ${candidate}; best so far ${best}.`,
            4,
            { candidate },
        );
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(
            engineers.map((_, index): [number, EntityState] => [
                index,
                heap.includes(index) ? "sorted" : "idle",
            ]),
        ),
        `Done: the best performance is ${best}.`,
        5,
        { result: best },
    );
}

const module: AlgorithmModule = {
    id: "maximum-performance-of-a-team",
    name: "Maximum Performance of a Team",
    category: "sorting",
    complexity: { time: "O(n log n + n log k)", space: "O(n + k)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with speeds, efficiencies, and k",
        "sort the engineers by efficiency descending",
        "push each speed into a min-heap and add it to the running sum",
        "if the heap holds more than k engineers, remove the slowest",
        "candidate = running sum × current efficiency; keep the best",
        "done: report the best performance",
    ],
    education: {
        intuition:
            "A team's efficiency is its weakest member, so it pays to decide who that is. After sorting by efficiency descending, the current engineer is the weakest of the prefix, and the best team with that weakest link uses the k fastest speeds among the prefix. A min-heap maintains those k speeds as the prefix grows.",
        invariants: [
            "The heap holds the k largest speeds among the engineers processed so far (or all of them when fewer than k).",
            "The running sum is the total speed in the heap.",
            "The current engineer has the smallest efficiency in the prefix.",
        ],
        correctness:
            "For an optimal team, let e be its least efficient member. When the scan reaches e, every other team member is already in the prefix, and the heap contains the k fastest speeds there, so the greedy candidate is at least the optimal team's performance. Since every candidate is a valid team of at most k engineers, the maximum over candidates is exactly optimal.",
        complexityRationale:
            "Sorting takes O(n log n). Each engineer is pushed once and popped at most once, with O(log k) per heap operation, so the scan costs O(n log k). The sorted list is O(n) and the heap O(k).",
        uses: [
            "Choosing a portfolio of workers or machines with a bottleneck constraint",
            "Budgeted team formation",
            "Teaching the fix-the-minimum greedy pattern",
        ],
        references: [
            "LeetCode 1383, Maximum Performance of a Team",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 16 (greedy algorithms)",
        ],
        workedExample:
            "With k = 2, the efficiency order is 9, 7, 5, 4, 3, 2. The running best team is the two fastest seen when efficiency is 4: speeds 10 and 5 sum to 15, giving 15 × 4 = 60, which beats 6 × 7 = 42 and 7 × 5 = 35.",
    },
};

export default module;
