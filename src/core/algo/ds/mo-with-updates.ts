/**
 * mo-with-updates.ts - Mo's Algorithm with Updates.
 *
 * Point updates add a third pointer T to the usual window [L, R]. Queries are
 * stamped with the number of updates already applied, sorted in blocks of
 * size n^(2/3), and answered by moving T, L, and R between consecutive
 * queries. Frequencies are adjusted on every move so the distinct count is
 * always exact for the current window and array version.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Query = { l: number; r: number; t: number; index: number };

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            array?: number[];
            updates?: Array<[number, number]>;
            queries?: Array<[number, number, number]>;
        } | null) ?? {};
    const base = task.array ?? [1, 2, 1, 3, 2, 1, 4];
    const updates: Array<[number, number]> = task.updates ?? [
        [2, 5],
        [0, 2],
        [5, 3],
    ];
    const rawQueries: Array<[number, number, number]> = task.queries ?? [
        [0, 3, 0],
        [1, 5, 3],
        [2, 6, 1],
        [0, 6, 2],
        [1, 4, 3],
        [3, 6, 0],
    ];

    const n = Math.max(1, base.length);
    const block = Math.max(1, Math.floor(Math.pow(n, 2 / 3)));
    const arr = [...base];

    const oldValues: number[] = [];
    {
        const simulated = [...base];
        for (const [position, value] of updates) {
            oldValues.push(simulated[position] ?? 0);
            simulated[position] = value;
        }
    }

    const queries: Query[] = rawQueries
        .map(([l, r, t], index) => ({ l, r, t, index }))
        .sort((a, b) => {
            const la = Math.floor(a.l / block);
            const lb = Math.floor(b.l / block);
            if (la !== lb) {
                return la - lb;
            }
            const ra = Math.floor(a.r / block);
            const rb = Math.floor(b.r / block);
            if (ra !== rb) {
                return la % 2 === 1 ? rb - ra : ra - rb;
            }
            return ra % 2 === 1 ? b.t - a.t : a.t - b.t;
        });

    const answers = new Array<number>(rawQueries.length).fill(-1);
    const frequency = new Map<number, number>();

    let step = 0;
    let left = 0;
    let right = -1;
    let time = 0;
    let distinct = 0;
    let moves = 0;
    let queryIndex = -1;
    let pointer = -1;
    let pointerState: EntityState = "comparing";

    const addValue = (value: number): void => {
        const count = frequency.get(value) ?? 0;
        if (count === 0) {
            distinct += 1;
        }
        frequency.set(value, count + 1);
    };

    const removeValue = (value: number): void => {
        const count = frequency.get(value) ?? 0;
        if (count === 1) {
            distinct -= 1;
        }
        frequency.set(value, Math.max(0, count - 1));
    };

    const frame = (line: number, description: string): VisualFrame => {
        // Index over the full length: writes past the end leave holes, and map
        // would skip them, yielding sparse entity arrays.
        const entities: VisualEntity[] = Array.from(
            { length: arr.length },
            (_, index) => arr[index] ?? 0,
        ).map((value, index) => {
            let state: EntityState = index >= left && index <= right ? "active" : "unvisited";
            if (index === pointer) {
                state = pointerState;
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
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                l: left,
                r: right,
                t: time,
                distinct,
                moves,
                queryIndex,
                block,
                answers: [...answers],
            },
        };
    };

    yield frame(
        0,
        `Array of ${base.length} value(s), ${updates.length} update(s), ${rawQueries.length} query(ies).`,
    );

    yield frame(
        1,
        `Block size ${block} = floor(n^(2/3)); query order ${queries.map((q) => q.index).join(" -> ")}.`,
    );

    yield frame(2, "Window starts empty at [0, -1] with time T = 0.");

    const applyUpdate = function* (k: number): Generator<VisualFrame, void, unknown> {
        const [position, value] = updates[k]!;
        const old = oldValues[k]!;
        if (position >= left && position <= right) {
            removeValue(old);
            addValue(value);
        }
        arr[position] = value;
        pointer = position;
        pointerState = "pivot";
        moves += 1;
        yield frame(3, `Apply update ${k}: position ${position} changes ${old} -> ${value}.`);
    };

    const undoUpdate = function* (k: number): Generator<VisualFrame, void, unknown> {
        const [position, value] = updates[k]!;
        const old = oldValues[k]!;
        if (position >= left && position <= right) {
            removeValue(value);
            addValue(old);
        }
        arr[position] = old;
        pointer = position;
        pointerState = "pivot";
        moves += 1;
        yield frame(3, `Undo update ${k}: position ${position} returns to ${old}.`);
    };

    const addPosition = function* (position: number): Generator<VisualFrame, void, unknown> {
        const value = arr[position] ?? 0;
        addValue(value);
        pointer = position;
        pointerState = "comparing";
        moves += 1;
        yield frame(
            4,
            `Expand to include index ${position} (value ${value}); distinct is ${distinct}.`,
        );
    };

    const removePosition = function* (position: number): Generator<VisualFrame, void, unknown> {
        const value = arr[position] ?? 0;
        removeValue(value);
        pointer = position;
        pointerState = "swapped";
        moves += 1;
        yield frame(5, `Shrink past index ${position} (value ${value}); distinct is ${distinct}.`);
    };

    for (const query of queries) {
        queryIndex = query.index;
        while (time < query.t) {
            yield* applyUpdate(time);
            time += 1;
        }
        while (time > query.t) {
            time -= 1;
            yield* undoUpdate(time);
        }
        while (left > query.l) {
            left -= 1;
            yield* addPosition(left);
        }
        while (right < query.r) {
            right += 1;
            yield* addPosition(right);
        }
        while (left < query.l) {
            yield* removePosition(left);
            left += 1;
        }
        while (right > query.r) {
            yield* removePosition(right);
            right -= 1;
        }
        answers[query.index] = distinct;
        yield frame(
            6,
            `Query ${query.index} on [${query.l}, ${query.r}] at time ${query.t}: ${distinct} distinct value(s).`,
        );
    }

    pointer = -1;
    yield frame(7, `Done - answers [${answers.join(", ")}] after ${moves} pointer move(s).`);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Mo's algorithm turns many offline range queries into one sliding window. With point updates, the array itself changes over time, so a third pointer T tracks how many updates have been applied. Queries are grouped in blocks of size n^(2/3) along left, right, and time; moving the three pointers between neighboring queries costs far less than rescanning every range, and a frequency table keeps the query statistic current.",
        invariants: [
            "The working array equals the base array with exactly the first T updates applied.",
            "The frequency table describes exactly the elements in the window [L, R].",
            "The recorded distinct count equals the number of keys with positive frequency.",
            "Each answered query is evaluated at its own left, right, and time coordinates.",
        ],
        correctness:
            "Updates are applied and undone in stack order, so after the time loops the array matches the query's version exactly. The window loops then add or remove each index until [L, R] equals the query range. Every add inserts the current value and every remove deletes it, so the frequency table equals the multiset of the range and the distinct count is the number of keys with positive frequency. Storing that value answers the query correctly.",
        complexityRationale:
            "With block size n^(2/3), each of the q queries moves the left and right pointers within a block and the time pointer across at most one block range, giving O((n + q) n^(2/3)) pointer moves in the standard bound; every move is O(1). The array, frequency table, and answers use O(n + q) space.",
        uses: [
            "Offline range distinct, frequency, and mode queries with updates",
            "Maintaining a statistic over a sliding window in a changing sequence",
            "Competitive programming problems that combine range queries and point edits",
        ],
        references: [
            "Mo, Square root decomposition of queries, Codeforces blog, 2009",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, amortized analysis",
        ],
        workedExample:
            "For array [1, 2, 1] and a query [0, 2] at time 0, the window expands to all three cells and the frequency table gives distinct = 2. If an update changes index 1 from 2 to 1 and a later query runs at time 1, the time pointer applies the update first: the window now holds [1, 1, 1] and distinct drops to 1 without rescanning the range.",
    },
    id: "mo-with-updates",
    name: "Mo's Algorithm with Updates",
    category: "data-structures",
    complexity: { time: "O((n + q)·n^(2/3))", space: "O(n + q)" },
    defaultInput: {
        array: [1, 2, 1, 3, 2, 1, 4],
        updates: [
            [2, 5],
            [0, 2],
            [5, 3],
        ],
        queries: [
            [0, 3, 0],
            [1, 5, 3],
            [2, 6, 1],
            [0, 6, 2],
            [1, 4, 3],
            [3, 6, 0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the array, the point updates, and the queries with time stamps",
        "choose block size n^(2/3) and sort queries by left, right, then time",
        "set the window L = 0, R = -1 and time T = 0",
        "move T to the query time, applying or undoing point updates",
        "expand the window to include new endpoints",
        "shrink the window to exclude old endpoints",
        "record the distinct count of the window",
        "done: every query answered in three-dimensional Mo order",
    ],
};

export default module;
