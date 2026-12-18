/**
 * q-digest.ts – Q-Digest Quantile Sketch
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A q-digest summarizes a stream of integers drawn from [0, sigma) using a
 * binary value tree. Every inserted value increments its leaf. Compression
 * then walks the tree bottom-up and moves a node's count into its parent when
 * the node, its parent, and its sibling together hold at most n/k items. The
 * result keeps only O(k log sigma) nonzero nodes while guaranteeing that each
 * node holds at most n/k items. A rank query sums the counts of nodes whose
 * whole value range lies below x, and a quantile query inverts that estimate.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert:   O(log sigma) amortized compression
 *   Query:    O(sigma) for a rank scan, O(sigma log sigma) for a quantile
 *   Space:    O(k log sigma) nonzero nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each CELL is one value-tree node labeled "range:count".
 *   - The touched node is YELLOW (comparing); nodes holding counts are GREEN.
 *   - Rows are tree depths, columns are positions within a depth.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sum of all counts always equals the number of inserted values.
 *   - No node holds more than n/k items after compression.
 *   - The estimated rank is within (log sigma + 1)·(n/k) of the true rank.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface QDigestTask {
    values?: number[];
    sigma?: number;
    k?: number;
    quantile?: number;
}

/**
 * The q-digest generator.
 *
 * @param input `{ values, sigma, k, quantile }` – stream, universe size,
 *        accuracy parameter, and the quantile to estimate.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QDigestTask | null) ?? {};
    const values = (Array.isArray(task.values) ? task.values : [1, 2, 2, 3, 5, 6, 7]).map((value) =>
        Math.max(0, Math.floor(value)),
    );
    const sigma = 2 ** Math.ceil(Math.log2(Math.max(2, Math.floor(task.sigma ?? 8))));
    const k = Math.max(1, Math.floor(task.k ?? 2));
    const quantile = Math.min(0.999, Math.max(0.001, task.quantile ?? 0.5));

    const counts = new Array<number>(2 * sigma).fill(0);
    let total = 0;
    let step = 0;

    const depthOf = (index: number): number => Math.floor(Math.log2(index));
    const rangeOf = (index: number): [number, number] => {
        const depth = depthOf(index);
        const span = sigma >> depth;
        const offset = index - (1 << depth);
        return [offset * span, offset * span + span];
    };
    const threshold = (): number => Math.floor(total / k);

    const snap = (touched: Set<number>, message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let index = 1; index < 2 * sigma; index += 1) {
            const [lo, hi] = rangeOf(index);
            const count = counts[index] ?? 0;
            const state: EntityState = touched.has(index)
                ? "comparing"
                : count > 0
                  ? "sorted"
                  : "unvisited";
            entities.push({
                id: `qd-${index}`,
                type: "cell" as const,
                label: `${lo}-${hi - 1}:${count}`,
                value: count,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: depthOf(index),
                    col: index - (1 << depthOf(index)),
                    lo,
                    hi,
                    count,
                },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { total, threshold: threshold() },
        };
        step += 1;
        return frame;
    };

    yield snap(
        new Set([1]),
        `Q-Digest over [0, ${sigma}) with k = ${k} – the binary value tree starts empty.`,
        0,
    );

    for (const value of values) {
        const clamped = Math.min(sigma - 1, value);
        const leaf = sigma + clamped;
        counts[leaf] = (counts[leaf] ?? 0) + 1;
        total += 1;
        yield snap(
            new Set([leaf]),
            `Insert ${clamped} into leaf [${clamped}, ${clamped}] – count is now ${counts[leaf]}.`,
            1,
        );

        let pass = 0;
        let changed = true;
        while (changed) {
            changed = false;
            yield snap(
                new Set([1]),
                `Compression pass ${pass} at threshold n/k = ${threshold()} – check nodes bottom-up.`,
                2,
            );
            for (let index = 2 * sigma - 1; index >= 2; index -= 1) {
                const count = counts[index] ?? 0;
                if (count === 0) {
                    continue;
                }
                const parent = index >> 1;
                const sibling = index ^ 1;
                const parentCount = counts[parent] ?? 0;
                const siblingCount = counts[sibling] ?? 0;
                if (count + parentCount + siblingCount <= threshold()) {
                    counts[parent] = parentCount + count;
                    counts[index] = 0;
                    changed = true;
                    yield snap(
                        new Set([index, parent]),
                        `Move ${count} from [${rangeOf(index)[0]}, ${rangeOf(index)[1] - 1}] into its parent – the parent now holds ${counts[parent]}.`,
                        3,
                    );
                }
            }
            pass += 1;
        }
    }

    const rankEstimate = (x: number): number => {
        let rank = 0;
        for (let index = 1; index < 2 * sigma; index += 1) {
            const count = counts[index] ?? 0;
            if (count === 0) {
                continue;
            }
            const [, hi] = rangeOf(index);
            if (hi - 1 <= x) {
                rank += count;
            }
        }
        return rank;
    };

    const target = quantile * total;
    let estimate = sigma - 1;
    for (let x = 0; x < sigma; x += 1) {
        if (rankEstimate(x) >= target) {
            estimate = x;
            break;
        }
    }

    const exactSorted = [...values]
        .map((value) => Math.min(sigma - 1, value))
        .sort((a, b) => a - b);
    const exact =
        exactSorted[
            Math.min(exactSorted.length - 1, Math.floor(quantile * Math.max(1, exactSorted.length)))
        ] ?? 0;

    yield snap(
        new Set([1]),
        `Rank estimate at x = ${estimate} is ${rankEstimate(estimate)} (target ${target.toFixed(2)}) – sum nodes whose maximum value ≤ x.`,
        4,
    );
    yield snap(
        new Set([sigma + estimate]),
        `Quantile ${quantile} is the smallest x whose estimated rank reaches q·n: x = ${estimate} (exact value ${exact}).`,
        5,
    );
    yield snap(
        new Set(),
        `Done: ${values.length} values summarized by ${counts.filter((count) => count > 0).length} nonzero nodes; error bound is (log sigma + 1)·n/k = ${(((Math.log2(sigma) + 1) * total) / k).toFixed(2)}.`,
        6,
    );
}

/** The q-digest module, registered with the engine. */
const module: AlgorithmModule = {
    id: "q-digest",
    name: "Q-Digest",
    category: "data-structures",
    complexity: { time: "O(log sigma) insert", space: "O(k log sigma)" },
    defaultInput: { values: [1, 2, 2, 3, 5, 6, 7], sigma: 8, k: 2, quantile: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "build a binary value tree over [0, sigma) with zero counts",
        "insert each stream value into its leaf and increment the count",
        "compress in post-order while count(v)+count(parent)+count(sibling) ≤ n/k",
        "move v's count into its parent to restore the q-digest invariant",
        "estimate rank(x) by summing counts of nodes whose maximum value ≤ x",
        "answer a quantile with the smallest x whose estimated rank reaches q·n",
        "done: the digest reports an approximate quantile within the error bound",
    ],
    education: {
        intuition:
            "Most of a stream's mass can live a few levels above the leaves. Q-digest exploits that: it keeps exact counts near the top of a binary value tree and merges sparse siblings upward, so the total stored state depends on the accuracy parameter k rather than the stream length.",
        invariants: [
            "The sum of all node counts equals the number of inserted values.",
            "After compression every node holds at most n/k items.",
            "For every non-root node, count(v) + count(parent) + count(sibling) exceeds n/k.",
        ],
        correctness:
            "Insertion puts each value in the unique leaf for that value, so counts start exact. Moving a node's count to its parent preserves the total and only widens the value range that the count represents. A rank estimate that sums nodes entirely below x underestimates only by the mass sitting in nodes that straddle x; there is at most one straddling node per level and each holds at most n/k, giving the error bound. Choosing the smallest x that reaches the target rank therefore estimates the quantile within that same bound.",
        complexityRationale:
            "A value touches one leaf and compression moves counts upward, each move reducing the total weighted depth, so the amortized cost per insert is O(log sigma). The compression invariant leaves O(k log sigma) nonzero nodes. A rank scan visits every node, O(sigma), and a quantile binary search multiplies that by O(log sigma).",
        uses: [
            "Approximate quantiles and histograms in sensor streams",
            "Distributed aggregation where per-node digests merge",
            "Monitoring latency or size distributions with bounded memory",
        ],
        references: [
            "Shrivastava, Buragohain, Agrawal, and Suri, Medians and Beyond: New Aggregation Techniques for Sensor Networks, SenSys 2004",
            "Cormode, Korn, Muthukrishnan, and Srivastava, Effective Computation of Biased Quantiles over Data Streams, ICDE 2005",
        ],
        workedExample:
            "With sigma = 8, k = 2, and values 1, 2, 2, 3, 5, 6, 7, the threshold is 3. Leaves 2 holds two items and is kept; a leaf whose count plus its parent and sibling is at most 3 is merged upward. Summing the nodes fully below x = 4 gives an estimate of the rank within a few items, and the median query returns the smallest x reaching half the total.",
    },
};

export default module;
