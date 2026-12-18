/**
 * ipo-project-selection.ts - IPO (Project Selection)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * You start with some capital and may invest in at most k projects. Project i
 * needs capital[i] to start and returns profit[i], which is added to your
 * capital. Choose the projects that maximize the final capital.
 *
 * The greedy keeps two structures: projects sorted by the capital they
 * require, and a max-heap of the profits of every project you can currently
 * afford. Each round unlocks all newly affordable projects, then invests in
 * the most profitable one. Investing only grows the capital, so a project
 * that is unaffordable now may become affordable later.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + k log n) - one sort plus heap operations
 *   Space: O(n) for the projects and the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Projects are bars labeled profit@capital, ordered by capital.
 *   - Newly affordable projects are PINK (highlight).
 *   - The project under consideration is YELLOW (comparing).
 *   - The chosen project turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Capital never decreases, so the affordable set only grows.
 *   - At most k projects are chosen, and each project is chosen at most once.
 *   - Ties in profit are resolved by the lower project index for determinism.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { k: 2, w: 0, profits: [1, 2, 3], capital: [0, 1, 1] };

interface IpoInput {
    k: number;
    w: number;
    profits: number[];
    capital: number[];
}

function normalize(input: unknown): IpoInput {
    if (input && typeof input === "object" && !Array.isArray(input)) {
        const raw = input as Partial<IpoInput>;
        if (Array.isArray(raw.profits) && Array.isArray(raw.capital)) {
            const count = Math.min(raw.profits.length, raw.capital.length);
            const profits: number[] = [];
            const capital: number[] = [];
            for (let i = 0; i < count; i += 1) {
                const profit = Number(raw.profits[i]);
                const need = Number(raw.capital[i]);
                if (Number.isFinite(profit) && Number.isFinite(need)) {
                    profits.push(Math.trunc(profit));
                    capital.push(Math.trunc(need));
                }
            }
            return {
                k: Math.max(0, Math.trunc(Number(raw.k ?? 0))),
                w: Math.trunc(Number(raw.w ?? 0)),
                profits,
                capital,
            };
        }
    }
    return {
        ...DEFAULT_INPUT,
        profits: [...DEFAULT_INPUT.profits],
        capital: [...DEFAULT_INPUT.capital],
    };
}

interface Project {
    capital: number;
    profit: number;
    original: number;
}

function makeBars(
    projects: Project[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return projects.map((project, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${project.profit}@${project.capital}`,
        value: project.profit,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, capital: project.capital, profit: project.profit },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const data = normalize(input);
    const projects: Project[] = data.profits.map((profit, index) => ({
        capital: data.capital[index] ?? 0,
        profit,
        original: index,
    }));
    projects.sort(
        (a, b) => a.capital - b.capital || b.profit - a.profit || a.original - b.original,
    );

    let step = 0;
    let capitalNow = data.w;
    const heap: number[] = [];
    const chosen = new Set<number>();

    const profitOf = (index: number): number => projects[index]?.profit ?? 0;

    const push = (index: number): void => {
        heap.push(index);
        let child = heap.length - 1;
        while (child > 0) {
            const parent = (child - 1) >> 1;
            if (profitOf(heap[parent] as number) >= profitOf(heap[child] as number)) break;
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
                let largest = parent;
                if (
                    left < heap.length &&
                    profitOf(heap[left] as number) > profitOf(heap[largest] as number)
                ) {
                    largest = left;
                }
                if (
                    right < heap.length &&
                    profitOf(heap[right] as number) > profitOf(heap[largest] as number)
                ) {
                    largest = right;
                }
                if (largest === parent) break;
                const swap = heap[parent] as number;
                heap[parent] = heap[largest] as number;
                heap[largest] = swap;
                parent = largest;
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
        entities: makeBars(projects, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { capital: capitalNow, heapSize: heap.length, chosen: chosen.size, ...extra },
    });

    const baseStates = (): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (const index of heap) states.set(index, "highlight");
        for (const index of chosen) states.set(index, "sorted");
        return states;
    };

    yield frame(
        new Map(),
        `IPO: start with capital ${capitalNow} and at most ${data.k} investment(s).`,
        0,
    );
    step += 1;

    yield frame(
        new Map<number, EntityState>(
            projects.map((_, index): [number, EntityState] => [index, "highlight"]),
        ),
        "Projects sorted by required capital, then by profit.",
        1,
    );
    step += 1;

    let pointer = 0;
    for (let round = 0; round < data.k; round += 1) {
        while (
            pointer < projects.length &&
            (projects[pointer]?.capital ?? Infinity) <= capitalNow
        ) {
            const index = pointer;
            pointer += 1;
            push(index);
            const states = baseStates();
            states.set(index, "comparing");
            yield frame(
                states,
                `Project ${index} is affordable: it needs ${projects[index]?.capital} and returns ${profitOf(index)}.`,
                2,
                {
                    round,
                    index,
                },
            );
            step += 1;
        }

        const states = baseStates();
        for (const index of heap) states.set(index, "highlight");
        yield frame(
            states,
            `Heap holds ${heap.length} affordable project(s); the best profit is on top.`,
            3,
            { round },
        );
        step += 1;

        if (heap.length === 0) {
            yield frame(
                baseStates(),
                "No affordable project remains, so the search stops here.",
                4,
                { round },
            );
            step += 1;
            break;
        }

        const best = pop();
        capitalNow += profitOf(best);
        chosen.add(best);
        const chosenStates = baseStates();
        chosenStates.set(best, "sorted");
        yield frame(chosenStates, `Invest in project ${best}: capital grows to ${capitalNow}.`, 4, {
            round,
            index: best,
        });
        step += 1;
    }

    yield frame(
        new Map<number, EntityState>(
            projects.map((_, index): [number, EntityState] => [
                index,
                chosen.has(index) ? "sorted" : "idle",
            ]),
        ),
        `Done: final capital is ${capitalNow}.`,
        5,
        { result: capitalNow },
    );
}

const module: AlgorithmModule = {
    id: "ipo-project-selection",
    name: "IPO (Project Selection)",
    category: "sorting",
    complexity: { time: "O(n log n + k log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with capital w and the project lists",
        "pair each project's capital with its profit and sort by capital",
        "repeat k times: unlock every project whose capital ≤ w",
        "push unlocked profits into a max-heap",
        "if the heap is empty stop; otherwise take the largest profit and add it to w",
        "done: report the final capital",
    ],
    education: {
        intuition:
            "Capital only goes up, so affording a project is a one-way door: once a project is affordable it stays affordable. That makes a greedy safe - at every round, among everything affordable, take the largest profit. Sorting by capital lets a single pointer unlock projects as the capital grows, and the max-heap makes the best one cheap to find.",
        invariants: [
            "Every project before the pointer is in the heap or was already chosen.",
            "The heap contains exactly the affordable, unchosen projects.",
            "Capital is the initial capital plus the profits of the chosen projects.",
        ],
        correctness:
            "At any round the affordable set is fixed once unlocked, and choosing the maximum profit cannot reduce future options because capital only increases and no project is consumed by not choosing it. An exchange argument shows any optimal sequence can swap its next project for the greedily chosen one without lowering the final capital. Induction over rounds proves the greedy reaches the maximum.",
        complexityRationale:
            "Sorting the projects costs O(n log n). Each project enters the heap once and leaves at most once, and there are k rounds, so the heap work is O((n + k) log n). The project list and heap use O(n) space.",
        uses: [
            "Venture capital allocation with a budget",
            "Task selection under a resource constraint",
            "Teaching two-structure greedy algorithms",
        ],
        references: [
            "LeetCode 502, IPO",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 6 (heaps)",
        ],
        workedExample:
            "With k = 2, w = 0, profits [1,2,3], and capital [0,1,1], only the project returning 1 is affordable first, so w becomes 1. Both remaining projects are now affordable; the heap offers 2 and 3, so the next investment returns 3 and the final capital is 4.",
    },
};

export default module;
