/**
 * count-number-of-texts.ts - Count Number of Texts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * On a phone keypad the digits 2-6 and 8 carry three letters, while 7 and 9
 * carry four. A run of L identical digits can be grouped into letters in as
 * many ways as L can be written as an ordered sum of parts of size at most c,
 * the letter count of that key:
 *
 *   ways[0] = 1
 *   ways[t] = sum of ways[t-s] for s = 1..min(c, t)
 *
 * Different runs are independent, so the total number of messages is the
 * product of ways[L] over runs.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n digits
 *   Space: O(n) for the working arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are digit runs, columns are lengths t within a run.
 *   - The entry being computed is YELLOW (comparing).
 *   - The entries it sums are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A run of L on a three-letter key follows the tribonacci recurrence.
 *   - A run of L on a four-letter key follows the tetranacci recurrence.
 *   - Digits 0 and 1 carry no letters, so any run of them contributes zero.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Letter count for each keypad digit. */
const LETTERS: Record<string, number> = {
    "2": 3, "3": 3, "4": 3, "5": 3, "6": 3,
    "7": 4, "8": 3, "9": 4,
};

interface Run {
    digit: string;
    length: number;
    letters: number;
}

/**
 * Render the per-run ways table as grid cells.
 *
 * @param table Row r holds ways[t] for run r; -1 marks a slot past its length.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities for the grid layout.
 */
function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const line = table[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col] ?? -1;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "" : String(value),
                value,
                state: value < 0 ? "idle" : states.get(`${row},${col}`) ?? "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The text-count generator.
 *
 * @param input `{ digits }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { digits?: string } | null) ?? {};
    const raw = typeof task.digits === "string" && task.digits.length > 0 ? task.digits : "22233";
    const digits = raw.replace(/[^0-9]/g, "").slice(0, 16) || "22233";
    const runs: Run[] = [];
    for (const digit of digits) {
        const last = runs[runs.length - 1];
        if (last && last.digit === digit) {
            last.length += 1;
        } else {
            runs.push({ digit, length: 1, letters: LETTERS[digit] ?? 0 });
        }
    }
    const maxLength = runs.reduce((acc, run) => Math.max(acc, run.length), 0);
    const table: number[][] = runs.map(() => new Array<number>(maxLength + 1).fill(-1));
    runs.forEach((run, r) => {
        table[r]![0] = 1;
        for (let t = run.length + 1; t <= maxLength; t += 1) table[r]![t] = -1;
    });
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Set up ways[0] = 1 for every run: an empty run produces one empty message. Digits are "${digits}".`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { digits, runs: runs.length, maxLength },
    };
    step += 1;

    let total = 1;
    for (let r = 0; r < runs.length; r += 1) {
        const run = runs[r]!;
        const c = run.letters;
        const ways: number[] = new Array<number>(run.length + 1).fill(0);
        ways[0] = 1;
        table[r]![0] = 1;

        yield {
            stepNumber: step,
            entities: makeCells(table, new Map([[`${r},0`, "comparing"]])),
            edges: [],
            description: `Run ${r}: "${run.digit}" repeated ${run.length} times, a key with ${c} letters.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { run: r, digit: run.digit, length: run.length, letters: c },
        };
        step += 1;

        for (let t = 1; t <= run.length; t += 1) {
            const states = new Map<string, EntityState>([[`${r},${t}`, "comparing"]]);
            let sum = 0;
            for (let s = 1; s <= Math.min(c, t); s += 1) {
                sum += ways[t - s] ?? 0;
                if (t - s >= 0) states.set(`${r},${t - s}`, "highlight");
            }
            ways[t] = sum;
            table[r]![t] = sum;
            yield {
                stepNumber: step,
                entities: makeCells(table, states),
                edges: [],
                description:
                    c === 0
                        ? `ways[${t}] = 0 because digit "${run.digit}" has no letters.`
                        : `ways[${t}] = ${Array.from({ length: Math.min(c, t) }, (_, s) => ways[t - s - 1] ?? 0).join(" + ")} = ${sum}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { run: r, t, value: sum },
            };
            step += 1;
        }

        const contribution = ways[run.length] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(table, new Map([[`${r},${run.length}`, "sorted"]])),
            edges: [],
            description: `Run ${r} contributes ways[${run.length}] = ${contribution} messages.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { run: r, contribution },
        };
        step += 1;

        total *= contribution;
        yield {
            stepNumber: step,
            entities: makeCells(table, new Map([[`${r},${run.length}`, "sorted"]])),
            edges: [],
            description: `Multiply the independent runs: total = ${total}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { run: r, total },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(table),
        edges: [],
        description: `Done: "${digits}" can be read as ${total} different text messages.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { digits, answer: total },
    };
}

/** The text-count module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-number-of-texts",
    name: "Count Number of Texts",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { digits: "22233" },
    visualType: "grid",
    run,
    pseudocode: [
        "set up ways[0] <- 1: an empty run has exactly one message",
        "split the digits into maximal runs of equal digits",
        "for a run of length L on a key with c letters, for t <- 1 to L: ways[t] <- sum of ways[t-s] for s <- 1..min(c,t)",
        "the run contributes ways[L] possible messages",
        "total <- total * ways[L] for every run",
        "answer <- total",
    ],
    education: {
        intuition:
            "Pressing the same key several times builds one letter, and a new letter starts when the group changes. So a run of L presses is a composition of L into parts no larger than the key's letter count, and separate runs multiply because their letters are chosen independently.",
        invariants: [
            "ways[t] counts the messages for exactly t presses of one key.",
            "Every part has size at most c, the number of letters on that key.",
            "Runs use different digits, so their message sets are independent.",
        ],
        correctness:
            "The last letter of a message for t presses uses s presses for some 1 <= s <= min(c, t), and removing it leaves a message for t - s presses. This is a bijection, so ways[t] is the sum of ways[t-s]. The base ways[0] = 1 covers the empty message. Multiplying the counts over runs is valid because a full message is uniquely the concatenation of one message from each run.",
        complexityRationale:
            "Each run of length L does at most L*c additions and the run lengths sum to n, so the time is O(n). The ways array for one run is O(L) and processing is sequential, giving O(n) working space; the displayed table keeps one row per run and is O(runs * longest run) at worst.",
        uses: [
            "Counting ambiguous keypad or T9 inputs",
            "Modeling sequences of repeated symbols with a bounded group size",
            "Teaching run decomposition followed by independent DP",
        ],
        references: [
            "LeetCode problem 2266, Count Number of Texts",
            "The tribonacci numbers, OEIS A000073, the three-letter case",
            "The tetranacci numbers, OEIS A000078, the four-letter case",
        ],
        workedExample:
            'For "22233": the run "222" has compositions 3, 2+1, 1+2, 1+1+1, so 4 messages; "33" has 2 and 1+1, so 2. The total is 4 * 2 = 8.',
    },
};

export default module;
