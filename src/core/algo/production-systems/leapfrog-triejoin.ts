/**
 * leapfrog-triejoin.ts - Leapfrog Join (Worst-Case Optimal Intersection)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Leapfrog Triejoin evaluates a conjunctive query by intersecting, attribute
 * by attribute, the sorted value lists of every relation. At one level the
 * problem is exactly a multiway sorted-list intersection. Instead of scanning
 * one list and probing the others, the leapfrog join keeps one pointer per
 * list and repeatedly seeks the lagging pointers up to the largest current
 * value. Seeks use binary search, so the work depends on the number of
 * distinct values touched rather than on the sum of the list lengths. This is
 * the primitive that gives worst-case optimal joins their bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((matches + seeks) * log L) for lists of length at most L
 *   Space: O(k) for k pointers plus the reported matches
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per sorted list; a cell holds one value.
 *   - The current pointer of each row is yellow; skipped cells are gray;
 *     matched values turn green.
 *   - Metadata tracks the pointers, the current values, and the matches.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LeapfrogInput {
    lists?: number[][];
}

/** First index in a sorted list whose value is at least target. */
function lowerBound(list: number[], target: number): number {
    let low = 0;
    let high = list.length;
    while (low < high) {
        const mid = (low + high) >>> 1;
        if ((list[mid] ?? 0) < target) low = mid + 1;
        else high = mid;
    }
    return low;
}

function makeCells(
    lists: number[][],
    positions: number[],
    matches: Set<number>,
    exhausted: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    lists.forEach((list, row) => {
        list.forEach((value, col) => {
            let state: EntityState = "idle";
            if (matches.has(value)) state = "sorted";
            else if (col === positions[row]) state = exhausted ? "unvisited" : "comparing";
            else if (col < (positions[row] ?? 0)) state = "visited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, pointer: col === positions[row] },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LeapfrogInput | null) ?? {};
    const raw =
        Array.isArray(task.lists) && task.lists.length >= 2
            ? task.lists
            : [
                  [1, 3, 5, 7, 9, 11],
                  [3, 4, 7, 8, 11],
                  [2, 3, 6, 7, 10, 11],
              ];
    const lists = raw.map((list) =>
        Array.from(
            new Set(
                (Array.isArray(list) ? list : [])
                    .filter((v) => Number.isFinite(v))
                    .map((v) => Math.floor(v)),
            ),
        ).sort((a, b) => a - b),
    );
    const positions = lists.map(() => 0);
    const matches: number[] = [];
    const matchSet = new Set<number>();
    let comparisons = 0;

    const current = (): number[] =>
        lists.map((list, index) =>
            positions[index]! < list.length ? list[positions[index]!]! : Infinity,
        );
    const meta = (target: number, seeks: number) => ({
        rows: lists.length,
        lengths: lists.map((list) => list.length),
        positions: [...positions],
        values: current(),
        target,
        seeks,
        matches: [...matches],
        comparisons,
    });

    yield {
        stepNumber: 0,
        entities: makeCells(lists, positions, matchSet, false),
        edges: [],
        description: `Intersecting ${lists.length} sorted lists of lengths ${lists.map((l) => l.length).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(-1, 0),
    };
    yield {
        stepNumber: 1,
        entities: makeCells(lists, positions, matchSet, false),
        edges: [],
        description: "Every pointer starts at the first element of its list.",
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(-1, 0),
    };

    let step = 2;
    for (;;) {
        const values = current();
        if (values.some((value) => value === Infinity)) {
            break;
        }
        const target = Math.max(...values);
        yield {
            stepNumber: step,
            entities: makeCells(lists, positions, matchSet, false),
            edges: [],
            description: `Largest current value is ${target}; lagging pointers will seek to it.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(target, 0),
        };
        step += 1;

        let seeks = 0;
        for (let index = 0; index < lists.length; index += 1) {
            if ((values[index] ?? Infinity) < target) {
                positions[index] = lowerBound(lists[index] ?? [], target);
                comparisons += 1;
                seeks += 1;
            }
        }
        const after = current();
        yield {
            stepNumber: step,
            entities: makeCells(lists, positions, matchSet, false),
            edges: [],
            description:
                seeks > 0
                    ? `Seeked ${seeks} pointer(s); current values are ${after.map((v) => (v === Infinity ? "end" : v)).join(", ")}.`
                    : "No pointer was behind, so the values already agree.",
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(target, seeks),
        };
        step += 1;

        if (after.every((value) => value === target)) {
            matches.push(target);
            matchSet.add(target);
            yield {
                stepNumber: step,
                entities: makeCells(lists, positions, matchSet, false),
                edges: [],
                description: `All pointers agree on ${target}: it belongs to the intersection.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(target, seeks),
            };
            step += 1;

            positions[0] = (positions[0] ?? 0) + 1;
            yield {
                stepNumber: step,
                entities: makeCells(lists, positions, matchSet, false),
                edges: [],
                description: "Advanced one pointer so the search makes progress.",
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(target, seeks),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(lists, positions, matchSet, true),
        edges: [],
        description:
            matches.length > 0
                ? `Intersection complete: ${matches.join(", ")}.`
                : "Intersection complete: the lists share no value.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...meta(-1, 0), done: true, intersection: [...matches] },
    };
}

/** The Leapfrog Triejoin module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "To find values common to several sorted lists, do not scan one list and probe the rest. Keep one finger on each list and always move the fingers that point at the smallest value up to the largest current value. If everyone lands on the same number, it is in the intersection. Otherwise the largest value just grew and the process repeats.",
        invariants: [
            "Every pointer only moves forward, so no value is revisited.",
            "The target is the maximum of the current values.",
            "A value is reported only when every list points at it.",
        ],
        correctness:
            "When all pointers agree on a value v, every list contains v, so v is in the intersection. Conversely, if v is in every list, consider the moment the minimum pointer passes v: the maximum current value is at least v, seeking cannot skip v because v exists in every list, and eventually all pointers reach v. The forward-only movement guarantees termination because the pointers are bounded by the list lengths.",
        complexityRationale:
            "Each seek is a binary search costing O(log L), and each iteration either performs a seek or reports a match and advances a pointer. Pointers advance at most the total number of elements, so the number of seeks is bounded by the number of distinct values touched, giving the stated bound. The pointers and match set use O(k) space.",
        uses: [
            "Worst-case optimal join engines for conjunctive queries",
            "Set intersection over posting lists in search engines",
            "Sparse matrix multiplication and graph pattern matching",
        ],
        references: [
            "Veldhuizen, Leapfrog Triejoin: A Simple, Worst-Case Optimal Join Algorithm, ICDT 2014",
            "Ngo, Porat, and Ré, Worst-Case Optimal Join Algorithms, JACM 2018",
        ],
        workedExample:
            "With lists [1,3,5], [3,5,7], and [2,3,6] the pointers start at 1, 3, 2. The target is 3, so the first pointer seeks to 3 and the third seeks to 3. All agree on 3, which is reported, and the first pointer advances to 5. The target becomes 5, the third list seeks past 5 to 6, then the target becomes 6 and the other two seek to 7 while the third seeks to 7 as well, so 7 is also reported.",
    },
    id: "leapfrog-triejoin",
    name: "Leapfrog Triejoin",
    category: "production-systems",
    complexity: { time: "O((matches + seeks) log L)", space: "O(k)" },
    defaultInput: {
        lists: [
            [1, 3, 5, 7, 9, 11],
            [3, 4, 7, 8, 11],
            [2, 3, 6, 7, 10, 11],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the sorted lists of values",
        "start every iterator at the first element",
        "while no iterator is exhausted, let target be the largest current value",
        "seek each iterator whose value is below target up to target",
        "if all current values equal target, report it as a match",
        "advance one iterator to make progress",
        "done: report every value common to all lists",
    ],
};

export default module;
