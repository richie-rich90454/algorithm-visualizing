/**
 * sample-entropy.ts - Sample Entropy of a Time Series
 *
 * Sample entropy measures how often short patterns repeat. For template
 * length m it counts pairs of templates whose Chebyshev distance stays below a
 * tolerance r, then repeats the count at length m+1. The negative logarithm of
 * the ratio is small for regular series and large for unpredictable ones. Only
 * pairs of distinct templates are counted, so the measure needs no bias
 * correction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(series: number[], active: number, done: boolean): VisualEntity[] {
    return series.map((value, index) => {
        let state: EntityState = done ? "sorted" : "idle";
        if (!done && index === active) {
            state = "active";
        }
        return {
            id: `sample-${index}`,
            type: "bar" as const,
            label: value.toFixed(2),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { series?: number[]; m?: number; r?: number } | null) ?? {};
    const series: number[] = Array.isArray(task.series)
        ? task.series.map(Number)
        : [1, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 2];
    const m = Math.max(1, Math.floor(typeof task.m === "number" ? task.m : 2));
    const r = typeof task.r === "number" && task.r > 0 ? task.r : 0.5;
    const n = series.length;
    const starts = Math.max(0, n - m);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1, false),
        edges: [],
        description: `Sample entropy of ${n} points with template length ${m} and tolerance ${r}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, m, r, starts, A: 0, B: 0, sampleEntropy: 0 },
    };
    step += 1;

    let countB = 0;
    let countA = 0;
    for (const length of [m, m + 1]) {
        yield {
            stepNumber: step,
            entities: makeBars(series, -1, false),
            edges: [],
            description: `Processing template length ${length}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { length, starts, A: countA, B: countB },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(series, -1, false),
            edges: [],
            description: `There are ${starts} templates of length ${length} to compare in pairs.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { length, starts, A: countA, B: countB },
        };
        step += 1;

        let matches = 0;
        for (let i = 0; i < starts; i += 1) {
            for (let j = i + 1; j < starts; j += 1) {
                let close = true;
                for (let k = 0; k < length; k += 1) {
                    if (Math.abs((series[i + k] ?? 0) - (series[j + k] ?? 0)) >= r) {
                        close = false;
                        break;
                    }
                }
                if (close) {
                    matches += 1;
                }
            }
            yield {
                stepNumber: step,
                entities: makeBars(series, i, false),
                edges: [],
                description: `Template ${i} has ${matches} matching partners so far at length ${length}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { length, index: i, matches, A: countA, B: countB },
            };
            step += 1;
        }

        if (length === m) {
            countB = matches;
        } else {
            countA = matches;
        }
        yield {
            stepNumber: step,
            entities: makeBars(series, -1, false),
            edges: [],
            description: `Total matching pairs at length ${length} is ${matches}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { length, matches, A: countA, B: countB },
        };
        step += 1;
    }

    const ratio = countB > 0 ? countA / countB : 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1, false),
        edges: [],
        description: `Ratio of length ${m + 1} to length ${m} matches is ${ratio.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { A: countA, B: countB, ratio: Number(ratio.toFixed(6)) },
    };
    step += 1;

    const sampleEntropy = countA > 0 && countB > 0 ? -Math.log(ratio) : 0;
    yield {
        stepNumber: step,
        entities: makeBars(series, -1, false),
        edges: [],
        description: `Negative log of the ratio gives sample entropy ${sampleEntropy.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { A: countA, B: countB, sampleEntropy: Number(sampleEntropy.toFixed(6)) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(series, -1, true),
        edges: [],
        description: `Sample entropy ${sampleEntropy.toFixed(4)} from ${countB} and ${countA} matching pairs.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { A: countA, B: countB, sampleEntropy: Number(sampleEntropy.toFixed(6)) },
    };
}

/** The sample entropy module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A regular signal repeats similar short windows, so a pattern seen at length m is also likely to extend to length m+1. An unpredictable signal loses that continuation quickly. Sample entropy counts how many close pairs survive one extra point and reports minus the log of the survival ratio, so regular series score near zero and noisy ones score higher.",
        invariants: [
            "Only pairs of distinct template starts are compared.",
            "The tolerance test uses the maximum coordinate difference, the Chebyshev distance.",
            "Both template lengths use the same set of start indices so the ratio is comparable.",
        ],
        correctness:
            "For each length the count is exactly the number of unordered template pairs within the tolerance box of radius r. As the series becomes more predictable the conditional probability that a close pair at length m stays close at length m+1 approaches one, so the ratio approaches one and the entropy approaches zero. The negative logarithm makes the measure additive for independent repeated blocks.",
        complexityRationale:
            "There are O(n) template starts and O(n squared) pairs, and each pair compares at most m+1 coordinates, so time is O(n squared times m). The series and a few counters need O(n) space.",
        uses: [
            "Detecting complexity changes in heart rate and EEG signals",
            "Monitoring machine vibration for incipient faults",
            "Comparing regularity of financial and climate series",
        ],
        references: [
            "Richman and Moorman, Physiological Time-Series Analysis Using Approximate Entropy and Sample Entropy, 2000",
            "Pincus, Approximate Entropy as a Measure of System Complexity, 1991",
        ],
        workedExample:
            "On a repeating pattern of length four, most length-two templates have a matching partner, and most of those partners still match after one more point. The ratio is near one and the entropy is small. On white noise the extra point breaks many of the matches, the ratio falls well below one, and the entropy rises.",
    },
    id: "sample-entropy",
    name: "Sample Entropy",
    category: "statistics-probability",
    complexity: { time: "O(n^2 * m)", space: "O(n)" },
    defaultInput: {
        series: [1, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1, 2],
        m: 2,
        r: 0.5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the series, template length m, and tolerance r",
        "for each template length L in {m, m+1}",
        "build every template of length L starting at each index",
        "compare each pair of templates with the Chebyshev distance",
        "count pairs whose distance is below r",
        "divide the length m+1 count by the length m count",
        "take the negative logarithm to get the sample entropy",
        "done: report the sample entropy",
    ],
};

export default module;
