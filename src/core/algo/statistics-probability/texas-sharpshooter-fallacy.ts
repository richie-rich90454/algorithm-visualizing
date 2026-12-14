/**
 * texas-sharpshooter-fallacy.ts - Texas Sharpshooter Fallacy
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Texan fires at a barn wall, then paints a bullseye around the tightest
 * cluster of holes and calls himself a sharpshooter. In statistics the same
 * trick is choosing the window, subgroup, or hypothesis after looking at the
 * data. This module slides a fixed window over a binary sequence, finds the
 * densest window, and reports two p-values: the naive one that pretends the
 * window was chosen in advance, and a Bonferroni-corrected one that accounts
 * for every window it could have picked.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one constant-time update per window
 *   Space: O(n) for the displayed bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per observation, height one for a hit and zero for a miss.
 *   - The window under examination is YELLOW (comparing).
 *   - The best window found so far is PINK (pivot).
 *   - Ones outside the windows are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the window sweep is a fixed sliding sum.
 *   - The naive p-value is exact for a pre-registered window.
 *   - The corrected p-value is conservative, capped at one.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface ShooterInput {
    bits?: number[];
    window?: number;
}

const DEFAULT_BITS = [0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0];
const DEFAULT_WINDOW = 5;

/**
 * Exact upper tail of a Binomial(trials, 1/2) distribution.
 *
 * @param trials Number of fair coin flips.
 * @param atLeast Smallest sum counted.
 * @returns P(sum >= atLeast).
 */
function binomialTail(trials: number, atLeast: number): number {
    if (atLeast <= 0) return 1;
    if (atLeast > trials) return 0;
    let combination = 1;
    let tail = 0;
    for (let i = 0; i <= trials; i += 1) {
        if (i >= atLeast) tail += combination;
        combination = (combination * (trials - i)) / (i + 1);
    }
    return Math.min(1, tail / 2 ** trials);
}

/**
 * Build the observation bars.
 *
 * @param bits The binary observations.
 * @param windowStart Start of the window under examination, or -1.
 * @param bestStart Start of the best window found so far.
 * @param window Window length.
 */
function makeBars(
    bits: number[],
    windowStart: number,
    bestStart: number,
    window: number,
): VisualEntity[] {
    return bits.map((bit, index) => {
        let state: EntityState = bit === 1 ? "visited" : "idle";
        if (index >= bestStart && index < bestStart + window) state = "pivot";
        if (windowStart >= 0 && index >= windowStart && index < windowStart + window)
            state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String(bit),
            value: bit,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index,
                bit,
                inWindow: windowStart >= 0 && index >= windowStart && index < windowStart + window,
                inBest: index >= bestStart && index < bestStart + window,
            },
        };
    });
}

/**
 * The Texas Sharpshooter generator.
 *
 * @param input Either a configuration object or malformed data.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ShooterInput | null) ?? {};
    const source = Array.isArray(task.bits) && task.bits.length > 0 ? task.bits : DEFAULT_BITS;
    const bits = source.slice(0, 64).map((value) => (Number(value) >= 0.5 ? 1 : 0));
    const n = bits.length;
    const window =
        typeof task.window === "number"
            ? Math.max(1, Math.min(n, Math.floor(task.window)))
            : Math.min(DEFAULT_WINDOW, n);
    const windows = n - window + 1;

    let step = 0;
    let best = 0;
    let bestStart = 0;
    let naiveP = 1;
    let correctedP = 1;

    const frame = (
        windowStart: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(bits, windowStart, bestStart, window),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { windowSize: window, windows, best, bestStart, ...extra },
    });

    yield frame(
        -1,
        `Read ${n} observation(s); the window has length ${window}, so there are ${windows} possible windows.`,
        0,
    );
    yield frame(-1, `Set best <- 0 and bestStart <- 0 before sliding.`, 1);
    yield frame(-1, `Slide the window from start 0 to ${windows - 1}.`, 2);

    let windowSum: number = bits.slice(0, window).reduce((sum: number, bit) => sum + bit, 0);
    for (let start = 0; start < windows; start += 1) {
        if (start > 0) {
            windowSum += (bits[start + window - 1] ?? 0) - (bits[start - 1] ?? 0);
        }
        if (windowSum > best) {
            best = windowSum;
            bestStart = start;
        }
        yield frame(
            start,
            `Window ${start}..${start + window - 1} has sum ${windowSum}; the best so far is ${best} at ${bestStart}.`,
            3,
            { currentStart: start, currentSum: windowSum },
        );
    }

    naiveP = binomialTail(window, best);
    yield frame(
        bestStart,
        `A pre-registered window with ${best} of ${window} hits has p = P(Bin(${window}, 1/2) >= ${best}) = ${naiveP.toFixed(6)}.`,
        4,
        { naiveP },
    );

    correctedP = Math.min(1, naiveP * windows);
    yield frame(
        bestStart,
        `Multiply by the ${windows} windows that were searched: corrected p = ${correctedP.toFixed(6)}.`,
        5,
        { naiveP, correctedP },
    );

    const significantNaive = naiveP < 0.05;
    const significantCorrected = correctedP < 0.05;
    yield frame(
        bestStart,
        significantNaive && !significantCorrected
            ? `Done: the cluster looks significant at 0.05 only if you forget that you picked it after seeing the data.`
            : `Done: naive p = ${naiveP.toFixed(6)}, corrected p = ${correctedP.toFixed(6)}.`,
        6,
        { naiveP, correctedP, significantNaive, significantCorrected },
    );
}

/** The Texas Sharpshooter Fallacy module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Texan fires at a barn wall, then paints a bullseye around the tightest cluster of holes and calls himself a sharpshooter. In statistics the same trick is choosing the window, subgroup, or hypothesis after looking at the data. The cluster is real, but the p-value that ignores the search is not.",
        invariants: [
            "best is the maximum window sum over all windows examined so far.",
            "bestStart is a window that attains best.",
            "The naive p-value assumes the winning window was chosen in advance.",
            "The corrected p-value accounts for all m windows.",
        ],
        correctness:
            "The sliding window maintains the exact sum of each length-w window, so after the sweep best is the true maximum and bestStart witnesses it. Under the null that each observation is an independent fair coin, a fixed window's sum is Binomial(w, 1/2), so the naive tail probability is exact for a pre-registered window. Because the winner was chosen as the maximum of m dependent windows, the naive value is optimistic; Bonferroni bounds the family-wise error by m times the naive value, capped at one. The default example is built so the naive test rejects at 0.05 while the corrected test does not.",
        complexityRationale:
            "Sliding the window adds one observation and removes one, so each of the n-w+1 windows costs constant time, for O(n) total. Storing the observations and the displayed bars is O(n).",
        uses: [
            "Explaining multiple comparisons and post-hoc subgroup analysis",
            "Critiquing p-hacking and cluster selection in A/B tests",
            "Teaching why pre-registration matters",
        ],
        references: [
            "Wikipedia, Texas sharpshooter fallacy",
            "Wasserstein and Lazar, The ASA Statement on p-Values (2016)",
            "Bonferroni, Teoria statistica delle classi e calcolo delle probabilita (1936)",
        ],
        workedExample:
            "With 20 observations, window 5, and a run of five ones at indices 4 through 8, the best sum is 5. A pre-registered window would give p = 1/32 about 0.031, but there are 16 windows, so the corrected value is 16/32 = 0.5. The cluster is exactly what noise produces when you look everywhere.",
    },
    id: "texas-sharpshooter-fallacy",
    name: "Texas Sharpshooter Fallacy",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: [...DEFAULT_BITS], window: DEFAULT_WINDOW },
    visualType: "array",
    run,
    pseudocode: [
        "read the n observations and the window size w",
        "set best <- 0 and bestStart <- 0",
        "for each window start s from 0 to n-w",
        "compute the window sum; if it exceeds best, update best and bestStart",
        "set the naive p-value to P(Bin(w, 1/2) >= best)",
        "multiply by the number of windows m = n-w+1 for the corrected p-value",
        "done: report both p-values and whether the cluster survives",
    ],
};

export default module;
