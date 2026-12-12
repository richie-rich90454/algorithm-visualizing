/**
 * mos-algorithm.ts – Mo's Algorithm.
 *
 * Offline range queries are answered by reordering them so the window
 * endpoints move as little as possible: sort by left block, then by right
 * endpoint, alternating the right direction on odd blocks. The total pointer
 * movement is O((n + q) · sqrt(n)) instead of O(n · q) for independent scans.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Query = { l: number; r: number; index: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { array?: number[]; queries?: Array<[number, number]> } | null) ?? {};
    const array = task.array ?? [1, 1, 2, 1, 3, 2, 1];
    const rawQueries = task.queries ?? [
        [0, 3],
        [1, 5],
        [2, 6],
        [0, 6],
    ];
    const n = array.length;
    const block = Math.max(1, Math.floor(Math.sqrt(n)));

    let step = 0;
    let left = 0;
    let right = -1;
    let distinct = 0;
    let moves = 0;
    let queryIndex = -1;
    const counts = new Map<number, number>();
    const answers = new Array<number>(rawQueries.length).fill(-1);

    const entities = (pointer = -1): VisualEntity[] =>
        array.map((value, index) => {
            let state: EntityState = "unvisited";
            if (index === pointer) {
                state = "comparing";
            } else if (index >= left && index <= right) {
                state = "active";
            }
            return {
                id: `cell-${index}`,
                type: "cell" as const,
                label: `${index}:${value}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            };
        });

    const snap = (line: number, description: string, pointer = -1): VisualFrame => ({
        stepNumber: step++,
        entities: entities(pointer),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            left,
            right,
            distinct,
            moves,
            queryIndex,
            block,
            answers: [...answers],
        },
    });

    yield snap(0, `Sorted ${rawQueries.length} queries into blocks of size ${block} by left endpoint.`);
    yield snap(1, "Window is empty; the frequency table starts with no values.");

    const queries: Query[] = rawQueries.map(([l, r], index) => ({ l, r, index }));
    queries.sort((a, b) => {
        const blockA = Math.floor(a.l / block);
        const blockB = Math.floor(b.l / block);
        if (blockA !== blockB) {
            return blockA - blockB;
        }
        return blockA % 2 === 1 ? b.r - a.r : a.r - b.r;
    });

    const add = (index: number): void => {
        const value = array[index] ?? 0;
        const count = counts.get(value) ?? 0;
        if (count === 0) {
            distinct += 1;
        }
        counts.set(value, count + 1);
    };

    const remove = (index: number): void => {
        const value = array[index] ?? 0;
        const count = counts.get(value) ?? 0;
        if (count === 1) {
            distinct -= 1;
        }
        counts.set(value, Math.max(0, count - 1));
    };

    for (const query of queries) {
        queryIndex = query.index;
        yield snap(2, `Query ${query.index}: [${query.l}, ${query.r}] in Mo order.`);
        while (left > query.l) {
            left -= 1;
            add(left);
            moves += 1;
            yield snap(3, `Expanded left to ${left}; distinct is ${distinct}.`, left);
        }
        while (right < query.r) {
            right += 1;
            add(right);
            moves += 1;
            yield snap(3, `Expanded right to ${right}; distinct is ${distinct}.`, right);
        }
        while (left < query.l) {
            remove(left);
            left += 1;
            moves += 1;
            yield snap(4, `Shrank left past ${left - 1}; distinct is ${distinct}.`, left - 1);
        }
        while (right > query.r) {
            remove(right);
            right -= 1;
            moves += 1;
            yield snap(4, `Shrank right past ${right + 1}; distinct is ${distinct}.`, right + 1);
        }
        answers[query.index] = distinct;
        yield snap(5, `Query ${query.index} answered: ${distinct} distinct values.`);
    }

    yield snap(6, `All queries answered in ${moves} pointer moves: [${answers.join(", ")}].`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Mo's algorithm answers many offline range queries by moving a single window across the array. Queries are sorted by left block and then by right endpoint, so the left pointer jumps within one block while the right pointer sweeps monotonically. Each query costs only the pointer moves between it and the previous query, and the total is O((n + q) · sqrt(n)).",
        invariants: [
            "The window [left, right] and the frequency table always describe the same elements.",
            "The distinct count equals the number of keys with a positive frequency.",
            "Queries within a block have nondecreasing right endpoints, alternating direction on odd blocks.",
        ],
        correctness:
            "Each query is answered only after the four while loops have moved the window to exactly [l, r], adding or removing each element that entered or left. Because the frequency table is updated in lockstep, the distinct count at that moment is exactly the number of distinct values in the range.",
        complexityRationale:
            "The left pointer moves at most O(block) per query and the right pointer sweeps at most n per block. With sqrt(n) blocks this is O((n + q) · sqrt(n)) pointer moves, each O(1). The frequency table and answers use O(n + q) space.",
        uses: [
            "Offline range distinct, mode, and frequency queries",
            "Range queries that are easy to extend but expensive to compute from scratch",
            "Competitive programming tasks with static arrays and many queries",
        ],
        references: [
            "Mo, Codeforces blog on square-root decomposition of queries, 2009",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, amortized analysis",
        ],
        workedExample:
            "For array [1, 1, 2, 1, 3, 2, 1] and query [0, 3], start with an empty window, expand right to index 3 adding 1, 1, 2, 1, and read distinct = 2. The next query [1, 5] moves the left past index 0 and expands right to 5, updating the same table instead of rescanning.",
    },
    id: "mos-algorithm",
    name: "Mo's Algorithm",
    category: "data-structures",
    complexity: { time: "O((n + q)·√n)", space: "O(n + q)" },
    defaultInput: {
        array: [1, 1, 2, 1, 3, 2, 1],
        queries: [
            [0, 3],
            [1, 5],
            [2, 6],
            [0, 6],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "sort queries into blocks of size √n by left endpoint",
        "initialize the empty window [L, R] and a frequency table",
        "for each query (l, r) in Mo order",
        "while the window is too small: expand L left or R right",
        "while the window is too large: shrink L right or R left",
        "record the distinct count for the query",
        "done: every query answered with O((n + q)·√n) moves",
    ],
};

export default module;
