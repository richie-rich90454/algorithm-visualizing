/**
 * optimal-decision-tree-dp.ts - Optimal Decision Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Items have a label and several binary features. A decision tree tests one
 * feature per internal node and sends each item left or right. The exact DP
 * over subsets of items is:
 *
 *   cost(S) = 0                                        if S is pure
 *   cost(S) = min over feature f of
 *             1 + (|S0|/|S|) cost(S0) + (|S1|/|S|) cost(S1)
 *
 * where S0 and S1 are the parts of S that answer no and yes to f. The result
 * is the minimum expected number of tests for a uniformly drawn item.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * F * n)
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns are items and rows show the id, label, and feature values.
 *   - Items in the subset being solved are PURPLE (active).
 *   - Items going to the no branch are BLUE (highlight) and items going to the
 *     yes branch are YELLOW (comparing).
 *   - Pure subsets and the final answer turn GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A subset is pure exactly when all of its labels agree.
 *   - Every feature split is a partition of the subset, so the recurrence
 *     covers all possible trees.
 *   - Memoizing each subset makes the exponential search polynomial in 2^n.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Item {
    id: string;
    label: number;
    features: number[];
}

interface DecisionTreeInput {
    items: Item[];
}

const DEFAULT_ITEMS: Item[] = [
    { id: "i0", label: 1, features: [1, 0, 1] },
    { id: "i1", label: 1, features: [1, 1, 0] },
    { id: "i2", label: 0, features: [1, 0, 0] },
    { id: "i3", label: 0, features: [0, 1, 1] },
    { id: "i4", label: 1, features: [0, 0, 1] },
    { id: "i5", label: 0, features: [0, 1, 0] },
];

function members(mask: number, n: number): number[] {
    const list: number[] = [];
    for (let index = 0; index < n; index += 1) {
        if (((mask >> index) & 1) === 1) list.push(index);
    }
    return list;
}

function makeCells(
    items: Item[],
    featureCount: number,
    itemStates: Map<number, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const rows = 2 + featureCount;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < items.length; col += 1) {
            const item = items[col];
            if (!item) continue;
            const label =
                row === 0
                    ? item.id
                    : row === 1
                      ? `y=${item.label}`
                      : `f${row - 2}=${item.features[row - 2] ?? 0}`;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: row === 0 ? col : row === 1 ? item.label : (item.features[row - 2] ?? 0),
                state: itemStates.get(col) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The optimal decision tree generator.
 *
 * @param input `{ items }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<DecisionTreeInput> | null) ?? {};
    const items = task.items ?? DEFAULT_ITEMS;
    const n = items.length;
    const featureCount = items[0]?.features.length ?? 0;

    const memo = new Map<number, number>();
    const choice = new Map<number, number>();
    let step = 0;

    const size = (mask: number): number => members(mask, n).length;

    const isPure = (mask: number): boolean => {
        const list = members(mask, n);
        const first = items[list[0] ?? 0]?.label;
        return list.every((index) => items[index]?.label === first);
    };

    const split = (mask: number, feature: number): [number, number] => {
        let no = 0;
        let yes = 0;
        for (const index of members(mask, n)) {
            if ((items[index]?.features[feature] ?? 0) === 1) yes |= 1 << index;
            else no |= 1 << index;
        }
        return [no, yes];
    };

    const frame = (
        line: number,
        itemStates: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(items, featureCount, itemStates),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map(),
        `${n} items, ${featureCount} binary features. Find the cheapest decision tree.`,
        { items: n, features: featureCount },
    );

    const solve = function* (mask: number): Generator<VisualFrame, void, unknown> {
        const cached = memo.get(mask);
        const list = members(mask, n);
        yield frame(
            1,
            new Map(list.map((index) => [index, "active"] as [number, EntityState])),
            `Solve the subset {${list.map((index) => items[index]?.id ?? index).join(", ")}} of size ${list.length}.`,
            { subset: list.length },
        );
        if (cached !== undefined) return;

        if (isPure(mask)) {
            memo.set(mask, 0);
            yield frame(
                2,
                new Map(list.map((index) => [index, "sorted"] as [number, EntityState])),
                "All labels agree, so this is a pure leaf with cost 0.",
                { cost: 0 },
            );
            return;
        }

        let best = Number.POSITIVE_INFINITY;
        for (let feature = 0; feature < featureCount; feature += 1) {
            const [no, yes] = split(mask, feature);
            if (no === 0 || yes === 0) continue;

            yield frame(
                3,
                new Map([
                    ...members(no, n).map((index) => [index, "highlight"] as [number, EntityState]),
                    ...members(yes, n).map(
                        (index) => [index, "comparing"] as [number, EntityState],
                    ),
                ]),
                `Test f${feature}: ${size(no)} items go left and ${size(yes)} go right.`,
                { feature, left: size(no), right: size(yes) },
            );

            yield* solve(no);
            yield* solve(yes);
            const costNo = memo.get(no) ?? Number.POSITIVE_INFINITY;
            const costYes = memo.get(yes) ?? Number.POSITIVE_INFINITY;
            if (!Number.isFinite(costNo) || !Number.isFinite(costYes)) continue;

            const candidate =
                1 + (size(no) / size(mask)) * costNo + (size(yes) / size(mask)) * costYes;
            yield frame(
                4,
                new Map(list.map((index) => [index, "comparing"] as [number, EntityState])),
                `Candidate with f${feature}: 1 + ${size(no)}/${size(mask)} * ${costNo} + ${size(yes)}/${size(mask)} * ${costYes} = ${candidate.toFixed(3)}.`,
                { feature, candidate },
            );

            if (candidate < best) {
                best = candidate;
                choice.set(mask, feature);
                yield frame(
                    4,
                    new Map(list.map((index) => [index, "sorted"] as [number, EntityState])),
                    `New best for this subset: ${candidate.toFixed(3)}.`,
                    { feature, best },
                );
            }
        }

        memo.set(mask, best);
        yield frame(
            4,
            new Map(
                list.map(
                    (index) =>
                        [index, best < Number.POSITIVE_INFINITY ? "sorted" : "error"] as [
                            number,
                            EntityState,
                        ],
                ),
            ),
            Number.isFinite(best)
                ? `Subset cost is ${best.toFixed(3)}; store it for reuse.`
                : "No feature separates this subset, so its cost stays infinite.",
            { cost: Number.isFinite(best) ? best : -1 },
        );
    };

    const full = (1 << n) - 1;
    yield* solve(full);

    const answer = memo.get(full) ?? Number.POSITIVE_INFINITY;
    yield frame(
        5,
        new Map(
            Array.from({ length: n }, (_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Minimum expected tests = ${answer.toFixed(3)}.`,
        { answer: Number.isFinite(answer) ? answer : -1 },
    );
    yield frame(
        6,
        new Map(
            Array.from({ length: n }, (_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: the optimal tree needs ${answer.toFixed(3)} tests on average.`,
        { answer: Number.isFinite(answer) ? answer : -1, rootFeature: choice.get(full) ?? -1 },
    );
}

/** The optimal decision tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "optimal-decision-tree-dp",
    name: "Optimal Decision Tree",
    category: "dynamic-programming",
    complexity: { time: "O(2^n * F * n)", space: "O(2^n)" },
    defaultInput: { items: DEFAULT_ITEMS },
    visualType: "grid",
    run,
    pseudocode: [
        "memo[S] <- infinity for every subset S",
        "solve(S):",
        "  if all labels in S agree: return 0",
        "  for each feature f that splits S into S0 and S1:",
        "    candidate <- 1 + (|S0|/|S|) * solve(S0) + (|S1|/|S|) * solve(S1); memo[S] <- min(memo[S], candidate); return memo[S]",
        "answer <- solve(all items)",
        "done: answer is the minimum expected number of tests",
    ],
    education: {
        intuition:
            "A decision tree is a sequence of yes/no questions. Once a feature is chosen, the two branches are independent subproblems on smaller subsets, so the cheapest tree for a subset is one test plus the weighted cost of its two parts. Trying every feature and memoizing each subset explores all trees without repeating work.",
        invariants: [
            "memo[S] is the minimum expected tests for the items in S, or infinity if they cannot be separated.",
            "Every recursive call handles a strict subset of its caller.",
            "A pure subset is a leaf and contributes zero further tests.",
        ],
        correctness:
            "Every decision tree for S starts with some feature f, and its cost is one plus the size-weighted costs of the trees for S0 and S1. The DP minimizes over exactly that set of choices and, by induction on |S|, each child value is already optimal. Hence the root value is the best possible tree.",
        complexityRationale:
            "There are at most 2^n subsets, and each examines F features while scanning at most n items, giving O(2^n * F * n) time. One memo entry per subset gives O(2^n) space.",
        uses: [
            "Cost-sensitive classification with expensive tests",
            "Medical diagnosis where each test has a cost",
            "Fault isolation and troubleshooting guides",
        ],
        references: [
            "Hyafil and Rivest, Constructing optimal binary decision trees is NP-complete (1976)",
            "Nijssen and Fromont, Mining optimal decision trees from itemset lattices (2007)",
            "Breiman et al., Classification and Regression Trees (1984)",
        ],
        workedExample:
            "With the six sample items and three features, no single feature separates the labels. The best tree tests f1 first; each side is then separated by one more test, so every item is classified in exactly two tests and the expected cost is 2.",
    },
};

export default module;
