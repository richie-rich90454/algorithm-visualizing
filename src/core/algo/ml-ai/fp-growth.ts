/**
 * fp-growth.ts - Frequent Pattern Growth (FP-Growth)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FP-Growth mines frequent itemsets without generating candidate sets. It
 * compresses the transactions into an FP-tree: shared prefixes share one path,
 * and each node counts how many transactions passed through it. A header table
 * links every frequent item to its nodes. Mining then walks items in a fixed
 * order, builds the conditional pattern base of an item, prunes it, recurses
 * on the resulting conditional tree, and records every itemset whose support
 * reaches the threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * t) to build the tree plus the cost of mining the conditional
 *          trees, which is output-sensitive and can be exponential in the
 *          worst case
 *   Space: O(n * t) for the tree in the worst case
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every FP-tree node is drawn as a tree node labeled item:count.
 *   - Newly created nodes are highlighted while a transaction is inserted.
 *   - During mining, prefix items are highlighted, the current item is a
 *     pivot, and items in the conditional pattern base are marked visited.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface FpNode {
    id: number;
    item: string;
    count: number;
    parent: number;
    children: number[];
}

interface PathRecord {
    items: string[];
    count: number;
}

interface FpInput {
    transactions?: string[][];
    minSupport?: number;
}

// shortcut: mining stops at this many itemsets to bound frame output; raise it if a full enumeration is needed.
const MAX_ITEMSETS = 5000;

function normalizeTransactions(value: unknown): string[][] {
    if (!Array.isArray(value)) {
        return [
            ["bread", "milk"],
            ["bread", "diaper", "beer", "eggs"],
            ["milk", "diaper", "beer", "cola"],
            ["bread", "milk", "diaper", "beer"],
            ["bread", "milk", "diaper", "cola"],
            ["milk", "diaper", "beer", "cola"],
        ];
    }
    return value
        .filter((row): row is unknown[] => Array.isArray(row))
        .map((row) => {
            const seen = new Set<string>();
            for (const raw of row) {
                const item = String(raw);
                if (item.length > 0) {
                    seen.add(item);
                }
            }
            return [...seen];
        });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FpInput | null) ?? {};
    const transactions = normalizeTransactions(task.transactions);
    const rawSupport = Number(task.minSupport ?? 2);
    const minSupport = Math.max(1, Math.floor(Number.isFinite(rawSupport) ? rawSupport : 2));

    const nodes: FpNode[] = [{ id: 0, item: "null", count: 0, parent: -1, children: [] }];
    const header = new Map<string, number[]>();
    const itemsets: string[] = [];
    const itemsetSupports: number[] = [];
    let step = 0;

    const snapshot = (options: {
        currentItem?: string;
        prefix?: string[];
        baseItems?: Set<string>;
        newNodes?: Set<number>;
        final?: boolean;
    }): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const prefix = new Set(options.prefix ?? []);
        const entities: VisualEntity[] = nodes.map((node) => {
            let state: EntityState = "idle";
            if (options.final) {
                state = "sorted";
            } else if (options.currentItem === node.item) {
                state = "pivot";
            } else if (prefix.has(node.item)) {
                state = "highlight";
            } else if (options.baseItems?.has(node.item)) {
                state = "visited";
            } else if (options.newNodes?.has(node.id)) {
                state = "comparing";
            }
            return {
                id: `fpn-${node.id}`,
                type: "node",
                label: node.id === 0 ? "null" : `${node.item}:${node.count}`,
                value: node.count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    nodeId: node.id,
                    item: node.item,
                    count: node.count,
                    parentId: node.parent >= 0 ? `fpn-${node.parent}` : "",
                    role: node.id === 0 ? "root" : "item",
                },
            };
        });
        const edges: VisualEdge[] = nodes
            .filter((node) => node.parent >= 0)
            .map((node) => ({
                id: `fpe-${node.parent}-${node.id}`,
                sourceId: `fpn-${node.parent}`,
                targetId: `fpn-${node.id}`,
                label: "",
                state: "visited",
                directed: true,
            }));
        return { entities, edges };
    };

    const headerItems = (): string[] => [...header.keys()];

    const emit = (
        line: number,
        description: string,
        options: {
            currentItem?: string;
            prefix?: string[];
            baseItems?: Set<string>;
            newNodes?: Set<number>;
            final?: boolean;
            extra?: Record<string, unknown>;
        } = {},
    ): VisualFrame => {
        const drawing = snapshot(options);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: drawing.entities,
            edges: drawing.edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                transactions: transactions.length,
                minSupport,
                treeNodes: nodes.length,
                headerItems: headerItems(),
                headerCounts: headerItems().map((item) => header.get(item)?.length ?? 0),
                prefix: options.prefix ?? [],
                currentItem: options.currentItem ?? "",
                itemsets: [...itemsets],
                itemsetSupports: [...itemsetSupports],
                ...(options.extra ?? {}),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `FP-Growth on ${transactions.length} transactions with minimum support ${minSupport}.`,
        {
            extra: { itemUniverse: [...new Set(transactions.flat())].sort() },
        },
    );

    const counts = new Map<string, number>();
    for (const transaction of transactions) {
        for (const item of transaction) {
            counts.set(item, (counts.get(item) ?? 0) + 1);
        }
    }
    yield emit(1, `Scanned the transactions and counted ${counts.size} distinct items.`, {
        extra: { itemCounts: [...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)) },
    });

    const frequent = [...counts.entries()]
        .filter(([, count]) => count >= minSupport)
        .map(([item]) => item);
    const insertionOrder = [...frequent].sort((a, b) => {
        const diff = (counts.get(b) ?? 0) - (counts.get(a) ?? 0);
        return diff !== 0 ? diff : a < b ? -1 : a > b ? 1 : 0;
    });
    const orderRank = new Map<string, number>(insertionOrder.map((item, index) => [item, index]));
    yield emit(
        2,
        `Kept ${frequent.length} frequent items and ordered them by descending support.`,
        {
            extra: { frequentItems: insertionOrder },
        },
    );

    for (let t = 0; t < transactions.length; t += 1) {
        const ordered = transactions[t]!.filter((item) => frequent.includes(item)).sort(
            (a, b) => (orderRank.get(a) ?? 0) - (orderRank.get(b) ?? 0),
        );
        const created = new Set<number>();
        let cursor = 0;
        for (const item of ordered) {
            const existing = nodes[cursor]!.children.find(
                (childId) => nodes[childId]!.item === item,
            );
            if (existing !== undefined) {
                nodes[existing]!.count += 1;
                cursor = existing;
            } else {
                const id = nodes.length;
                nodes.push({ id, item, count: 1, parent: cursor, children: [] });
                nodes[cursor]!.children.push(id);
                const list = header.get(item) ?? [];
                list.push(id);
                header.set(item, list);
                created.add(id);
                cursor = id;
            }
        }
        yield emit(
            3,
            ordered.length > 0
                ? `Inserted transaction ${t + 1} (${ordered.join(", ")}); ${created.size} new nodes share the existing prefixes.`
                : `Transaction ${t + 1} has no frequent items, so it is skipped.`,
            { newNodes: created, extra: { transactionIndex: t } },
        );
    }

    // The initial conditional base is every transaction path in insertion order.
    const initialPaths: PathRecord[] = transactions
        .map((transaction) =>
            transaction
                .filter((item) => frequent.includes(item))
                .sort((a, b) => (orderRank.get(a) ?? 0) - (orderRank.get(b) ?? 0)),
        )
        .filter((items) => items.length > 0)
        .map((items) => ({ items, count: 1 }));

    function* mine(prefix: string[], base: PathRecord[]): Generator<VisualFrame, void, unknown> {
        const baseCounts = new Map<string, number>();
        for (const path of base) {
            for (const item of path.items) {
                baseCounts.set(item, (baseCounts.get(item) ?? 0) + path.count);
            }
        }
        const candidates = [...baseCounts.keys()].sort(
            (a, b) => (orderRank.get(a) ?? 0) - (orderRank.get(b) ?? 0),
        );

        for (const item of candidates) {
            if (itemsets.length >= MAX_ITEMSETS) return;
            const support = baseCounts.get(item) ?? 0;
            const rawBase = base
                .filter((path) => path.items.includes(item))
                .map((path) => ({
                    items: path.items.slice(0, path.items.indexOf(item)),
                    count: path.count,
                }));
            const baseItems = new Set(rawBase.flatMap((path) => path.items));

            yield emit(
                4,
                `Collect the conditional pattern base of ${item}: ${rawBase.length} prefix paths, support ${support}.`,
                {
                    prefix,
                    currentItem: item,
                    baseItems,
                    extra: {
                        conditionalBase: rawBase.map(
                            (path) => `${path.items.join("+") || "(root)"}:${path.count}`,
                        ),
                    },
                },
            );

            const conditionalCounts = new Map<string, number>();
            for (const path of rawBase) {
                for (const ancestor of path.items) {
                    conditionalCounts.set(
                        ancestor,
                        (conditionalCounts.get(ancestor) ?? 0) + path.count,
                    );
                }
            }
            const surviving = rawBase
                .map((path) => ({
                    items: path.items.filter(
                        (ancestor) => (conditionalCounts.get(ancestor) ?? 0) >= minSupport,
                    ),
                    count: path.count,
                }))
                .filter((path) => path.items.length > 0);
            const survivingCounts = new Map<string, number>();
            for (const path of surviving) {
                for (const ancestor of path.items) {
                    survivingCounts.set(
                        ancestor,
                        (survivingCounts.get(ancestor) ?? 0) + path.count,
                    );
                }
            }
            const survivingItems = [...survivingCounts.entries()].sort(
                (a, b) => (orderRank.get(a[0]) ?? 0) - (orderRank.get(b[0]) ?? 0),
            );

            yield emit(
                5,
                `Prune the base of ${item}: discard ancestors below ${minSupport} occurrences.`,
                {
                    prefix,
                    currentItem: item,
                    baseItems: new Set(survivingItems.map(([ancestor]) => ancestor)),
                    extra: {
                        conditionalCounts: [...conditionalCounts.entries()].sort(
                            (a, b) => (orderRank.get(a[0]) ?? 0) - (orderRank.get(b[0]) ?? 0),
                        ),
                        survivingPaths: surviving.map(
                            (path) => `${path.items.join("+") || "(root)"}:${path.count}`,
                        ),
                    },
                },
            );

            yield emit(
                6,
                `Build the conditional FP-tree of ${item}: ${survivingItems.length} items survive.`,
                {
                    prefix,
                    currentItem: item,
                    baseItems: new Set(survivingItems.map(([ancestor]) => ancestor)),
                    extra: { conditionalTree: survivingItems },
                },
            );

            const newPrefix = [...prefix, item];
            yield emit(
                7,
                `Recurse on the suffix ${newPrefix.join(", ")} to extend it with deeper items.`,
                {
                    prefix: newPrefix,
                    currentItem: item,
                    baseItems: new Set(survivingItems.map(([ancestor]) => ancestor)),
                },
            );

            itemsets.push(newPrefix.join("|"));
            itemsetSupports.push(support);
            yield emit(
                7,
                `Record frequent itemset {${newPrefix.join(", ")}} with support ${support}.`,
                {
                    prefix: newPrefix,
                    currentItem: item,
                    baseItems: new Set(survivingItems.map(([ancestor]) => ancestor)),
                },
            );

            yield* mine(newPrefix, surviving);
        }
    }

    yield* mine([], initialPaths);

    yield emit(
        8,
        `Done: found ${itemsets.length} frequent itemsets with support at least ${minSupport}.`,
        {
            final: true,
            extra: { frequentCount: itemsets.length, capped: itemsets.length >= MAX_ITEMSETS },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Store the transactions in a compressed tree where a shared prefix is stored once. Each node counts how many baskets passed through it, so the support of an item is the sum along its linked nodes. To extend an item into a larger itemset, look only at the prefixes that reached it, prune anything too rare, and repeat on that smaller tree.",
        invariants: [
            "Every root-to-node path is a set of items that co-occurred, and the node count is the number of transactions containing that prefix.",
            "The header table links each frequent item to every tree node carrying it.",
            "A conditional pattern base contains exactly the prefixes of the paths through the current item.",
            "Pruning removes an item only when its conditional support is below the threshold, so no frequent itemset is lost.",
        ],
        correctness:
            "Each transaction contributes one unit of count along its path, so a node count equals the support of its prefix. For a chosen item, the conditional pattern base collects exactly the prefixes of all transactions containing it, and the conditional tree counts co-occurrences among those prefixes. Recursing on the ancestors of an anchor can only shrink the path, so each itemset is generated exactly once, and since support shrinks as a set grows, pruning items below the threshold cannot discard a frequent superset.",
        complexityRationale:
            "Building the tree costs one pass over the transactions with at most t nodes touched per transaction, O(n * t). Mining visits each conditional tree once per generated itemset, so the time is proportional to the number of frequent patterns in the worst case, which can be exponential. The tree stores at most one node per distinct prefix, O(n * t) in the worst case.",
        uses: [
            "Market-basket analysis and product recommendation",
            "Mining co-occurring symptoms or genes from large tables",
            "Any frequent-itemset task where Apriori's candidate generation is too slow",
        ],
        references: [
            "Han, Pei, and Yin, Mining Frequent Patterns without Candidate Generation, SIGMOD 2000",
            "Borgelt, An Implementation of the FP-growth Algorithm, OSDM 2005",
        ],
        workedExample:
            "With baskets {bread, milk}, {bread, diaper, beer} and {bread, milk, diaper} the tree has one bread node with count three. The conditional base of beer is just {bread, diaper}, whose items each occur once. With minimum support two, beer cannot be extended, so the mined sets include {beer} and {bread, diaper} but not {beer, bread, diaper}.",
    },
    id: "fp-growth",
    name: "FP-Growth (Frequent Patterns)",
    category: "ml-ai",
    complexity: { time: "O(n * t) build + output-sensitive mining", space: "O(n * t)" },
    defaultInput: {
        transactions: [
            ["bread", "milk"],
            ["bread", "diaper", "beer", "eggs"],
            ["milk", "diaper", "beer", "cola"],
            ["bread", "milk", "diaper", "beer"],
            ["bread", "milk", "diaper", "cola"],
            ["milk", "diaper", "beer", "cola"],
        ],
        minSupport: 2,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "scan the transactions and count each item",
        "keep only items whose count reaches minSupport",
        "order the kept items by descending count",
        "insert every transaction's kept items into the FP-tree, sharing common prefixes",
        "for a chosen item, collect its prefix paths as the conditional pattern base",
        "sum the prefix counts and discard items below minSupport",
        "build the conditional FP-tree from the surviving paths",
        "recurse to extend the itemset and record it when its support reaches minSupport",
        "done: report every frequent itemset",
    ],
};

export default module;
