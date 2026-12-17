/**
 * delta-debugging.ts – Delta Debugging (ddmin)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Delta debugging shrinks a failing input to a small still-failing input. It
 * splits the current input into n chunks and tries to delete each chunk in
 * turn. Whenever deleting a chunk leaves the failure intact, that smaller
 * input replaces the current one and the granularity drops. When no chunk can
 * be deleted, the granularity rises until every chunk is a single element.
 * The result is 1-minimal: removing any single remaining element makes the
 * failure disappear.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) tests in the worst case, often far fewer in practice
 *   Space: O(n) for the current input and the chunk list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The chunk under deletion is RED (error).
 *   - The complement that is being tested is YELLOW (comparing).
 *   - Surviving elements turn GREEN (sorted) once the run finishes.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Works for any predicate, and is exact for monotone ones.
 *   - Never returns an input that does not fail.
 *   - The granularity doubles only when a finer split is needed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One element of the failing input, tagged with its original position. */
interface Token {
    index: number;
    value: string;
}

/**
 * The failure predicate used by the demo: a subset fails when it still keeps
 * at least one "x" and one "y". It is monotone, so ddmin is exact.
 */
function fails(tokens: Token[]): boolean {
    let hasX = false;
    let hasY = false;
    for (const token of tokens) {
        if (token.value === "x") {
            hasX = true;
        }
        if (token.value === "y") {
            hasY = true;
        }
    }
    return hasX && hasY;
}

/** Build the cell entities for one frame. */
function makeCells(tokens: Token[], states: Map<number, EntityState>): VisualEntity[] {
    return tokens.map((token, position) => ({
        id: `item-${token.index}`,
        type: "cell" as const,
        label: token.value,
        value: token.value,
        state: states.get(token.index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { originalIndex: token.index, position },
    }));
}

/**
 * The Delta Debugging generator.
 *
 * @param input `{ items: string[] }` – the failing input.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { items?: string[] } | null) ?? {};
    const values = Array.isArray(task.items)
        ? task.items.map((value) => String(value))
        : ["x", "a", "b", "c", "y"];

    let current: Token[] = values.map((value, index) => ({ index, value }));
    let granularity = 2;
    let tests = 0;
    let step = 0;

    const frame = (
        tokens: Token[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(tokens, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { tests, length: tokens.length, granularity, ...extra },
    });

    yield frame(
        current,
        new Map(),
        `Start: ${current.length} items; the failure needs both "x" and "y".`,
        0,
    );

    while (current.length >= 2) {
        const chunkSize = Math.ceil(current.length / granularity);
        const chunks: Token[][] = [];
        for (let start = 0; start < current.length; start += chunkSize) {
            chunks.push(current.slice(start, start + chunkSize));
        }

        yield frame(
            current,
            new Map(
                current.map((token, position) => [
                    token.index,
                    (position % 2 === 0 ? "highlight" : "idle") as EntityState,
                ]),
            ),
            `Granularity ${granularity}: split into ${chunks.length} chunk(s).`,
            1,
        );

        let reduced = false;
        for (let c = 0; c < chunks.length; c += 1) {
            const start = c * chunkSize;
            const chunk = chunks[c] as Token[];
            const complement = current.slice(0, start).concat(current.slice(start + chunk.length));

            const states = new Map<number, EntityState>();
            for (const token of complement) {
                states.set(token.index, "comparing");
            }
            for (const token of chunk) {
                states.set(token.index, "error");
            }

            tests += 1;
            const stillFails = fails(complement);

            if (stillFails) {
                yield frame(
                    current,
                    states,
                    `Delete chunk ${c} (${chunk.length} item(s)): still fails, so keep the complement.`,
                    3,
                    { chunk: c, result: true },
                );
                current = complement;
                granularity = Math.max(granularity - 1, 2);
                reduced = true;
                break;
            }

            yield frame(
                current,
                states,
                `Delete chunk ${c} (${chunk.length} item(s)): the failure disappears, so reject it.`,
                2,
                { chunk: c, result: false },
            );
        }

        if (!reduced) {
            if (granularity >= current.length) {
                break;
            }
            granularity = Math.min(granularity * 2, current.length);
            yield frame(
                current,
                new Map(),
                `No chunk can go; raise the granularity to ${granularity}.`,
                4,
            );
        }
    }

    yield frame(
        current,
        new Map(current.map((token) => [token.index, "sorted" as EntityState])),
        `Done in ${tests} test(s): a 1-minimal failing input of ${current.length} item(s) [${current.map((token) => token.value).join(", ")}].`,
        5,
        { result: current.map((token) => token.value).join("") },
    );
}

/** The Delta Debugging module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When an input fails, most of it is usually irrelevant. Delete a big chunk: if the input still fails, the chunk was noise and the smaller input is a better starting point. If it stops failing, split more finely and try again. Each accepted deletion makes the input smaller, and the final input is minimal in the sense that nothing single can be removed.",
        invariants: [
            "The current input always fails the predicate.",
            "The current input is always a subsequence of the original input.",
            "Granularity never exceeds the current input length.",
        ],
        correctness:
            "A deletion is accepted only after the predicate confirms the complement still fails, so the invariant holds by induction. The process stops when every chunk is a single element and none can be removed, which is exactly 1-minimality. For monotone predicates no smaller failing input exists at all, because a failing proper subset would have been found by some complement test.",
        complexityRationale:
            "With n elements and worst-case granularity growth, each round performs at most n tests and there are O(n) accepted deletions, giving O(n^2). In practice most chunks are accepted early, so the test count is usually close to O(n log n). The current input and chunk list are linear in n.",
        uses: [
            "Shrinking compiler crash inputs and fuzzer test cases",
            "Minimizing failing browser page layouts or configuration files",
            "Reducing a failing unit-test fixture to the essential lines",
        ],
        references: [
            "Zeller and Hildebrandt, Simplifying and isolating failure-inducing input, IEEE TSE, 2002",
            "Zeller, Why Programs Fail, 2009",
        ],
        workedExample:
            "On [x, a, b, c, y], granularity 2 tries deleting [x, a, b] and then [c, y]; neither complement fails, so the granularity rises to 4. Deleting [a, b] leaves [x, c, y], which still fails, and further single deletions reduce it to [x, y].",
    },
    id: "delta-debugging",
    name: "Delta Debugging",
    category: "searching",
    complexity: { time: "O(n^2) tests worst case", space: "O(n)" },
    defaultInput: { items: ["x", "a", "b", "c", "y"] },
    visualType: "grid",
    run,
    pseudocode: [
        "start: current ← failing input; n ← 2",
        "while |current| ≥ 2: split current into n chunks",
        "for each chunk C: test current − C",
        "if the complement still fails: current ← current − C; n ← max(n − 1, 2); restart",
        "if no chunk helped and n < |current|: n ← min(2n, |current|)",
        "done: return current, which is 1-minimal",
    ],
};

export default module;
