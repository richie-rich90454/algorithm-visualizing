/**
 * tag-system.ts – Post Tag System Simulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A tag system is a tiny string machine. It has an alphabet, a deletion
 * number v, and a production word for each symbol. One step reads the first
 * symbol, appends its production to the end of the word, and deletes the first
 * v symbols. The process is completely deterministic, so it either halts when
 * fewer than v symbols remain or enters a cycle. Tag systems are powerful
 * enough to simulate Turing machines, so in general halting is undecidable;
 * this simulation detects halting and repeats for the chosen input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * L) – T steps, each touching a word of length L
 *   Space: O(T * L) for the words stored to detect a cycle
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row shows the current word.
 *   - The first v symbols, about to be deleted, are RED (error).
 *   - The first symbol being read is YELLOW (comparing).
 *   - The appended production is PINK (highlight).
 *   - A repeated word is RED (error); the halted word is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The word length changes by (production length - v) every step.
 *   - A repeated word means the future is exactly periodic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Render a word with one highlighted range.
 *
 * @param text Word to display.
 * @param from First highlighted index.
 * @param to One past the last highlighted index.
 * @param state State for the highlighted range.
 * @param extra Additional index → state overrides.
 * @returns Character entities.
 */
function render(
    text: string,
    from: number,
    to: number,
    state: EntityState,
    extra: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return [...text].map((char, index) => ({
        id: `char-tag-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: extra.get(index) ?? (index >= from && index < to ? state : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, char },
    }));
}

/**
 * The tag-system generator.
 *
 * @param input `{ word, deletion, rules, maxSteps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { word?: string; deletion?: number; rules?: Record<string, string>; maxSteps?: number } | null) ?? {};
    const rawWord =
        typeof task.word === "string" && task.word.length > 0 && task.word.length <= 20 ? task.word : "aba";
    const word = [...rawWord].filter((ch) => /[a-z0-9]/.test(ch)).join("") || "aba";
    const deletion = typeof task.deletion === "number" && task.deletion >= 1 && task.deletion <= 4 ? Math.trunc(task.deletion) : 2;
    const maxSteps =
        typeof task.maxSteps === "number" && task.maxSteps >= 1 && task.maxSteps <= 60 ? Math.trunc(task.maxSteps) : 30;

    const rules = new Map<string, string>();
    if (task.rules && typeof task.rules === "object") {
        for (const [key, value] of Object.entries(task.rules)) {
            if (key.length === 1 && typeof value === "string" && value.length <= 6) {
                rules.set(key, value);
            }
        }
    }
    if (rules.size === 0) {
        rules.set("a", "bc");
        rules.set("b", "a");
        rules.set("c", "aa");
    }

    const seen = new Set<string>([word]);
    const history: string[] = [word];
    let current = word;
    let cycle = false;
    let halted = false;
    let step = 0;

    const frame = (
        text: string,
        from: number,
        to: number,
        state: EntityState,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
        overrides: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: render(text, from, to, state, overrides),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            word: current,
            length: current.length,
            deletion,
            steps: history.length - 1,
            cycle,
            halted,
            ...extra,
        },
    });

    yield frame(current, -1, -1, "idle", `Simulate a tag system with deletion number ${deletion} on "${current}".`, 0);
    step += 1;

    let guard = 0;
    while (current.length >= deletion && guard < maxSteps) {
        yield frame(current, 0, Math.min(deletion, current.length), "error", `The word has at least ${deletion} symbols, so another step is possible.`, 1);
        step += 1;

        const first = current[0] as string;
        const production = rules.get(first) ?? "";
        yield frame(current, 0, 1, "comparing", `Read the first symbol "${first}".`, 2, { first });
        step += 1;

        const appended = current + production;
        yield frame(
            appended,
            current.length,
            appended.length,
            "highlight",
            `Append the production "${production}" for "${first}".`,
            3,
            { first, production },
            new Map(Array.from({ length: Math.min(deletion, current.length) }, (_, i) => [i, "error" as EntityState])),
        );
        step += 1;

        const next = current.slice(deletion) + production;
        current = next;
        yield frame(next, -1, -1, "idle", `Delete the first ${deletion} symbols: the word becomes "${next}".`, 4, { next });
        step += 1;

        if (seen.has(next)) {
            cycle = true;
            yield frame(next, 0, next.length, "error", `"${next}" already appeared, so the system cycles forever.`, 5);
            step += 1;
            break;
        }

        seen.add(next);
        history.push(next);
        yield frame(next, -1, -1, "active", `Record "${next}" and continue.`, 6);
        step += 1;
        guard += 1;
    }

    halted = !cycle && current.length < deletion;
    if (guard >= maxSteps && current.length >= deletion && !cycle) {
        halted = false;
    }
    yield frame(
        current,
        -1,
        -1,
        halted ? "sorted" : "idle",
        halted
            ? `Done: fewer than ${deletion} symbols remain, so the system halts at "${current}".`
            : cycle
              ? `Done: the system entered a cycle at "${current}".`
              : `Done: the step budget of ${maxSteps} was exhausted at "${current}".`,
        7,
        { halted, cycle, steps: history.length - 1 },
    );
}

/** The Tag System module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep the word in a queue. Each step reads the front symbol, pushes that symbol's production onto the back, and drops the first v symbols. Nothing depends on anything else, so the whole future follows from the current word.",
        invariants: [
            "The word after t steps is exactly the simulation of the first t productions and deletions.",
            "The set of seen words grows by one on every non-repeating step.",
            "A repeated word implies the sequence is periodic from then on.",
        ],
        correctness:
            "Each step applies the definition literally: read the front, append the production, delete v. Since the rule depends only on the front symbol, equal words have equal futures, so detecting a repeat proves the system will cycle forever. If fewer than v symbols remain, no further step is defined and the system halts. The stored history therefore reproduces the exact run up to halting, cycling, or the step budget.",
        complexityRationale:
            "Each step copies a word of length L and inserts it into a hash set, so O(T * L) time for T steps. The set of distinct words uses O(T * L) space in the worst case.",
        uses: [
            "Models of computation and undecidability demonstrations",
            "Studying the boundary between decidable and undecidable rewriting",
            "Teaching queue-based string machines",
        ],
        references: [
            "Post, Formal Reductions of the General Combinatorial Decision Problem, 1943",
            "Minsky, Computation: Finite and Infinite Machines, chapter on tag systems",
        ],
        workedExample:
            'With v = 2, a -> bc, b -> a, c -> aa, and start "aba": "aba" -> "abc" -> "cbc" -> "caa" -> "aaa" -> "abc", so "abc" repeats and the system cycles.',
    },
    id: "tag-system",
    name: "Tag System",
    category: "string",
    complexity: { time: "O(T * L)", space: "O(T * L)" },
    defaultInput: { word: "aba", deletion: 2, rules: { a: "bc", b: "a", c: "aa" }, maxSteps: 30 },
    visualType: "text",
    run,
    pseudocode: [
        "start with the initial word, deletion number v, and the production rules",
        "while the word has at least v symbols",
        "read the first symbol",
        "append its production word to the end",
        "delete the first v symbols",
        "if the new word was seen before, a cycle was found",
        "otherwise record the word and continue",
        "done: the system halts when fewer than v symbols remain",
    ],
};

export default module;
