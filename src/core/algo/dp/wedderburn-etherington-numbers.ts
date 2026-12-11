/**
 * wedderburn-etherington-numbers.ts - Wedderburn-Etherington Numbers.
 *
 * W(n) counts unordered rooted binary trees with n leaves, equivalently
 * unlabeled binary trees where left and right children are not distinguished.
 * An internal node combines a multiset of two subtrees, so
 *
 *   W(1) = 1,
 *   W(n) = sum over i < n-i of W(i) * W(n-i)
 *          + (n even) W(n/2) * (W(n/2) + 1) / 2.
 *
 * The last term chooses two equal subtrees with repetition.
 *
 * Time O(n^2), space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(
    counts: number[],
    n: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (let leaves = 1; leaves <= n; leaves += 1) {
        const value = counts[leaves] ?? 0;
        bars.push({
            id: `bar-${leaves}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: states.get(leaves) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { leaves },
        });
    }
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.max(1, Math.min(20, Math.floor(task.n)))
            : 10;

    const counts = new Array<number>(n + 1).fill(0);
    counts[1] = 1;
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(counts, n, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map([[1, "comparing"]]), "One leaf gives one tree: T(1) = 1.", { n });

    for (let m = 2; m <= n; m += 1) {
        yield frame(
            1,
            new Map([[m - 1, "sorted"]]),
            `Count unordered binary trees with ${m} leaves.`,
            {
                n,
                leaves: m,
            },
        );
        let total = 0;
        yield frame(2, new Map(), `Start total = 0 for ${m} leaves.`, { n, leaves: m, total });
        for (let i = 1; i <= Math.floor((m - 1) / 2); i += 1) {
            const j = m - i;
            yield frame(
                3,
                new Map([
                    [i, "comparing"],
                    [j, "comparing"],
                ]),
                `Pair a ${i}-leaf tree with a ${j}-leaf tree.`,
                { n, leaves: m, i },
            );
            const product = (counts[i] ?? 0) * (counts[j] ?? 0);
            total += product;
            yield frame(
                4,
                new Map([
                    [i, "active"],
                    [j, "active"],
                ]),
                `Add ${counts[i]} * ${counts[j]} = ${product}; total = ${total}.`,
                { n, leaves: m, i, total },
            );
        }
        if (m % 2 === 0) {
            const half = m / 2;
            const extra = ((counts[half] ?? 0) * ((counts[half] ?? 0) + 1)) / 2;
            total += extra;
            yield frame(
                5,
                new Map([[half, "active"]]),
                `Equal halves: choose two ${half}-leaf trees with repetition, ${extra} ways; total = ${total}.`,
                { n, leaves: m, total },
            );
        }
        counts[m] = total;
        yield frame(6, new Map([[m, "sorted"]]), `T(${m}) = ${total} unordered binary trees.`, {
            n,
            leaves: m,
            value: total,
        });
    }

    yield frame(7, new Map([[n, "sorted"]]), `Done: T(${n}) = ${counts[n]}.`, {
        n,
        value: counts[n] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "wedderburn-etherington-numbers",
    name: "Wedderburn-Etherington Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "set T[1] <- 1",
        "for n from 2 to target",
        "  total <- 0",
        "  for i from 1 to floor((n-1)/2)",
        "    total <- total + T[i] * T[n-i]",
        "  if n is even: total <- total + T[n/2] * (T[n/2] + 1) / 2",
        "  T[n] <- total",
        "report T[target] as the number of unordered binary trees with target leaves",
    ],
    education: {
        intuition:
            "An unordered binary tree is a multiset of two subtrees. When the subtree leaf counts differ, the two parts are distinguishable by size and the counts multiply. When they are equal, swapping the parts changes nothing, so the number of multisets of size two from W(n/2) types is W(n/2)*(W(n/2)+1)/2. Summing over every split of the leaves gives the recurrence.",
        invariants: [
            "T[i] is final for every i < n before T[n] is computed.",
            "Every split i + (n-i) with i <= n-i is visited exactly once.",
            "The equal-split correction is applied only when n is even.",
        ],
        correctness:
            "Every unordered binary tree with n > 1 leaves has a unique unordered pair of subtrees whose leaf counts sum to n. If the counts differ, the pair is counted once by the product term for i < n-i. If they are equal, unordered pairs with repetition from T(n/2) types number T(n/2)*(T(n/2)+1)/2. These cases partition all trees, so the recurrence is exact by induction on n.",
        complexityRationale:
            "For each n the loop runs about n/2 times, so the total work is O(n^2). Only the array of counts is kept, which is O(n) space.",
        uses: [
            "Counting constitutional isomers of alkanes and other chemical trees",
            "Enumerating unlabeled phylogenetic tree shapes",
            "Combinatorial studies of unordered recursive structures",
        ],
        references: [
            "OEIS A001190, Wedderburn-Etherington numbers",
            "Wedderburn, The functional equation g(x^2) = 2g(x) - g(x)^2, 1922",
            "Etherington, Non-associate powers and a functional equation, 1937",
        ],
        workedExample:
            "For n = 6: split 1+5 gives 1*3 = 3, split 2+4 gives 1*2 = 2, and the equal split 3+3 gives 1*(1+1)/2 = 1. The total is 6 unordered binary trees with six leaves.",
    },
};

export default module;
