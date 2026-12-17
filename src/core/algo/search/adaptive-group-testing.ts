/**
 * adaptive-group-testing.ts – Adaptive Group Testing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Group testing finds a small set of defective items with pooled tests: a test
 * on a group is positive when at least one defective item is inside. The
 * adaptive binary-splitting strategy tests the whole set, and whenever a group
 * is positive it splits that group in half and tests the halves. Negative
 * groups are declared healthy in one shot; a positive singleton is declared
 * defective. With d defectives this takes O(d log n) tests instead of n.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d log n) tests for d defectives among n items
 *   Space: O(n) for the labels plus O(log n) queued groups
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The group under test is PINK (highlight).
 *   - A positive group's split halves are YELLOW (comparing).
 *   - Confirmed defectives flash RED (error); cleared items turn GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Adaptive: the next test depends on earlier results.
 *   - Exact for any number of defectives.
 *   - Requires the test to be perfectly reliable.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Label = "unknown" | "healthy" | "defective";

/**
 * Build the grid cells for a frame.
 *
 * @param n Number of items.
 * @param known Current labels.
 * @param states Optional index → state overrides.
 */
function makeCells(
    n: number,
    known: Label[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return Array.from({ length: n }, (_, index) => {
        const label = known[index] ?? "unknown";
        const base: EntityState =
            label === "healthy" ? "sorted" : label === "defective" ? "error" : "idle";
        return {
            id: `item-${index}`,
            type: "cell" as const,
            label: `#${index}`,
            value: index,
            state: states.get(index) ?? base,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, status: label },
        };
    });
}

interface Group {
    lo: number;
    hi: number;
}

/**
 * The Adaptive Group Testing generator.
 *
 * @param input `{ n: number, defective: number[] }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; defective?: number[] } | null) ?? {};
    const n = typeof task.n === "number" && task.n >= 0 ? Math.floor(task.n) : 12;
    const defective = new Set(
        (Array.isArray(task.defective) ? task.defective : [4, 9]).filter(
            (value) => Number.isInteger(value) && value >= 0 && value < n,
        ),
    );

    let step = 0;
    let tests = 0;
    const known: Label[] = new Array<Label>(n).fill("unknown");
    const found: number[] = [];
    const queue: Group[] = n > 0 ? [{ lo: 0, hi: n }] : [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(n, known, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { tests, found: [...found], ...extra },
    });

    yield frame(new Map(), `Starting with ${n} items and ${defective.size} defective item(s).`, 0);

    while (queue.length > 0) {
        const group = queue.shift() as Group;
        const size = group.hi - group.lo;
        if (size <= 0) {
            continue;
        }

        const groupStates = new Map<number, EntityState>();
        for (let i = group.lo; i < group.hi; i += 1) {
            groupStates.set(i, "comparing");
        }
        yield frame(groupStates, `Next group [${group.lo}, ${group.hi}) with ${size} item(s).`, 1);

        tests += 1;
        const positive = Array.from(defective).some((item) => item >= group.lo && item < group.hi);

        const testStates = new Map<number, EntityState>();
        for (let i = group.lo; i < group.hi; i += 1) {
            testStates.set(i, "highlight");
        }
        yield frame(
            testStates,
            `Test [${group.lo}, ${group.hi}) → ${positive ? "positive" : "negative"}.`,
            2,
            { result: positive, test: tests, group: `${group.lo}-${group.hi - 1}` },
        );

        if (positive) {
            if (size === 1) {
                known[group.lo] = "defective";
                found.push(group.lo);
                yield frame(
                    new Map<number, EntityState>([[group.lo, "error"]]),
                    `Item ${group.lo} is defective.`,
                    4,
                );
            } else {
                const mid = group.lo + (size >> 1);
                queue.push({ lo: group.lo, hi: mid }, { lo: mid, hi: group.hi });
                const splitStates = new Map<number, EntityState>();
                for (let i = group.lo; i < mid; i += 1) {
                    splitStates.set(i, "highlight");
                }
                for (let i = mid; i < group.hi; i += 1) {
                    splitStates.set(i, "comparing");
                }
                yield frame(
                    splitStates,
                    `Split [${group.lo}, ${group.hi}) into [${group.lo}, ${mid}) and [${mid}, ${group.hi}).`,
                    3,
                );
            }
        } else {
            const clearStates = new Map<number, EntityState>();
            for (let i = group.lo; i < group.hi; i += 1) {
                known[i] = "healthy";
                clearStates.set(i, "sorted");
            }
            yield frame(
                clearStates,
                `All ${size} item(s) in [${group.lo}, ${group.hi}) are healthy.`,
                5,
                {
                    cleared: size,
                },
            );
        }
    }

    const doneStates = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        doneStates.set(i, known[i] === "defective" ? "error" : "sorted");
    }
    yield frame(
        doneStates,
        `Done in ${tests} test(s): defective items are [${found.join(", ")}].`,
        6,
        { defectives: [...found] },
    );
}

/** The Adaptive Group Testing module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Testing items one by one is wasteful when defectives are rare. Test a whole group: a negative answer clears everyone in it, and a positive answer says only that the group must be split. Repeating the split narrows each defective down to a singleton.",
        invariants: [
            "Every item labeled healthy was in a negative group.",
            "Every item labeled defective was a positive singleton.",
            "A positive group is always split or resolved, never discarded.",
        ],
        correctness:
            "A negative group contains no defective, so clearing it is sound. A positive group contains at least one defective, so splitting it preserves every defective; a positive singleton is exactly one defective. The queue starts with all items and each split partitions a positive group, so the process eventually classifies every item.",
        complexityRationale:
            "Each defective lies on one root-to-leaf path of the split tree, at most log n positive groups, and each such group has at most one negative sibling tested. That gives O(d log n) tests. Labels need O(n) space and the queue holds O(log n) groups at a time.",
        uses: [
            "Medical screening with pooled samples",
            "Finding faulty machines or corrupted files in a batch",
            "Network fault localization and software bisection",
        ],
        references: [
            "Dorfman, The detection of defective members of large populations, 1943",
            "Du and Hwang, Combinatorial Group Testing and Its Applications, 2000",
        ],
        workedExample:
            "With 8 items and defectives {2, 6}, test [0,8) positive, split into [0,4) positive and [4,8) positive, then [0,2) negative clears 0 and 1 while [2,4) splits down to 2. The other half similarly isolates 6.",
    },
    id: "adaptive-group-testing",
    name: "Adaptive Group Testing",
    category: "searching",
    complexity: { time: "O(d log n) tests", space: "O(n)" },
    defaultInput: { n: 12, defective: [4, 9] },
    visualType: "grid",
    run,
    pseudocode: [
        "start: queue ← [whole set]; every item is unknown",
        "while the queue is not empty: take the next group G",
        "test G: it is positive when at least one defective item lies inside",
        "if positive and |G| > 1: split G in half and enqueue both halves",
        "if positive and |G| = 1: label its item defective",
        "if negative: label every item in G healthy",
        "done: return every item's label",
    ],
};

export default module;
