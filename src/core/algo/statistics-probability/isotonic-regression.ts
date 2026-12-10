/**
 * isotonic-regression.ts - Isotonic Regression (Pool Adjacent Violators)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Isotonic regression fits the closest nondecreasing sequence to noisy
 * observations under weighted squared error. The pool-adjacent-violators
 * algorithm scans left to right, keeping a stack of blocks whose means are
 * increasing. When a new block makes the previous mean larger, the two blocks
 * are merged into their weighted average, and the merge repeats until the
 * block means are ordered again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) with the block stack
 *   Space: O(n) for blocks and the fitted sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation shows the current block mean covering it.
 *   - The block being merged is yellow; settled blocks are green.
 *   - The final frame reports the residual sum of squares.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface IsotonicInput {
    values?: number[];
    weights?: number[];
}

interface Block {
    sum: number;
    weight: number;
    start: number;
    end: number;
}

function mean(block: Block): number {
    return block.weight === 0 ? 0 : block.sum / block.weight;
}

/** Fit a nondecreasing weighted least-squares sequence with PAVA. */
export function isotonicFit(values: number[], weights: number[]): { fitted: number[]; blocks: Block[]; rss: number } {
    const blocks: Block[] = [];
    for (let i = 0; i < values.length; i += 1) {
        const weight = weights[i] ?? 1;
        blocks.push({ sum: (values[i] ?? 0) * weight, weight, start: i, end: i });
        while (blocks.length >= 2) {
            const last = blocks[blocks.length - 1] as Block;
            const previous = blocks[blocks.length - 2] as Block;
            if (mean(previous) <= mean(last)) {
                break;
            }
            blocks.splice(blocks.length - 2, 2, {
                sum: previous.sum + last.sum,
                weight: previous.weight + last.weight,
                start: previous.start,
                end: last.end,
            });
        }
    }
    const fitted = new Array<number>(values.length).fill(0);
    for (const block of blocks) {
        for (let i = block.start; i <= block.end; i += 1) {
            fitted[i] = mean(block);
        }
    }
    const rss = values.reduce((sum, value, i) => sum + (weights[i] ?? 1) * (value - (fitted[i] ?? 0)) ** 2, 0);
    return { fitted, blocks, rss };
}

function workspace(values: number[], blocks: Block[]): number[] {
    const result = [...values];
    for (const block of blocks) {
        for (let i = block.start; i <= block.end; i += 1) {
            result[i] = mean(block);
        }
    }
    return result;
}

function makeBars(current: number[], states: EntityState[]): VisualEntity[] {
    return current.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, fitted: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IsotonicInput | null) ?? {};
    const values: number[] = Array.isArray(task.values) && task.values.length > 0 ? task.values : [3, 1, 2, 1.5, 4, 3, 5];
    const weights: number[] = values.map((_, i) =>
        Array.isArray(task.weights) && typeof task.weights[i] === "number" && (task.weights[i] as number) > 0
            ? (task.weights[i] as number)
            : 1,
    );
    const blocks: Block[] = [];
    let local = [...values];

    let step = 0;
    const emit = (description: string, codeLineNumber: number, highlight: number[] = []): VisualFrame => {
        local = workspace(values, blocks);
        const states: EntityState[] = values.map((_, i) => {
            const covered = blocks.some((block) => i >= block.start && i <= block.end);
            if (highlight.includes(i)) return "comparing";
            return covered ? "sorted" : "idle";
        });
        return {
            stepNumber: step++,
            entities: makeBars(local, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                n: values.length,
                blocks: blocks.map((block) => ({ start: block.start, end: block.end, mean: mean(block), weight: block.weight })),
                fitted: local,
                rss: values.reduce((sum, value, i) => sum + (weights[i] ?? 1) * (value - (local[i] ?? 0)) ** 2, 0),
            },
        };
    };

    yield emit(`Isotonic regression over ${values.length} weighted observations.`, 0);
    yield emit(`Start with an empty block stack; every observation will begin as its own block.`, 1);

    for (let i = 0; i < values.length; i += 1) {
        blocks.push({ sum: (values[i] ?? 0) * (weights[i] ?? 1), weight: weights[i] ?? 1, start: i, end: i });
        yield emit(`Append observation ${i} with value ${(values[i] ?? 0).toFixed(3)} as a block.`, 2, [i]);
        while (blocks.length >= 2) {
            const last = blocks[blocks.length - 1] as Block;
            const previous = blocks[blocks.length - 2] as Block;
            if (mean(previous) <= mean(last)) {
                break;
            }
            const range: number[] = [];
            for (let j = previous.start; j <= last.end; j += 1) range.push(j);
            yield emit(`Violation: ${mean(previous).toFixed(3)} is greater than ${mean(last).toFixed(3)}; merge the two blocks.`, 3, range);
            blocks.splice(blocks.length - 2, 2, {
                sum: previous.sum + last.sum,
                weight: previous.weight + last.weight,
                start: previous.start,
                end: last.end,
            });
            yield emit(`Merged mean is the weighted average ${mean(blocks[blocks.length - 1] as Block).toFixed(3)}.`, 4, range);
        }
    }

    yield emit(`Every block mean is constant across the positions it spans.`, 5);
    const final = isotonicFit(values, weights);
    yield emit(`Done: monotone fit with residual sum of squares ${final.rss.toFixed(4)}.`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If two neighboring averages are out of order, no nondecreasing fit can do better than to give them one shared value. PAVA acts on that observation: it merges the offending pair into their weighted average and repeats, so the final blocks are ordered by construction and each block is as close as possible to its members.",
        invariants: [
            "Block means are strictly increasing from left to right at the end.",
            "Each fitted value equals the weighted mean of the observations in its block.",
            "Merging two blocks preserves their total weight and weighted sum.",
            "The residual sum of squares never increases when a merge happens.",
        ],
        correctness:
            "The final blocks form a partition into contiguous segments with nondecreasing means, so the fit is feasible. For optimality, each block's residual sum is zero by definition of its mean, and the ordered block means satisfy the Karush-Kuhn-Tucker conditions for the weighted least-squares problem with monotonicity constraints: within a block the derivative is zero, and between blocks the multipliers have the correct nonnegative signs. Any feasible sequence has at least the residual of this partition, so the fit is the unique minimizer when the objective is strictly convex.",
        complexityRationale:
            "Each observation is pushed once and each merge removes one block, so there are at most n pushes and n merges. Expanding the blocks to the fitted array touches each position once, giving linear time and linear space.",
        uses: [
            "Calibrating classifier scores under a monotone assumption",
            "Dose-response curves in biostatistics",
            "Reconstructing monotone trends from noisy sensor data",
        ],
        references: [
            "Barlow et al., Statistical Inference under Order Restrictions, 1972",
            "Ayer et al., An empirical distribution function for sampling with incomplete information, Annals of Mathematical Statistics 1955",
        ],
        workedExample:
            "For values (3, 1, 2) with unit weights, the first two blocks violate order and merge to 2. The next value 2 ties it, so the fitted sequence is (2, 2, 2) with residual 2.",
    },
    id: "isotonic-regression",
    name: "Isotonic Regression",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { values: [3, 1, 2, 1.5, 4, 3, 5], weights: [1, 1, 1, 1, 1, 1, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "read the observations and their positive weights",
        "start with an empty stack of blocks, each observation eventually its own block",
        "append the next observation as a block with its weighted sum and weight",
        "while the last two block means decrease, merge them",
        "set the merged mean to the weighted average of its members",
        "each block mean applies to every position the block spans",
        "done: report the monotone fit and its residual sum of squares",
    ],
};

export default module;
