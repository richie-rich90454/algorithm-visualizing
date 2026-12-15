/**
 * expected-shortfall.ts - Expected Shortfall (CVaR)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Value at Risk answers "how bad is a bad day at the alpha quantile", but it
 * says nothing about the shape of the losses beyond it and is not subadditive,
 * so combining two books can raise the reported risk. Expected shortfall fixes
 * both problems: it is the average loss conditioned on being in the worst
 * (1 - alpha) fraction,
 *
 *   VaR = the alpha quantile of the loss sample
 *   ES  = E[loss | loss >= VaR]
 *
 * Sorting the losses turns the tail into a contiguous suffix, so the quantile
 * is one index and the shortfall is the mean of everything from there up.
 * ES is always at least VaR and it is coherent, which is why Basel moved to it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for n losses, dominated by the sort
 *   Space: O(n) for the sorted sample and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per loss, sorted ascending from left to right.
 *   - The tail bars beyond VaR are PINK (pivot); the current one YELLOW
 *     (comparing); the VaR bar is RED (error); the rest GREEN (sorted).
 *   - meta carries the sorted sample, the index, VaR, the tail, and ES.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    losses?: number[];
    confidence?: number;
}

const DEFAULT_LOSSES = [2, 5, 1, 8, 3, 12, 4, 7, 10, 6, 15, 9, 11, 13, 14, 20, 18, 16, 25, 22];
const DEFAULT_CONFIDENCE = 0.95;

const round6 = (value: number): number => Number(value.toFixed(6));

function normalize(input: unknown): { losses: number[]; confidence: number } {
    const task = (input as Task | null) ?? {};
    const losses = Array.isArray(task.losses)
        ? task.losses.map(Number).filter((value) => Number.isFinite(value)).slice(0, 64)
        : [];
    const confidence = Number.isFinite(task.confidence)
        ? Math.max(0.01, Math.min(0.999, Number(task.confidence)))
        : DEFAULT_CONFIDENCE;
    return { losses: losses.length > 0 ? losses : [...DEFAULT_LOSSES], confidence };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { losses, confidence } = normalize(input);
    const sorted = [...losses].sort((a, b) => a - b);
    const n = sorted.length;
    let index = 0;
    let tail: number[] = [];
    let varValue = 0;
    let es = 0;
    let runningSum = 0;
    let current = -1;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = sorted.map((value, position) => {
            let state: EntityState = "sorted";
            if (tail.length > 0 && position >= index) state = "pivot";
            if (position === index) state = "error";
            if (position === current) state = "comparing";
            return {
                id: `loss-${position}`,
                type: "bar",
                label: String(round6(value)),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index: position },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                sorted: sorted.slice(),
                n,
                confidence,
                index,
                var: round6(varValue),
                tail: tail.slice(),
                es: round6(es),
                runningSum: round6(runningSum),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} loss(es) and a confidence level of ${confidence}.`, 0);
    yield frame(`Sorted losses: ${sorted.join(", ")}.`, 1);
    yield frame(`The sample size is n = ${n}.`, 2);

    index = Math.max(0, Math.min(n - 1, Math.ceil(confidence * n) - 1));
    yield frame(`Index = ceil(${confidence} · ${n}) - 1 = ${index}, clamped to [0, ${n - 1}].`, 3);

    varValue = sorted[index] as number;
    yield frame(`VaR is the loss at index ${index}: ${varValue}.`, 4);

    tail = sorted.slice(index);
    yield frame(`The tail holds ${tail.length} loss(es) at or above VaR: ${tail.join(", ")}.`, 5);

    for (let k = 0; k < tail.length; k += 1) {
        const value = tail[k] as number;
        current = index + k;
        runningSum += value;
        const count = k + 1;
        es = runningSum / count;
        yield frame(`Add ${value}: running mean ES = ${runningSum} / ${count} = ${es.toFixed(6)}.`, 6, { added: value });
    }

    current = -1;
    yield frame(`Done: VaR = ${varValue}, ES = ${es.toFixed(6)} over the worst ${tail.length} loss(es).`, 7, {
        finalVar: varValue,
        finalEs: round6(es),
    });
}

const module: AlgorithmModule = {
    id: "expected-shortfall",
    name: "Expected Shortfall (CVaR)",
    category: "computational-finance",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { losses: DEFAULT_LOSSES, confidence: DEFAULT_CONFIDENCE },
    visualType: "array",
    run,
    pseudocode: [
        "input: a sample of losses and a confidence level alpha",
        "sort the losses in ascending order",
        "n <- the number of losses",
        "index <- ceil(alpha · n) - 1, clamped to [0, n - 1]",
        "VaR <- losses[index]",
        "tail <- losses[index .. n - 1]",
        "ES <- the average of the tail",
        "done: report VaR and ES",
    ],
    education: {
        intuition:
            "VaR draws a line and ignores everything past it, so two portfolios with the same VaR can have wildly different disasters hiding beyond the line. Expected shortfall steps over the line and averages the whole tail: it is the expected loss on the bad days, weighted by how bad they are. Sorting makes the tail a suffix, which is why the computation is just one index plus a running average.",
        invariants: [
            "ES is at least VaR for losses, because the tail values are all at least the quantile.",
            "The tail always contains the VaR value and at least one element.",
            "ES is monotone in the sample: raising any tail loss cannot decrease it.",
            "ES is a coherent risk measure: monotone, translation invariant, positively homogeneous, and subadditive.",
        ],
        correctness:
            "After sorting, the alpha quantile sits at index ceil(alpha·n) - 1, the smallest index whose empirical cumulative probability reaches alpha. The conditional expectation E[L | L >= VaR] is then the arithmetic mean of the suffix starting at that index, which is exactly what the running sum computes. Coherence follows because the average of the worst fraction is a weighted average of losses, and averaging is subadditive: the tail of a combined book is never worse than the sum of the individual tails.",
        complexityRationale:
            "Sorting dominates at O(n log n); the quantile lookup and the tail average are linear scans. The sorted array and the emitted frames hold one entry per loss, so the space is O(n).",
        uses: [
            "Market-risk capital under the Basel expected-shortfall standard",
            "Portfolio construction with a coherent downside objective",
            "Stress-testing and limit setting for trading desks",
            "Comparing tail risk across strategies with different VaR",
        ],
        references: [
            "P. Artzner, F. Delbaen, J. M. Eber, D. Heath, Coherent Measures of Risk, Mathematical Finance, 1999",
            "C. Acerbi and D. Tasche, On the Coherence of Expected Shortfall, Journal of Banking and Finance, 2002",
            "Basel Committee on Banking Supervision, Minimum Capital Requirements for Market Risk, 2019",
        ],
        workedExample:
            "With 20 losses and confidence 0.95, the index is ceil(19) - 1 = 18, so VaR is the 19th sorted loss. The tail is the last two losses, and ES is their average. If those are 22 and 25, then VaR = 22 and ES = 23.5, which is larger because it also charges for the 25.",
    },
};

export default module;
