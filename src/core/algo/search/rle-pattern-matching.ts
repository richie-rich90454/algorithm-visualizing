/**
 * rle-pattern-matching.ts - Pattern matching on run-length encoded text
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Run-length encoding stores a text as pairs (character, count). Expanding it
 * just to search for a pattern throws away the compression, so this module
 * compares the pattern directly against the runs. At a candidate start it walks
 * the pattern and the runs together: when the pattern agrees with the current
 * run, it jumps over the smaller of the run remainder and the length of the
 * pattern stretch that repeats that run character, then moves to the next run
 * only when the position crosses a boundary. A mismatch ends the alignment
 * early, and a full pattern match records the start position.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * m) worst case, with N the expanded length and m the pattern
 *          length; each jump consumes at least one character
 *   Space: O(r) for the run starts and O(1) working state, r = number of runs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One box per run, labeled character times count.
 *   - The run under the cursor is YELLOW (comparing) and runs overlapping the
 *     current window are PINK (highlight).
 *   - Runs touched by a recorded match turn GREEN (sorted).
 *   - The pattern is drawn after a separator, one box per character.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The text is never expanded, so a run of a million characters costs one
 *     comparison.
 *   - Every start position in the expanded text is still examined, so no
 *     occurrence is missed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_RUNS = [
    { char: "a", count: 3 },
    { char: "b", count: 2 },
    { char: "a", count: 4 },
    { char: "c", count: 1 },
];
const DEFAULT_PATTERN = "aa";
const MAX_RUNS = 6;
const MAX_COUNT = 6;
const MAX_PATTERN = 6;

interface Run {
    char: string;
    count: number;
}

interface RleInput {
    runs?: Array<{ char?: string; count?: number }>;
    pattern?: string;
}

interface RleView {
    start: number;
    matchedPattern: number;
    run: number;
    matchedRuns: Set<number>;
}

/** Build one box per run, a separator, then one box per pattern character. */
function makeEntities(
    runs: Run[],
    starts: number[],
    pattern: string,
    view: RleView,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    runs.forEach((run, index) => {
        const end = (starts[index] ?? 0) + run.count;
        let state: EntityState = "idle";
        if (index === view.run) state = "comparing";
        else if (view.matchedRuns.has(index)) state = "sorted";
        else if (
            view.start >= 0 &&
            view.start < end &&
            view.start + pattern.length > (starts[index] ?? 0)
        ) {
            state = "highlight";
        }
        entities.push({
            id: `run-${index}`,
            type: "character" as const,
            label: `${run.char}\u00d7${run.count}`,
            value: run.char,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                kind: "run",
                run: index,
                char: run.char,
                count: run.count,
                start: starts[index] ?? 0,
            },
        });
    });
    entities.push({
        id: "sep",
        type: "character" as const,
        label: "\u007c",
        value: "|",
        state: "idle" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { kind: "separator" },
    });
    for (let index = 0; index < pattern.length; index += 1) {
        let state: EntityState = "idle";
        if (index < view.matchedPattern) state = "sorted";
        else if (index === view.matchedPattern) state = "comparing";
        entities.push({
            id: `pat-${index}`,
            type: "character" as const,
            label: pattern[index] ?? "",
            value: pattern[index] ?? "",
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { kind: "pattern", index },
        });
    }
    return entities;
}

/** The run-length encoded pattern matching generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RleInput | null) ?? {};
    const rawRuns = Array.isArray(task.runs) ? task.runs : DEFAULT_RUNS;
    let runs: Run[] = rawRuns.slice(0, MAX_RUNS).map((entry) => {
        const char =
            typeof entry?.char === "string" && entry.char.length > 0 ? (entry.char[0] ?? "a") : "a";
        const count =
            typeof entry?.count === "number" && Number.isFinite(entry.count)
                ? Math.min(MAX_COUNT, Math.max(1, Math.floor(entry.count)))
                : 1;
        return { char, count };
    });
    if (runs.length === 0) runs = DEFAULT_RUNS.map((entry) => ({ ...entry }));
    const pattern = (typeof task.pattern === "string" ? task.pattern : DEFAULT_PATTERN).slice(
        0,
        MAX_PATTERN,
    );
    const m = pattern.length;

    const starts: number[] = [];
    let total = 0;
    for (const item of runs) {
        starts.push(total);
        total += item.count;
    }

    const matches: number[] = [];
    const matchedRuns = new Set<number>();
    let comparisons = 0;
    let step = 0;

    const view: RleView = { start: -1, matchedPattern: 0, run: -1, matchedRuns };
    const frame = (
        codeLineNumber: number,
        description: string,
        meta: Record<string, number | string | number[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(runs, starts, pattern, view),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(
        0,
        `Searching for "${pattern}" in ${runs.length} run(s) totaling ${total} character(s).`,
        {
            pattern,
            runs: runs.length,
            total,
            matches: [...matches],
        },
    );
    yield frame(1, `Run starts are [${starts.join(", ")}].`, {
        starts,
        total,
        matches: [...matches],
    });

    let r = 0;
    yield frame(2, "The run pointer starts at the first run.", {
        run: r,
        matches: [...matches],
    });

    if (m === 0 || m > total) {
        yield frame(
            3,
            m === 0
                ? "The pattern is empty, so no position is reported."
                : "The pattern is longer than the text, so no position is reported.",
            {
                matches: [],
                total,
            },
        );
        return;
    }

    for (let s = 0; s + m <= total; s += 1) {
        while (r + 1 < runs.length && s >= (starts[r + 1] ?? 0)) r += 1;
        view.start = s;
        view.run = r;
        yield frame(3, `Candidate start ${s}.`, { start: s, run: r, matches: [...matches] });
        yield frame(4, `Run ${r} covers start ${s}.`, { start: s, run: r, matches: [...matches] });
        let k = 0;
        let pos = s;
        let q = r;
        view.matchedPattern = k;
        view.run = q;
        yield frame(4, `Reset the pattern cursor k to 0 and the text position to ${s}.`, {
            start: s,
            k,
            pos,
            run: q,
            matches: [...matches],
        });

        while (k < m) {
            const current = runs[q];
            if (current === undefined) break;
            comparisons += 1;
            view.matchedPattern = k;
            view.run = q;
            yield frame(
                5,
                `Compare run ${q} ("${current.char}") with pattern[${k}] = "${pattern[k]}".`,
                {
                    start: s,
                    k,
                    pos,
                    run: q,
                    comparisons,
                    matches: [...matches],
                },
            );
            if (current.char !== pattern[k]) break;

            const remaining = (starts[q] ?? 0) + current.count - pos;
            let same = 0;
            while (k + same < m && pattern[k + same] === current.char) same += 1;
            const jump = Math.min(remaining, same);
            yield frame(
                5,
                `Jump ${jump} character(s): the run has ${remaining} left and ${same} pattern character(s) agree.`,
                {
                    start: s,
                    k,
                    pos,
                    run: q,
                    jump,
                    matches: [...matches],
                },
            );

            k += jump;
            pos += jump;
            yield frame(5, `Advance to k = ${k} and position ${pos}.`, {
                start: s,
                k,
                pos,
                run: q,
                matches: [...matches],
            });

            while (q + 1 < runs.length && pos >= (starts[q + 1] ?? 0)) q += 1;
            view.run = q;
            yield frame(5, `The run pointer is now ${q}.`, {
                start: s,
                k,
                pos,
                run: q,
                matches: [...matches],
            });
        }

        if (k === m) {
            matches.push(s);
            runs.forEach((item, index) => {
                const begin = starts[index] ?? 0;
                if (begin < s + m && begin + item.count > s) matchedRuns.add(index);
            });
            view.matchedPattern = m;
            yield frame(6, `Pattern matches at start ${s}; record it.`, {
                start: s,
                k,
                matches: [...matches],
            });
        }
    }

    yield frame(6, `Done: ${matches.length} match(es) at ${matches.join(", ") || "no position"}.`, {
        matches: [...matches],
        total,
        comparisons,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A run-length encoded text stores long stretches of one character as a single pair. Searching it should exploit that: compare the pattern against the current run and, while they agree, skip over a whole stretch at once instead of visiting each character. Only when the alignment crosses a run boundary does the search move to the next pair.",
        invariants: [
            "At every step k characters of the pattern have matched the text positions from s up to pos.",
            "pos stays inside the run q and never passes s + m.",
            "The run pointer q never moves backward within one alignment.",
            "A start is recorded exactly when all m pattern characters matched.",
        ],
        correctness:
            "For a fixed start s, the inner loop consumes text characters from s while they equal the corresponding pattern characters. Each jump is the largest step that stays inside the current run, inside the pattern, and inside a stretch of pattern characters equal to that run's character, so no matching character is skipped and no mismatching character is accepted. The loop ends with k = m exactly when the whole pattern matched, so recording s is correct. The outer loop tries every s from 0 to N - m, so every occurrence is found and no false start is recorded.",
        complexityRationale:
            "The outer loop runs N - m + 1 times. Inside one alignment each iteration advances pos by at least one and q is monotone, so there are at most m iterations; the total is O(N * m) time. The run starts need O(r) space and the working variables are constant, so auxiliary space is O(r) with r runs, independent of the counts.",
        uses: [
            "Searching compressed logs and archives without decompression",
            "Finding repeats in run-rich genome assemblies",
            "Scanning compressed network payloads for byte signatures",
        ],
        references: [
            "Mäkinen, Navarro, and Ukkonen, Approximate Matching of Run-Length Compressed Strings, Algorithmica 35(4), 2003",
            "Crochemore and Rytter, Text Algorithms, Oxford University Press",
            "Navarro, Compact Data Structures, Cambridge University Press",
        ],
        workedExample:
            "Runs a3 b2 a4 c1 expand to aaabbaaaac and the pattern is aa. Starts 0 and 1 match inside the first run, start 2 jumps one character to position 3 and then mismatches b against a, start 4 mismatches b at once, and starts 5, 6, and 7 match inside the long a run. The recorded positions are 0, 1, 5, 6, and 7.",
    },
    id: "rle-pattern-matching",
    name: "Run-Length Encoded Pattern Matching",
    category: "searching",
    complexity: { time: "O(N*m)", space: "O(r)" },
    defaultInput: { runs: DEFAULT_RUNS, pattern: DEFAULT_PATTERN },
    visualType: "text",
    run,
    pseudocode: [
        "given runs (c1,n1)...(cr,nr) and pattern P of length m",
        "compute runStart[r] from prefix sums; let N be the total length",
        "r ← 0, the run containing the first position",
        "for each candidate start s ← 0 to N-m:",
        "    advance r while s lies past the end of run r; k ← 0; pos ← s; q ← r",
        "    while k < m and the character of run q equals P[k]: jump ← min(run remaining, matching stretch); k += jump; pos += jump; advance q while pos lies past the end of run q",
        "    if k = m record s as a match; after the loop return the recorded positions",
    ],
};

export default module;
