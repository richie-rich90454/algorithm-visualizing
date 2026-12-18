/**
 * odd-even-jump-dp.ts - Odd-Even Jump Reachability
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Starting at index i, the first jump is odd: move to the smallest value
 * A[j] >= A[i] with j > i, breaking ties by the largest index. The next jump is
 * even: move to the largest value A[j] <= A[i], again with the largest index on
 * ties. Odd and even jumps alternate. The DP scans from right to left:
 *
 *   reachOdd[n-1]  = reachEven[n-1] = true
 *   reachOdd[i]  = reachEven[oddTarget[i]]
 *   reachEven[i] = reachOdd[evenTarget[i]]
 *
 * A start is good when reachOdd[i] is true.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) scanning for targets; O(n log n) with ordered sets
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes are array indices along a line, labeled with their values.
 *   - The current index is YELLOW (comparing) and its jump target PINK.
 *   - Reachable indices are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The last index is reachable from itself with either parity.
 *   - Targets always move to a larger index, so the DP is acyclic.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

/**
 * Find the best odd or even jump target by a linear scan.
 *
 * @param arr The array.
 * @param i Start index.
 * @param odd True for an odd jump (smallest value >= A[i]).
 * @returns The target index, or -1 when none exists.
 */
function bestTarget(arr: number[], i: number, odd: boolean): number {
    let best = -1;
    for (let j = i + 1; j < arr.length; j += 1) {
        const value = arr[j] ?? 0;
        const current = best >= 0 ? (arr[best] ?? 0) : 0;
        const eligible = odd ? value >= (arr[i] ?? 0) : value <= (arr[i] ?? 0);
        if (!eligible) continue;
        if (best < 0) {
            best = j;
        } else if (odd ? value <= current : value >= current) {
            best = j;
        }
    }
    return best;
}

/**
 * The odd-even jump generator.
 *
 * @param input `{ array }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[] } | null) ?? {};
    const arr = (Array.isArray(task.array) ? task.array : [10, 13, 12, 14, 15]).slice(0, 100);
    const n = arr.length;
    const oddTarget = new Array<number>(n).fill(-1);
    const evenTarget = new Array<number>(n).fill(-1);
    const reachOdd = new Array<boolean>(n).fill(false);
    const reachEven = new Array<boolean>(n).fill(false);
    let step = 0;

    const nodes = (current: number, target: number): VisualEntity[] =>
        arr.map((value, i) => ({
            id: `n-${i}`,
            type: "node" as const,
            label: String(value),
            value,
            state: (i === current
                ? "comparing"
                : i === target
                  ? "highlight"
                  : reachOdd[i]
                    ? "sorted"
                    : reachEven[i]
                      ? "visited"
                      : "idle") satisfies EntityState,
            x: i * 90,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index: i,
                reachOdd: reachOdd[i] ?? false,
                reachEven: reachEven[i] ?? false,
            },
        }));

    const edges = (activeId: string | null): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (let i = 0; i < n; i += 1) {
            if (oddTarget[i] !== undefined && (oddTarget[i] ?? -1) >= 0) {
                const id = `odd-${i}`;
                out.push({
                    id,
                    sourceId: `n-${i}`,
                    targetId: `n-${oddTarget[i]}`,
                    label: "odd",
                    state: id === activeId ? "path" : "idle",
                    directed: true,
                });
            }
            if (evenTarget[i] !== undefined && (evenTarget[i] ?? -1) >= 0) {
                const id = `even-${i}`;
                out.push({
                    id,
                    sourceId: `n-${i}`,
                    targetId: `n-${evenTarget[i]}`,
                    label: "even",
                    state: id === activeId ? "path" : "idle",
                    directed: true,
                });
            }
        }
        return out;
    };

    const frame = (
        line: number,
        current: number,
        target: number,
        activeId: string | null,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(current, target),
        edges: edges(activeId),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    if (n === 0) {
        yield {
            stepNumber: step++,
            entities: [
                {
                    id: "n-empty",
                    type: "node" as const,
                    label: "∅",
                    value: 0,
                    state: "idle" as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {},
                },
            ],
            edges: [],
            description: "Empty array: there are no starting indices.",
            codeLineNumber: 0,
            layout: "graph",
            meta: { answer: 0 },
        };
        return;
    }

    reachOdd[n - 1] = true;
    reachEven[n - 1] = true;
    yield frame(
        0,
        n - 1,
        -1,
        null,
        `Base case: index ${n - 1} reaches the end with either jump parity.`,
        { answer: 1 },
    );

    for (let i = n - 2; i >= 0; i -= 1) {
        oddTarget[i] = bestTarget(arr, i, true);
        yield frame(
            1,
            i,
            oddTarget[i] ?? -1,
            `odd-${i}`,
            `Odd jump from ${i}: smallest value >= ${arr[i]} is at index ${oddTarget[i]}.`,
            { i, target: oddTarget[i] ?? -1 },
        );

        evenTarget[i] = bestTarget(arr, i, false);
        yield frame(
            2,
            i,
            evenTarget[i] ?? -1,
            `even-${i}`,
            `Even jump from ${i}: largest value <= ${arr[i]} is at index ${evenTarget[i]}.`,
            { i, target: evenTarget[i] ?? -1 },
        );

        const oddTo = oddTarget[i] ?? -1;
        reachOdd[i] = oddTo >= 0 && (reachEven[oddTo] ?? false);
        yield frame(
            3,
            i,
            oddTo,
            `odd-${i}`,
            `reachOdd[${i}] = reachEven[${oddTo}] = ${reachOdd[i]}.`,
            { i, reach: reachOdd[i] ?? false },
        );

        const evenTo = evenTarget[i] ?? -1;
        reachEven[i] = evenTo >= 0 && (reachOdd[evenTo] ?? false);
        yield frame(
            4,
            i,
            evenTo,
            `even-${i}`,
            `reachEven[${i}] = reachOdd[${evenTo}] = ${reachEven[i]}.`,
            { i, reach: reachEven[i] ?? false },
        );
    }

    const answer = reachOdd.filter(Boolean).length;
    yield frame(5, 0, -1, null, `Count starts with reachOdd true: ${answer}.`, { answer });
    yield frame(6, 0, -1, null, `Done: ${answer} good starting indices.`, {
        answer,
        reachOdd: [...reachOdd],
        reachEven: [...reachEven],
    });
}

/** The odd-even jump module, registered with the engine. */
const module: AlgorithmModule = {
    id: "odd-even-jump-dp",
    name: "Odd-Even Jump Reachability",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { array: [10, 13, 12, 14, 15] },
    visualType: "graph",
    run,
    pseudocode: [
        "set up reachOdd[n-1] <- true and reachEven[n-1] <- true",
        "for i <- n-2 down to 0: oddTarget[i] <- smallest value >= A[i], largest index on ties",
        "evenTarget[i] <- largest value <= A[i], largest index on ties",
        "reachOdd[i] <- reachEven[oddTarget[i]] when a target exists",
        "reachEven[i] <- reachOdd[evenTarget[i]] when a target exists",
        "count every start i with reachOdd[i] true",
        "done: number of good starting indices",
    ],
    education: {
        intuition:
            "The jump rule is deterministic, so each index has exactly one odd successor and one even successor. Whether a start is good depends only on whether those successors are good with the opposite parity, which lets us fill the answers from right to left.",
        invariants: [
            "reachOdd[i] means index i reaches the end when the next jump is odd.",
            "reachEven[i] means index i reaches the end when the next jump is even.",
            "Every jump target is strictly larger than its source, so dependencies point right.",
        ],
        correctness:
            "The last index trivially reaches the end with either parity. For i < n-1, an odd jump must land on oddTarget[i] and then continue with an even jump, so reachOdd[i] equals reachEven of that target; the even case is symmetric. Since targets are larger indices, all right-hand values are already final when i is processed, and induction gives the exact answer.",
        complexityRationale:
            "Each index scans the suffix to choose its two targets, costing O(n²) time in total; a balanced search tree or monotonic stacks reduce this to O(n log n) or O(n). The reachability arrays use O(n) space.",
        uses: [
            "Reachability in deterministic one-step games",
            "Teaching right-to-left DP with explicit successors",
            "Graph-search warm-up on a functional graph",
        ],
        references: [
            "LeetCode problem 975, Odd Even Jump",
            "Kleinberg and Tardos, Algorithm Design, dynamic programming on DAGs",
        ],
        workedExample:
            "For [10,13,12,14,15], index 3 jumps oddly to 15 and index 4 is already the end, so only starts 3 and 4 are good: the answer is 2.",
    },
};

export default module;
