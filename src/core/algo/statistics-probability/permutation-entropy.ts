/**
 * permutation-entropy.ts - Bandt-Pompe Permutation Entropy
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Permutation entropy measures the complexity of a time series from the order
 * of its values rather than their magnitude. Each window of d values (spaced
 * by a delay tau) is replaced by the ordinal pattern that sorts it, and the
 * entropy of the pattern distribution says how unpredictable that ordering is.
 * A monotone signal uses a single pattern and scores zero; noise spreads over
 * many patterns and scores near one. The measure is robust to monotone
 * distortions because only ranks matter.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d log d) for n windows ranked by comparison sort
 *   Space: O(d!) for the pattern counts
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show the data, the current window values, the pattern, and counts.
 *   - The final frames show the pattern probabilities and the entropy.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** All permutations of 0..d-1 in lexicographic order. */
function permutations(d: number): number[][] {
    if (d <= 1) {
        return [Array.from({ length: Math.max(0, d) }, (_, i) => i)];
    }
    const result: number[][] = [];
    const build = (prefix: number[], remaining: number[]): void => {
        if (remaining.length === 0) {
            result.push([...prefix]);
            return;
        }
        for (let i = 0; i < remaining.length; i += 1) {
            const value = remaining[i] ?? 0;
            prefix.push(value);
            build(prefix, remaining.filter((_, index) => index !== i));
            prefix.pop();
        }
    };
    build([], Array.from({ length: d }, (_, i) => i));
    return result;
}

/** Factorial of a small nonnegative integer. */
function factorial(value: number): number {
    let product = 1;
    for (let i = 2; i <= value; i += 1) {
        product *= i;
    }
    return product;
}

/** Build labeled bars, highlighting the last entry. */
function makeBars(values: number[], prefix: string): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${prefix}${index + 1}=${value.toFixed(3)}`,
        value,
        state: index === values.length - 1 ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Compute Bandt-Pompe permutation entropy. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { data?: number[]; order?: number; delay?: number } | null
    ) ?? {};
    const data = Array.isArray(task.data) && task.data.length > 0
        ? task.data.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : [4, 7, 9, 10, 6, 11, 3, 1, 8, 5, 2, 12];
    const order = Math.max(1, Math.min(4, Math.floor(task.order ?? 3)));
    const delay = Math.max(1, Math.floor(task.delay ?? 1));
    const patternList = permutations(order);
    const patternIndex = new Map(
        patternList.map((pattern, index): [string, number] => [pattern.join(","), index]),
    );
    const counts = new Array<number>(factorial(order)).fill(0);
    const windows = Math.max(0, data.length - (order - 1) * delay);
    const denominator = order > 1 ? Math.log(factorial(order)) : 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(data, "x"),
        edges: [],
        description: `Permutation entropy of order ${order} with delay ${delay} over ${data.length} values (${windows} window(s)).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { order, delay, windows, data: [...data] },
    };
    step += 1;

    for (let window = 0; window < windows; window += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(data, "x"),
            edges: [],
            description: `Window ${window + 1} of ${windows}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { window: window + 1, windows },
        };
        step += 1;

        const values = Array.from({ length: order }, (_, j) => data[window + j * delay] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(values, "v"),
            edges: [],
            description: `Read values ${values.map((value) => value.toFixed(2)).join(", ")} at offset ${window}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { window: window + 1, values: [...values] },
        };
        step += 1;

        const pattern = Array.from({ length: order }, (_, i) => i).sort(
            (a, b) => (values[a] ?? 0) - (values[b] ?? 0) || a - b,
        );
        const key = pattern.join(",");
        const index = patternIndex.get(key) ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(pattern, "pi"),
            edges: [],
            description: `Ordinal pattern is (${pattern.join(", ")}) with pattern index ${index}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { window: window + 1, pattern: [...pattern], patternIndex: index },
        };
        step += 1;

        counts[index] = (counts[index] ?? 0) + 1;
        yield {
            stepNumber: step,
            entities: makeBars(counts, "c"),
            edges: [],
            description: `Incremented pattern ${index} to count ${counts[index] ?? 0}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { window: window + 1, counts: [...counts] },
        };
        step += 1;
    }

    const total = counts.reduce((sum, value) => sum + value, 0);
    const probabilities = counts.map((count) => (total > 0 ? count / total : 0));
    yield {
        stepNumber: step,
        entities: makeBars(probabilities, "p"),
        edges: [],
        description: `Converted ${total} pattern counts into relative frequencies.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { probabilities: [...probabilities], counts: [...counts] },
    };
    step += 1;

    let entropy = 0;
    for (const probability of probabilities) {
        if (probability > 0) {
            entropy -= probability * Math.log(probability);
        }
    }
    const normalized = denominator > 0 ? Math.max(0, Math.min(1, entropy / denominator)) : 0;
    yield {
        stepNumber: step,
        entities: makeBars([normalized], "H"),
        edges: [],
        description: `Normalized permutation entropy is ${normalized.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { entropy: normalized, rawEntropy: entropy, probabilities: [...probabilities] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([normalized], "H"),
        edges: [],
        description: `Done: H = ${normalized.toFixed(4)} over ${patternList.length} possible pattern(s).`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            entropy: normalized,
            rawEntropy: entropy,
            counts: [...counts],
            probabilities: [...probabilities],
            order,
            delay,
            windows,
        },
    };
}

/** The permutation entropy module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two series can have the same values but different dynamics. Permutation entropy ignores the values themselves and looks only at the order of each short window: rising, falling, up-down, and so on. If a few orderings dominate, the signal is predictable; if all orderings appear equally often, it behaves like noise. Because only ranks are used, adding a trend or rescaling does not change the result.",
        invariants: [
            "Every window contributes exactly one ordinal pattern.",
            "The pattern counts sum to the number of windows.",
            "The normalized entropy lies between 0 and 1.",
        ],
        correctness:
            "For a window of d distinct values, the rank order is a permutation of 0..d-1, and there are d! such permutations. The relative frequencies p form a probability distribution over them, so the Shannon entropy -sum p log p is well defined and bounded by log(d!). Dividing by log(d!) maps it to [0, 1], where equality with 0 means a single pattern and 1 means a uniform distribution. Ties are broken by position, which keeps the mapping deterministic.",
        complexityRationale:
            "There are n - (d-1) tau windows, and ranking d values by comparison sort costs O(d log d) each, for O(n d log d) total. The counts array has d! entries, independent of the series length.",
        uses: [
            "Detecting dynamical complexity in EEG and ECG signals",
            "Anomaly detection in rotating machinery vibration",
            "Comparing chaotic, periodic, and stochastic time series",
        ],
        references: [
            "Bandt, Pompe, Permutation Entropy: A Natural Complexity Measure for Time Series, Physical Review Letters, 2002",
            "Keller, Lauffer, Sinn, An Entropy Measure for Time Series, 2007",
            "Amigo, Permutation Complexity in Dynamical Systems, 2010",
        ],
        workedExample:
            "For the window values (7, 9, 4) the sorted order is index 2 (value 4), then index 0 (7), then index 1 (9), giving the pattern (2, 0, 1). A strictly increasing series always produces (0, 1, 2), so its entropy is zero. A random shuffle spreads the six possible patterns of order three more evenly and pushes the normalized entropy toward one.",
    },
    id: "permutation-entropy",
    name: "Permutation Entropy",
    category: "statistics-probability",
    complexity: { time: "O(n * d log d)", space: "O(d!)" },
    defaultInput: {
        data: [4, 7, 9, 10, 6, 11, 3, 1, 8, 5, 2, 12],
        order: 3,
        delay: 1,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set embedding dimension d and delay tau",
        "for each window position i",
        "read the d values at i, i+tau, ..., i+(d-1)tau",
        "rank them to form the ordinal pattern",
        "increment the count of that pattern",
        "convert counts to relative frequencies",
        "compute the normalized permutation entropy",
        "done: report the entropy",
    ],
};

export default module;
