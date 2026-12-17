/**
 * celebrity-search.ts - The Celebrity Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A party has n people. A celebrity is known by everyone else but knows
 * nobody. The only available test is `knows(i, j)`, an n by n boolean matrix.
 * Checking every pair naively costs O(n²) tests. Elimination does it with
 * n - 1 tests: keep a candidate and walk down the line. If the candidate knows
 * the next person, the candidate cannot be the celebrity, so the next person
 * becomes the candidate; otherwise the next person cannot be the celebrity.
 * One pass leaves a single candidate, which is then verified with 2(n - 1)
 * further tests.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) tests - n - 1 for elimination plus 2(n - 1) for verification
 *   Space: O(1) - only the candidate index
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are the knows matrix; 1 means "knows", 0 means "does not know".
 *   - The candidate's row and column are PINK (highlight).
 *   - The cell under test is YELLOW (comparing); a passed check is GREEN
 *     (sorted); a failed check is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At most one celebrity can exist, because two celebrities would each
 *     have to know the other.
 *   - The matrix diagonal is ignored (nobody "knows" themselves here).
 *   - A single person is trivially the celebrity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    knows: [
        [false, true, false, false],
        [false, false, false, false],
        [false, true, false, false],
        [false, true, false, false],
    ],
};

function makeCells(knows: boolean[][], states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < knows.length; row += 1) {
        const values = knows[row] as boolean[];
        for (let col = 0; col < values.length; col += 1) {
            const value = values[col] ? 1 : 0;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { knows?: boolean[][] } | null) ?? {};
    const knows = Array.isArray(task.knows)
        ? task.knows.map((row) => row.map((value) => Boolean(value)))
        : DEFAULT_INPUT.knows;
    const n = knows.length;
    const knowsAt = (a: number, b: number): boolean => Boolean(knows[a]?.[b]);

    let step = 0;
    let candidate = 0;
    let comparisons = 0;
    let celebrity = -1;

    const frame = (
        description: string,
        line: number,
        overrides: Map<string, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        for (let i = 0; i < n; i += 1) {
            states.set(`${candidate},${i}`, "highlight");
            states.set(`${i},${candidate}`, "highlight");
        }
        overrides.forEach((state, key) => states.set(key, state));
        return {
            stepNumber: step,
            entities: makeCells(knows, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { n, candidate, comparisons, celebrity, ...extra },
        };
    };

    yield frame("Initial knows matrix - candidate is person 0.", 0);
    step += 1;

    for (let i = 1; i < n; i += 1) {
        comparisons += 1;
        const candidateKnows = knowsAt(candidate, i);
        yield frame(
            `Does candidate ${candidate} know person ${i}? ${candidateKnows ? "yes" : "no"}.`,
            1,
            new Map<string, EntityState>([[`${candidate},${i}`, "comparing"]]),
            { i },
        );
        step += 1;

        if (candidateKnows) {
            const previous = candidate;
            candidate = i;
            yield frame(
                `Candidate ${previous} knows ${i}, so ${previous} is eliminated - person ${i} becomes the candidate.`,
                2,
                new Map<string, EntityState>([[`${i},${i}`, "highlight"]]),
                { i },
            );
            step += 1;
        }
    }

    yield frame(`Elimination finished - exactly one candidate remains: person ${candidate}.`, 3);
    step += 1;

    let failed = false;
    const checkStates = new Map<string, EntityState>();
    for (let i = 0; i < n; i += 1) {
        if (i === candidate) continue;

        comparisons += 1;
        const candidateKnows = knowsAt(candidate, i);
        yield frame(
            `Verify: does candidate ${candidate} know person ${i}? ${candidateKnows ? "yes" : "no"} (must be no).`,
            4,
            new Map<string, EntityState>([
                [`${candidate},${i}`, candidateKnows ? "error" : "sorted"],
            ]),
            { i },
        );
        step += 1;
        if (candidateKnows) failed = true;

        comparisons += 1;
        const knowsCandidate = knowsAt(i, candidate);
        yield frame(
            `Verify: does person ${i} know candidate ${candidate}? ${knowsCandidate ? "yes" : "no"} (must be yes).`,
            5,
            new Map<string, EntityState>([
                [`${i},${candidate}`, knowsCandidate ? "sorted" : "error"],
            ]),
            { i },
        );
        step += 1;
        if (!knowsCandidate) failed = true;
        checkStates.set(`${i},${candidate}`, knowsCandidate ? "sorted" : "error");
    }

    celebrity = failed || n === 0 ? -1 : candidate;
    if (celebrity >= 0) {
        yield frame(`Every check passed - person ${candidate} is the celebrity.`, 6, checkStates);
        step += 1;
    }

    yield frame(
        celebrity >= 0
            ? `Done: the celebrity is person ${celebrity}.`
            : "Done: there is no celebrity.",
        7,
        checkStates,
    );
}

/** The Celebrity Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Ask one question at a time and throw away one person per answer. If A knows B, A is not the celebrity. If A does not know B, B is not the celebrity. So after comparing A and B exactly one of them is eliminated, and n - 1 questions leave a single survivor.",
        invariants: [
            "The candidate is the only person not yet eliminated.",
            "Every eliminated person has been proven unable to be the celebrity.",
            "At most one celebrity can exist in the whole matrix.",
        ],
        correctness:
            "Each test eliminates exactly one person: knows(A, B) eliminates A; not knows(A, B) eliminates B. Since every non-celebrity is eliminated by some test and no celebrity can ever be eliminated (a celebrity knows nobody and is known by everyone), the survivor is the only possible celebrity. Verification then confirms the two defining conditions, so the reported answer is exactly right.",
        complexityRationale:
            "The elimination loop performs n - 1 tests. Verification performs at most two tests per other person, 2(n - 1). Total is 3n - 3 = O(n) tests, and only a few counters are stored, so space is O(1).",
        uses: [
            "Trust and precedence elimination in networks",
            "Interview warm-up on invariant-based search",
            "Reducing pairwise checks with one-pass elimination",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th ed., Section 8.3 exercise",
            "LeetCode 277, Find the Celebrity",
        ],
        workedExample:
            "With four people where person 1 is known by 0, 2 and 3 and knows nobody: candidate 0 knows 1, so 1 becomes candidate; 1 knows neither 2 nor 3, so 1 survives. Verification finds that 1 knows nobody and everyone knows 1, so 1 is the celebrity.",
    },
    id: "celebrity-search",
    name: "Celebrity Search",
    category: "searching",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the n×n knows matrix; candidate ← 0",
        "for i ← 1 to n-1: if candidate knows i then candidate ← i",
        "a candidate that knows someone cannot be the celebrity",
        "after elimination exactly one candidate remains",
        "verify: for each other i: candidate must not know i",
        "verify: for each other i: i must know candidate",
        "if every check passes: candidate is the celebrity",
        "done: return the celebrity index, or -1",
    ],
};

export default module;
