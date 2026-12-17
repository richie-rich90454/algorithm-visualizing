/**
 * eclat.ts – Eclat Frequent Itemset Mining
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Eclat mines frequent itemsets from a transaction database without generating
 * candidates. It first inverts the database: for every item it stores the set of
 * transaction ids that contain it (its *tidset*). Frequent itemsets are then
 * grown depth-first: extending a prefix by one item is just intersecting the
 * prefix tidset with that item's tidset, and the size of the result is the
 * support of the new itemset. Intersections only shrink, so as soon as one
 * falls below the minimum support the whole subtree is pruned.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(number of frequent itemsets × average tidset size)
 *   Space: O(items × transactions) for the tidsets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current prefix tidset is PINK (highlight).
 *   - The candidate item tidset is YELLOW (comparing).
 *   - The intersection is RED (active); emitted itemsets turn GREEN (sorted).
 *   - Pruned candidates turn GREY-RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Depth-first: it finishes one prefix before moving to the next.
 *   - Support is anti-monotone, which is what makes the pruning correct.
 *   - Vertical tidsets replace repeated database scans with set intersections.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the transaction grid.
 *
 * @param transactions One row per transaction, listing its item ids.
 * @param items The sorted distinct item ids, one column each.
 * @param states Optional "row,col" → state overrides.
 */
function makeCells(
    transactions: number[][],
    items: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < transactions.length; row += 1) {
        const present = new Set(transactions[row]);
        for (let col = 0; col < items.length; col += 1) {
            const item = items[col] as number;
            const has = present.has(item);
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: has ? String(item) : "·",
                value: has ? 1 : 0,
                state: states.get(`${row},${col}`) ?? (has ? "idle" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, item },
            });
        }
    }
    return cells;
}

/**
 * The Eclat generator.
 *
 * @param input `{ transactions, minSupport }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { transactions?: number[][]; minSupport?: number } | null) ?? {};
    const transactions = Array.isArray(task.transactions)
        ? (task.transactions as number[][]).map((row) => [...row])
        : [
              [1, 2, 3],
              [1, 2],
              [1, 3],
              [2, 3],
              [1, 2, 3],
          ];
    const minSupport =
        typeof task.minSupport === "number" && task.minSupport > 0
            ? Math.floor(task.minSupport)
            : 3;

    const items = [...new Set(transactions.flat())].sort((a, b) => a - b);
    const itemCount = items.length;

    // Vertical database: item → set of transaction ids containing it.
    const tidsets = new Map<number, Set<number>>();
    for (const item of items) {
        const set = new Set<number>();
        transactions.forEach((row, index) => {
            if (row.includes(item)) {
                set.add(index);
            }
        });
        tidsets.set(item, set);
    }

    let step = 0;
    const emitted: string[] = [];
    const formatSet = (values: number[]): string => `{${values.join(",")}}`;

    const frame = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | string[]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(transactions, items, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { frequentCount: emitted.length, ...meta },
    });

    // Frame 0: the raw database.
    yield frame(
        new Map(),
        `Transaction database with ${transactions.length} rows over ${itemCount} items; minimum support is ${minSupport}.`,
        0,
        { items: itemCount, minSupport },
    );
    step += 1;

    // Line 1: invert the database and drop infrequent items.
    const invertStates = new Map<string, EntityState>();
    for (let col = 0; col < itemCount; col += 1) {
        const item = items[col] as number;
        const support = tidsets.get(item)?.size ?? 0;
        for (const row of tidsets.get(item) ?? []) {
            invertStates.set(`${row},${col}`, support >= minSupport ? "highlight" : "error");
        }
    }
    const supports = items.map((item) => `${item}:${tidsets.get(item)?.size ?? 0}`).join(", ");
    const kept = items.filter((item) => (tidsets.get(item)?.size ?? 0) >= minSupport).length;
    yield frame(
        invertStates,
        `Vertical tidsets built (${supports}); ${kept} of ${itemCount} items meet support ${minSupport}.`,
        1,
        { items: itemCount, minSupport, frequentItems: kept },
    );
    step += 1;

    // Depth-first growth of frequent itemsets.
    function* grow(
        prefix: number[],
        prefixTidset: Set<number>,
        start: number,
    ): Generator<VisualFrame, void, unknown> {
        const lastColumn = items.indexOf(prefix[prefix.length - 1] as number);
        for (let col = start; col < itemCount; col += 1) {
            const item = items[col] as number;
            const itemTidset = tidsets.get(item) ?? new Set<number>();
            const intersection = new Set<number>(
                [...prefixTidset].filter((row) => itemTidset.has(row)),
            );

            // Line 3: intersect the prefix tidset with the item tidset.
            const interStates = new Map<string, EntityState>();
            for (const row of prefixTidset) {
                interStates.set(`${row},${lastColumn}`, "highlight");
            }
            for (const row of itemTidset) {
                interStates.set(`${row},${col}`, "comparing");
            }
            for (const row of intersection) {
                interStates.set(`${row},${col}`, "active");
            }
            yield frame(
                interStates,
                `Intersecting ${formatSet(prefix)} (support ${prefixTidset.size}) with ${item} (support ${itemTidset.size}) gives support ${intersection.size}.`,
                3,
                {
                    prefix: formatSet(prefix),
                    candidate: item,
                    support: intersection.size,
                },
            );
            step += 1;

            if (intersection.size >= minSupport) {
                // Line 4: the extended itemset is frequent.
                const next = [...prefix, item];
                emitted.push(next.join(","));
                const emitStates = new Map<string, EntityState>();
                for (const row of intersection) {
                    emitStates.set(`${row},${col}`, "sorted");
                }
                yield frame(
                    emitStates,
                    `Emitting ${formatSet(next)} with support ${intersection.size}.`,
                    4,
                    { prefix: formatSet(next), support: intersection.size },
                );
                step += 1;

                // Recurse on the new prefix.
                yield* grow(next, intersection, col + 1);
            } else {
                // Line 5: no superset can be frequent once support drops.
                const pruneStates = new Map<string, EntityState>();
                for (const row of itemTidset) {
                    pruneStates.set(`${row},${col}`, "error");
                }
                yield frame(
                    pruneStates,
                    `Pruning ${item} under ${formatSet(prefix)}: support ${intersection.size} < ${minSupport}.`,
                    5,
                    {
                        prefix: formatSet(prefix),
                        candidate: item,
                        support: intersection.size,
                    },
                );
                step += 1;
            }
        }
    }

    // Line 2: each frequent singleton starts a depth-first branch.
    for (let col = 0; col < itemCount; col += 1) {
        const item = items[col] as number;
        const tidset = tidsets.get(item) ?? new Set<number>();
        if (tidset.size < minSupport) {
            continue;
        }
        emitted.push(String(item));
        const states = new Map<string, EntityState>();
        for (const row of tidset) {
            states.set(`${row},${col}`, "sorted");
        }
        yield frame(
            states,
            `Emitting singleton ${formatSet([item])} with support ${tidset.size}.`,
            2,
            {
                prefix: formatSet([item]),
                support: tidset.size,
            },
        );
        step += 1;
        yield* grow([item], tidset, col + 1);
    }

    // Line 6: all frequent itemsets have been reported.
    yield frame(
        new Map(),
        `Done: ${emitted.length} frequent itemsets found at support ${minSupport}.`,
        6,
        { minSupport, itemsets: [...emitted] },
    );
}

/** The Eclat module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Store, for each item, the list of transactions that contain it. A set of items is frequent exactly when the intersection of their transaction lists is large enough, so grow sets by intersecting lists and stop as soon as an intersection gets too small.",
        invariants: [
            "The tidset of a prefix is the intersection of the tidsets of all items in it.",
            "Support can only decrease when an item is added, so a pruned prefix has no frequent superset.",
        ],
        correctness:
            "Every frequent itemset has a unique ordered prefix path in the depth-first tree, and it is emitted when its last item is intersected in. Anti-monotonicity guarantees that no frequent itemset is pruned, because its support is at most the support of every prefix, which already met the threshold.",
        complexityRationale:
            "Building the tidsets costs one database scan. Each visited node intersects two sets whose total size is bounded by the transactions containing the prefix, so the work is proportional to the number of frequent itemsets times the average tidset size. Storing every tidset takes O(items × transactions) space.",
        uses: [
            "Market-basket analysis and recommendation rules",
            "Mining correlated features before classification",
            "Finding co-occurring events in logs",
        ],
        references: [
            "Zaki, Scalable Algorithms for Association Mining, IEEE TKDE 2000",
            "Han, Kamber, and Pei, Data Mining: Concepts and Techniques, Chapter 6",
        ],
        workedExample:
            "With transactions {1,2,3}, {1,2}, {1,3}, {2,3}, {1,2,3} and support 3, item 1 appears in rows 0, 1, 2, 4 and item 2 in rows 0, 1, 3, 4. Their intersection is rows 0, 1, 4, so {1,2} has support 3 and is emitted. Adding item 3 intersects with rows 0, 2, 3, 4 down to rows 0, 4, support 2, so {1,2,3} is pruned.",
    },
    id: "eclat",
    name: "Eclat (Frequent Itemsets)",
    category: "searching",
    complexity: { time: "O(frequent itemsets × tidset size)", space: "O(items × transactions)" },
    defaultInput: {
        transactions: [
            [1, 2, 3],
            [1, 2],
            [1, 3],
            [2, 3],
            [1, 2, 3],
        ],
        minSupport: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: scan the database once and build a tidset for every item",
        "discard items whose tidset is smaller than minSupport",
        "for each frequent item i: emit {i} and open a depth-first branch",
        "intersect the prefix tidset with each later item j's tidset",
        "if the intersection has at least minSupport rows: emit it and recurse",
        "otherwise prune j under this prefix – no superset can be frequent",
        "done: every frequent itemset has been emitted exactly once",
    ],
};

export default module;
