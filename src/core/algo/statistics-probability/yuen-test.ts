/**
 * yuen-test.ts - Yuen's Trimmed-Mean Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Yuen's test compares two groups by their trimmed means while using
 * Winsorized variances, which makes it robust to heavy tails and outliers
 * without giving up the Student t form. Each sample is sorted, g values are
 * dropped from each end, and the remaining h values are averaged. The dropped
 * values are then replaced by the nearest kept value, the Winsorized sum of
 * squares gives the variance of the trimmed mean, and the two variances are
 * combined with a Welch-type degrees-of-freedom formula.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting the two samples
 *   Space: O(n) for the sorted and Winsorized copies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, tagged with its group.
 *   - Observations trimmed from an end are orange; kept ones are green.
 *   - Frames walk through trimming, Winsorizing, the variance, and the test.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface YuenInput {
    x?: number[];
    y?: number[];
    trim?: number;
}

interface GroupSummary {
    sorted: number[];
    g: number;
    h: number;
    trimmedMean: number;
    winsorized: number[];
    winsorizedMean: number;
    winsorizedSS: number;
    d: number;
}

function summarize(sample: number[], trim: number): GroupSummary {
    const sorted = [...sample].sort((a, b) => a - b);
    const n = sorted.length;
    const g = Math.min(Math.floor(trim * n), Math.floor((n - 1) / 2));
    const h = n - 2 * g;
    const kept = sorted.slice(g, n - g);
    const trimmedMean = kept.reduce((a, b) => a + b, 0) / Math.max(1, h);
    const winsorized = sorted.map((value, index) => {
        if (index < g) {
            return sorted[g] ?? value;
        }
        if (index >= n - g) {
            return sorted[n - g - 1] ?? value;
        }
        return value;
    });
    const winsorizedMean = winsorized.reduce((a, b) => a + b, 0) / Math.max(1, n);
    const winsorizedSS = winsorized.reduce((sum, value) => sum + (value - winsorizedMean) ** 2, 0);
    const d = winsorizedSS / Math.max(1, h * (h - 1));
    return { sorted, g, h, trimmedMean, winsorized, winsorizedMean, winsorizedSS, d };
}

function makeBars(
    x: GroupSummary,
    y: GroupSummary,
    phase: "raw" | "trim" | "winsor",
    activeGroup: number,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    const push = (group: number, values: number[], summary: GroupSummary, original: number[]): void => {
        values.forEach((value, index) => {
            let state: EntityState = "idle";
            if (phase === "raw") {
                state = "idle";
            } else if (group === activeGroup) {
                const trimmed = index < summary.g || index >= values.length - summary.g;
                state = trimmed ? (phase === "trim" ? "highlight" : "comparing") : "sorted";
            }
            bars.push({
                id: `${group === 0 ? "x" : "y"}-${index}`,
                type: "bar",
                label: `${group === 0 ? "x" : "y"}${index + 1}: ${value.toFixed(2)}`,
                value,
                state,
                x: (group * values.length + index) * 34,
                y: 0,
                width: 28,
                height: Math.abs(value) * 6,
                metadata: { group, index, original: original[index] ?? value },
            });
        });
    };
    push(0, phase === "winsor" ? x.winsorized : x.sorted, x, x.sorted);
    push(1, phase === "winsor" ? y.winsorized : y.sorted, y, y.sorted);
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as YuenInput | null) ?? {};
    const sampleX = task.x ?? [12, 14, 15, 16, 18, 22, 25, 30];
    const sampleY = task.y ?? [10, 11, 13, 17, 19, 20, 21, 26];
    const trim = typeof task.trim === "number" ? Math.min(0.49, Math.max(0, task.trim)) : 0.2;
    const x = summarize(sampleX, trim);
    const y = summarize(sampleY, trim);
    const n = sampleX.length + sampleY.length;
    const t = (x.trimmedMean - y.trimmedMean) / Math.sqrt(x.d + y.d);
    const df =
        (x.d + y.d) ** 2 /
        Math.max(1e-12, x.d ** 2 / Math.max(1, x.h - 1) + y.d ** 2 / Math.max(1, y.h - 1));
    let step = 0;

    const snap = (
        description: string,
        line: number,
        phase: "raw" | "trim" | "winsor",
        activeGroup: number,
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(x, y, phase, activeGroup),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            trim,
            g: [x.g, y.g],
            h: [x.h, y.h],
            n,
            trimmedMeans: [x.trimmedMean, y.trimmedMean],
            winsorizedSS: [x.winsorizedSS, y.winsorizedSS],
            d: [x.d, y.d],
            t,
            df,
            ...extra,
        },
    });

    yield snap("Read the two samples and the trimming proportion.", 0, "raw", -1);
    step += 1;
    yield snap(
        `Sort each sample and trim g = ${x.g} and ${y.g} values per end, leaving h = ${x.h} and ${y.h}.`,
        1,
        "trim",
        -1,
    );
    step += 1;

    for (const group of [0, 1]) {
        const summary = group === 0 ? x : y;
        yield snap(
            `Group ${group === 0 ? "x" : "y"}: trimmed mean ${summary.trimmedMean.toFixed(4)} over ${summary.h} values.`,
            2,
            "trim",
            group,
        );
        step += 1;
        yield snap(
            `Group ${group === 0 ? "x" : "y"}: Winsorize to ${summary.winsorized.map((v) => v.toFixed(2)).join(", ")}.`,
            3,
            "winsor",
            group,
        );
        step += 1;
        yield snap(
            `Group ${group === 0 ? "x" : "y"}: Winsorized sum of squares ${summary.winsorizedSS.toFixed(4)} about mean ${summary.winsorizedMean.toFixed(4)}.`,
            4,
            "winsor",
            group,
        );
        step += 1;
        yield snap(
            `Group ${group === 0 ? "x" : "y"}: variance of the trimmed mean d = ${summary.d.toFixed(4)}.`,
            5,
            "winsor",
            group,
        );
        step += 1;
    }

    yield snap(
        `Form t = ${t.toFixed(4)} with Welch-type degrees of freedom ${df.toFixed(4)}.`,
        6,
        "winsor",
        -1,
    );
    step += 1;
    yield snap(
        `Done: compare |t| = ${Math.abs(t).toFixed(4)} with the critical value for ${df.toFixed(2)} degrees of freedom.`,
        7,
        "winsor",
        -1,
        { final: 1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A single wild observation can dominate an ordinary t-test because the mean and the standard deviation both react to it. Trimming throws away the most extreme values and averages the rest, while Winsorizing replaces the discarded values instead of deleting them so the spread can still be estimated. The result looks like a t-test but is far less sensitive to a handful of points.",
        invariants: [
            "The trimmed mean lies between the smallest and largest kept values.",
            "The Winsorized sample has the same size as the original sample.",
            "The degrees of freedom depend on the effective sample sizes h, not the raw sizes.",
            "When g is zero the statistic reduces to Welch's t-test.",
        ],
        correctness:
            "The trimmed mean is a linear combination of order statistics with weights one over h, and its variance is estimated by the Winsorized sum of squares scaled by (n - 1) / (h (h - 1)). Under the null of equal trimmed means the two group estimates are independent, so the difference has variance d1 + d2 and the ratio is approximately t-distributed. The Welch-Satterthwaite expansion of a sum of scaled chi-squares gives the stated degrees of freedom. Setting g to zero makes the trimmed mean the ordinary mean and d the ordinary variance over n minus one, recovering Welch's test.",
        complexityRationale:
            "Sorting each sample dominates at O(n log n) time, and every later pass is linear. The sorted and Winsorized copies need O(n) space.",
        uses: [
            "Comparing groups with outliers or skewed measurements",
            "Robust A/B testing of latency or revenue",
            "Replacing the t-test when normality is doubtful",
        ],
        references: [
            "Yuen, The Two-Sample Trimmed t for Unequal Population Variances, Biometrika 1974",
            "Wilcox, Introduction to Robust Estimation and Hypothesis Testing, Chapter 5",
        ],
        workedExample:
            "With x = (1, 2, 3, 4, 100), trim 0.2 gives g = 1, so the kept values are 2, 3, 4 and the trimmed mean is 3. The Winsorized values are 2, 2, 3, 4, 4, whose mean is 3 and whose sum of squares is 4. Then d = 4 / (3 * 2) = 0.667, far smaller than the ordinary variance that the outlier would produce.",
    },
    id: "yuen-test",
    name: "Yuen's Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        x: [12, 14, 15, 16, 18, 22, 25, 30],
        y: [10, 11, 13, 17, 19, 20, 21, 26],
        trim: 0.2,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the two samples and the trimming proportion",
        "sort each sample and set g to the floor of the proportion times n",
        "drop g values from each end and average the rest for each trimmed mean",
        "replace the dropped values by the nearest kept value to winsorize",
        "compute the winsorized sum of squares for each group",
        "divide to get the variance of each trimmed mean",
        "form the t statistic and the Welch-type degrees of freedom",
        "done: compare t with the critical value",
    ],
};

export default module;
