/**
 * cpg-island-detection.ts – CpG Island Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CpG dinucleotides are depleted in most of a vertebrate genome because a
 * methylated C mutates to T, but dense clusters called CpG islands survive near
 * gene promoters. A sliding window is scored by its GC content and by the
 * observed-to-expected ratio of CG dinucleotides, where the expectation assumes
 * independent bases. Windows passing both thresholds are merged into islands.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · w) – n window starts, each rescanned naively for w characters
 *   Space: O(n) – one summary per window
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per window, with height equal to the observed/expected ratio.
 *   - Qualifying windows are GREEN; the window under study is YELLOW.
 *   - The final frame keeps only the windows that form islands.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The ratio is zero when no C or no G is present.
 *   - A window qualifies only when both thresholds hold.
 *   - Merged islands are maximal runs of consecutive qualifying windows.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SEQUENCE = "ATATATATATCGCGCGCGGATTAATTAATTGCGCGCGCGC";
const DEFAULT_WINDOW = 10;
const GC_THRESHOLD = 0.5;
const RATIO_THRESHOLD = 0.6;

interface WindowSummary {
    start: number;
    gc: number;
    observed: number;
    expected: number;
    ratio: number;
    qualifies: boolean;
}

function countOf(window: string, character: string): number {
    let count = 0;
    for (const current of window) if (current === character) count += 1;
    return count;
}

function countCpG(window: string): number {
    let count = 0;
    for (let index = 0; index + 1 < window.length; index += 1) {
        if (window[index] === "C" && window[index + 1] === "G") count += 1;
    }
    return count;
}

function makeBars(
    summaries: WindowSummary[],
    total: number,
    current: number,
    states: Map<number, EntityState>,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (let index = 0; index < total; index += 1) {
        const summary = summaries[index];
        bars.push({
            id: `bar-${index}`,
            type: "bar",
            label: summary ? String(summary.start) : "·",
            value: summary ? summary.ratio : 0,
            state:
                states.get(index) ??
                (index === current
                    ? "comparing"
                    : summary
                      ? summary.qualifies
                          ? "sorted"
                          : "idle"
                      : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: summary ? summary.ratio : 0,
            metadata: { index, start: summary?.start ?? -1 },
        });
    }
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: string; window?: number } | null) ?? {};
    const sequence = (task.sequence ?? DEFAULT_SEQUENCE).toUpperCase().replace(/[^ACGT]/g, "");
    const window = Math.max(1, Math.floor(task.window ?? DEFAULT_WINDOW));
    const total = Math.max(0, sequence.length - window + 1);
    const summaries: WindowSummary[] = [];

    let step = 0;
    const snap = (
        description: string,
        line: number,
        current: number,
        states: Map<number, EntityState> = new Map(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(summaries, total, current, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            sequenceLength: sequence.length,
            window,
            windows: summaries.length,
            islands: 0,
            ...meta,
        },
    });

    yield snap(
        `Scan a ${sequence.length}-base sequence with a window of ${window}; ${total} window(s) fit.`,
        0,
        -1,
    );

    if (total === 0) {
        yield snap(
            "The sequence is shorter than the window, so there is nothing to scan.",
            7,
            -1,
            new Map(),
            {
                islands: 0,
                islandRanges: [],
            },
        );
        return;
    }

    for (let start = 0; start < total; start += 1) {
        yield snap(`Window starting at ${start}.`, 1, start, new Map([[start, "comparing"]]));

        const text = sequence.slice(start, start + window);
        const c = countOf(text, "C");
        const g = countOf(text, "G");
        const gc = (c + g) / window;
        const observed = countCpG(text);
        const expected = (c * g) / window;
        const ratio = expected > 0 ? observed / expected : 0;
        const qualifies = gc >= GC_THRESHOLD && ratio >= RATIO_THRESHOLD;
        const summary: WindowSummary = { start, gc, observed, expected, ratio, qualifies };
        summaries.push(summary);
        const highlight = new Map<number, EntityState>([[start, "comparing"]]);

        yield snap(
            `GC content is (${c} + ${g}) / ${window} = ${gc.toFixed(3)}.`,
            2,
            start,
            highlight,
            {
                start,
                c,
                g,
                gc: Number(gc.toFixed(6)),
            },
        );

        yield snap(`Observed CG dinucleotides: ${observed}.`, 3, start, highlight, {
            start,
            observed,
        });

        yield snap(
            `Expected CG if bases were independent: ${c} · ${g} / ${window} = ${expected.toFixed(3)}.`,
            4,
            start,
            highlight,
            { start, expected: Number(expected.toFixed(6)) },
        );

        yield snap(`Observed/expected ratio is ${ratio.toFixed(3)}.`, 5, start, highlight, {
            start,
            ratio: Number(ratio.toFixed(6)),
        });

        yield snap(
            qualifies
                ? `Window ${start} qualifies: GC ${gc.toFixed(2)} ≥ 0.5 and ratio ${ratio.toFixed(2)} ≥ 0.6.`
                : `Window ${start} does not qualify: GC ${gc.toFixed(2)}, ratio ${ratio.toFixed(2)}.`,
            6,
            start,
            new Map<number, EntityState>([[start, qualifies ? "sorted" : "error"]]),
            { start, qualifies },
        );
    }

    const islandRanges: Array<[number, number]> = [];
    let runStart = -1;
    for (let index = 0; index < summaries.length; index += 1) {
        const qualifies = (summaries[index] as WindowSummary).qualifies;
        if (qualifies && runStart < 0) runStart = index;
        if (!qualifies && runStart >= 0) {
            islandRanges.push([
                (summaries[runStart] as WindowSummary).start,
                (summaries[index - 1] as WindowSummary).start + window - 1,
            ]);
            runStart = -1;
        }
    }
    if (runStart >= 0) {
        islandRanges.push([
            (summaries[runStart] as WindowSummary).start,
            (summaries[summaries.length - 1] as WindowSummary).start + window - 1,
        ]);
    }

    const finalStates = new Map<number, EntityState>();
    summaries.forEach((summary, index) =>
        finalStates.set(index, summary.qualifies ? "path" : "idle"),
    );
    yield snap(
        `Done: ${islandRanges.length} CpG island(s): ${islandRanges.map(([from, to]) => `${from}..${to}`).join(", ") || "none"}.`,
        7,
        -1,
        finalStates,
        { islands: islandRanges.length, islandRanges },
    );
}

const module: AlgorithmModule = {
    id: "cpg-island-detection",
    name: "CpG Island Detection",
    category: "computational-biology",
    complexity: { time: "O(n·w)", space: "O(n)" },
    defaultInput: { sequence: DEFAULT_SEQUENCE, window: DEFAULT_WINDOW },
    visualType: "array",
    run,
    pseudocode: [
        "read sequence S and window length w",
        "for each window start i from 0 to |S| − w",
        "GC ← (count C + count G) / w",
        "observed ← number of CG dinucleotides in the window",
        "expected ← count C · count G / w",
        "ratio ← observed / expected, or 0 when expected is 0",
        "mark the window as an island when GC ≥ 0.5 and ratio ≥ 0.6",
        "merge consecutive marked windows; done: report the islands",
    ],
    education: {
        intuition:
            "In a random stretch of DNA the dinucleotide CG should appear roughly as often as the product of the C and G frequencies predicts. Methylation and mutation suppress it almost everywhere, so a window where CG is at least as common as expected, and which is also GC rich, is a strong signal of a CpG island. Sliding the window and joining adjacent hits turns a per-window score into genomic regions.",
        invariants: [
            "The ratio is nonnegative and is zero exactly when no C or no G is present.",
            "A window is marked only if both the GC and the ratio thresholds hold.",
            "Each island is a maximal run of consecutive marked windows.",
        ],
        correctness:
            "Assuming independent bases, the probability of a C followed by a G is (c/w)(g/w), so a window of length w expects c·g/w CG dinucleotides. Dividing the observed count by that expectation normalizes for local base composition, which is why the ratio rather than the raw count is thresholded. The GC condition removes AT-rich windows where a few CG dinucleotides would inflate the ratio. Scanning windows in order and extending a run while the mark is true produces exactly the maximal runs, which is the definition of an island.",
        complexityRationale:
            "There are n - w + 1 windows and each is scanned for w characters, so the time is O(nw). One summary per window is stored, giving O(n) space. With incremental counts the time would drop to O(n), at the cost of more bookkeeping.",
        uses: [
            "Annotating promoters and housekeeping genes",
            "Studying DNA methylation and epigenetic regulation",
            "Comparing CpG island density across species",
            "Teaching sliding-window statistics on genomic data",
        ],
        references: [
            "M. Gardiner-Garden and M. Frommer, CpG islands in vertebrate genomes, Journal of Molecular Biology 196 (1987)",
            "R. S. Illingworth and A. P. Bird, CpG islands – 'a rough guide', FEBS Letters 583 (2009)",
            "P. Jones, Functions of DNA methylation: islands, start sites, gene bodies and beyond, Nature Reviews Genetics (2012)",
        ],
        workedExample:
            "In the window CGCGCGCGGC the counts are C = 5 and G = 5, so GC = 1.0. There are four CG dinucleotides and the expected count is 5·5/10 = 2.5, giving ratio 1.6. Both thresholds are met, so the window is marked. A window of ATATATATAT has C = G = 0, so the expected count is zero, the ratio is defined as zero, and it is never marked.",
    },
};

export default module;
