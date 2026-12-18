/**
 * bland-altman-analysis.ts - Bland-Altman Limits of Agreement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two methods that measure the same quantity should agree, not merely
 * correlate. Bland and Altman plot the difference of the paired measurements
 * against their mean, which exposes bias and any trend that a correlation
 * hides. The mean difference estimates the bias, and bias plus or minus 1.96
 * standard deviations gives the limits within which about 95 percent of
 * differences are expected. A regression of the differences on the means
 * checks whether the disagreement grows with the magnitude.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n paired measurements
 *   Space: O(n) for the plotted pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One node per pair placed at (mean of the two methods, their difference).
 *   - The pair being processed is highlighted; finished points are sorted.
 *   - meta carries the running bias, standard deviation, limits, and slope.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PAIRS: Array<[number, number]> = [
    [10, 10.2],
    [12, 11.8],
    [9, 9.5],
    [15, 14.6],
    [11, 11.4],
    [8, 8.2],
    [14, 13.5],
    [10.5, 10.9],
    [13, 13.3],
    [9.5, 9.1],
    [12.5, 12.9],
    [11.5, 11.2],
];

function makePoints(
    means: number[],
    differences: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    return means.map((mean, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "highlight";
        } else if (index < active) {
            state = "visited";
        }
        return {
            id: `pair-${index}`,
            type: "node",
            label: `d=${(differences[index] ?? 0).toFixed(2)}`,
            value: [mean, differences[index] ?? 0],
            state,
            x: mean,
            y: differences[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { index, mean, difference: differences[index] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pairs?: Array<[number, number]> } | null) ?? {};
    const pairs =
        Array.isArray(task.pairs) && task.pairs.length > 0
            ? task.pairs
                  .filter(
                      (pair) =>
                          Array.isArray(pair) &&
                          Number.isFinite(pair[0]) &&
                          Number.isFinite(pair[1]),
                  )
                  .slice(0, 500)
            : DEFAULT_PAIRS;

    const means: number[] = [];
    const differences: number[] = [];
    let sum = 0;
    let sumSquares = 0;
    let step = 0;

    const summary = () => {
        const n = differences.length;
        const bias = n > 0 ? sum / n : 0;
        const variance = n > 1 ? (sumSquares - n * bias * bias) / (n - 1) : 0;
        const sd = Math.sqrt(Math.max(0, variance));
        const lower = bias - 1.96 * sd;
        const upper = bias + 1.96 * sd;
        const meanOfMeans = means.reduce((acc, value) => acc + value, 0) / Math.max(1, n);
        let covariance = 0;
        let varianceMeans = 0;
        for (let index = 0; index < n; index += 1) {
            const dx = (means[index] ?? 0) - meanOfMeans;
            covariance += dx * ((differences[index] ?? 0) - bias);
            varianceMeans += dx * dx;
        }
        const slope = varianceMeans > 1e-12 ? covariance / varianceMeans : 0;
        return { n, bias, sd, lower, upper, slope };
    };

    yield {
        stepNumber: step,
        entities: makePoints([], [], -1, false),
        edges: [],
        description: `Bland-Altman analysis of ${pairs.length} paired measurements.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { n: 0, bias: 0, sd: 0, lower: 0, upper: 0, slope: 0 },
    };
    step += 1;

    for (let index = 0; index < pairs.length; index += 1) {
        const pair = pairs[index]!;
        const mean = (pair[0] + pair[1]) / 2;
        const difference = pair[0] - pair[1];
        means.push(mean);
        differences.push(difference);
        sum += difference;
        sumSquares += difference * difference;
        const current = summary();
        yield {
            stepNumber: step,
            entities: makePoints(means, differences, index, false),
            edges: [],
            description: `Pair ${index + 1}: mean ${mean.toFixed(2)}, difference ${difference.toFixed(2)}; running bias ${current.bias.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...current },
        };
        step += 1;
    }

    const final = summary();
    yield {
        stepNumber: step,
        entities: makePoints(means, differences, -1, false),
        edges: [],
        description: `Bias, the mean difference, is ${final.bias.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { ...final },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(means, differences, -1, false),
        edges: [],
        description: `Standard deviation of the differences is ${final.sd.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { ...final },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(means, differences, -1, false),
        edges: [],
        description: `95 percent limits of agreement: ${final.lower.toFixed(4)} to ${final.upper.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { ...final },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(means, differences, -1, false),
        edges: [],
        description: `Slope of difference on mean is ${final.slope.toFixed(4)}; a slope far from zero suggests proportional bias.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...final },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(means, differences, -1, true),
        edges: [],
        description: `Done: bias ${final.bias.toFixed(3)}, limits ${final.lower.toFixed(3)} to ${final.upper.toFixed(3)}, slope ${final.slope.toFixed(3)} over ${final.n} pairs.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...final, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A high correlation between two instruments just means they move together; one can read ten units higher than the other and still correlate perfectly. Agreement asks whether the numbers themselves match. Plotting each pair's difference against its mean turns that into a picture: the average height of the cloud is the bias, its spread sets the limits, and a tilt reveals that the disagreement depends on how large the measurement is.",
        invariants: [
            "Every plotted point uses the mean of its pair on the horizontal axis and the difference on the vertical axis.",
            "The bias is the arithmetic mean of all differences.",
            "The limits are symmetric around the bias at 1.96 standard deviations.",
        ],
        correctness:
            "For differences that are approximately normal, 95 percent of them lie within 1.96 standard deviations of their mean, so the two limits bracket about 95 percent of future differences. The slope of the least-squares line through the points equals the sample covariance of mean and difference divided by the variance of the means, which is the usual proportional-bias estimate.",
        complexityRationale:
            "Each pair updates the running sum and sum of squares in constant time, and the final slope needs one more pass, so the total is linear. Storing the plotted points takes O(n) space.",
        uses: [
            "Comparing a new medical device with an established one",
            "Validating a cheap sensor against a laboratory instrument",
            "Checking agreement between two raters or two measurement methods",
        ],
        references: [
            "Bland and Altman, Statistical Methods for Assessing Agreement Between Two Methods of Clinical Measurement, The Lancet, 1986",
            "Bland and Altman, Measuring Agreement in Method Comparison Studies, Statistical Methods in Medical Research, 1999",
        ],
        workedExample:
            "If the differences of twelve pairs average 0.2 with a standard deviation of 0.4, the bias is 0.2 and the limits are 0.2 - 0.784 = -0.584 and 0.2 + 0.784 = 0.984. A pair differing by one unit would fall outside the limits and deserve inspection.",
    },
    id: "bland-altman-analysis",
    name: "Bland-Altman Analysis",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { pairs: DEFAULT_PAIRS },
    visualType: "point",
    run,
    pseudocode: [
        "read the paired measurements and form each difference and mean",
        "accumulate the differences as the pairs arrive",
        "compute the bias as the mean difference",
        "compute the standard deviation of the differences",
        "set the limits of agreement to bias plus or minus 1.96 standard deviations",
        "regress the differences on the means to check for proportional bias",
        "done: report the bias, limits, and slope",
    ],
};

export default module;
