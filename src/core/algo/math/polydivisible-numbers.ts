/**
 * polydivisible-numbers.ts – Generate polydivisible numbers by DFS.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A number is polydivisible when its first k digits form a number divisible
 * by k, for every k from 1 up to its length. The property is hereditary: if a
 * prefix fails, every longer number built on it fails too. This module grows
 * prefixes digit by digit in ascending order, prunes the ones that fail, and
 * collects the first few completed numbers of a requested length.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(10 * b) for b surviving prefixes explored
 *   Space: O(length) recursion depth plus the results
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current prefix is drawn as character boxes.
 *   - The digit being appended is YELLOW (comparing).
 *   - Accepted prefixes are GREEN (visited); pruned ones turn RED (error).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const FRAME_LIMIT = 4990;

function* capFrames<T>(gen: Generator<T, void, unknown>): Generator<T, void, unknown> {
    let emitted = 0;
    for (const frame of gen) {
        if (emitted < FRAME_LIMIT) {
            emitted += 1;
            yield frame;
        }
    }
}

function row(prefix: string, active: number, state: EntityState): VisualEntity[] {
    return prefix.split("").map((char, index) => ({
        id: `char-text-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: index === active ? "comparing" : index < active ? state : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, char },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { length?: number; maxResults?: number } | null) ?? {};
    // The search extends single digits, so the first reachable length is 2.
    const target =
        typeof task.length === "number" ? Math.max(2, Math.min(15, Math.trunc(task.length))) : 3;
    const limit =
        typeof task.maxResults === "number"
            ? Math.max(1, Math.min(40, Math.trunc(task.maxResults)))
            : 8;

    const results: number[] = [];
    const stack: number[] = [];
    for (let first = 9; first >= 1; first -= 1) stack.push(first);
    let step = 0;
    let done = false;
    let nodes = 0;
    const NODE_LIMIT = 200000;

    const frame = (
        text: string,
        active: number,
        state: EntityState,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: row(text, active, state),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            prefix: text,
            k: text.length,
            results: results.slice(),
            ...extra,
        },
    });

    yield frame(
        "",
        -1,
        "idle",
        `Build ${target}-digit polydivisible numbers, stopping after ${limit}.`,
        0,
    );
    step += 1;

    function* explore(): Generator<VisualFrame, void, unknown> {
        while (stack.length > 0 && !done) {
            if (nodes > NODE_LIMIT) {
                done = true;
                break;
            }
            nodes += 1;
            const prefix = stack.pop()!;
            const length = String(prefix).length;
            const k = length + 1;

            yield frame(
                String(prefix),
                length - 1,
                "visited",
                `Extend ${prefix}; the next length is k = ${k}.`,
                1,
            );
            step += 1;

            const children: number[] = [];
            for (let digit = 0; digit <= 9; digit += 1) {
                const next = prefix * 10 + digit;
                const text = String(next);
                const remainder = next % k;
                yield frame(
                    text,
                    text.length - 1,
                    "comparing",
                    `Try digit ${digit}: ${next} mod ${k} = ${remainder}.`,
                    3,
                    { digit, remainder },
                );
                step += 1;

                if (remainder !== 0) {
                    yield frame(
                        text,
                        text.length - 1,
                        "error",
                        `Prune ${next}; every extension would fail.`,
                        4,
                        { digit },
                    );
                    step += 1;
                    continue;
                }

                yield frame(
                    text,
                    text.length - 1,
                    "visited",
                    `${next} is divisible by ${k}, so keep it.`,
                    5,
                    { digit },
                );
                step += 1;

                if (k === target) {
                    results.push(next);
                    yield frame(
                        text,
                        text.length - 1,
                        "sorted",
                        `Record ${next} as a ${target}-digit result.`,
                        2,
                        { digit },
                    );
                    step += 1;
                    if (results.length >= limit) {
                        yield frame(
                            text,
                            text.length - 1,
                            "sorted",
                            `Collected ${limit} results, so stop the search.`,
                            6,
                            { digit },
                        );
                        step += 1;
                        done = true;
                        break;
                    }
                } else {
                    children.push(next);
                }
            }

            for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i]!);
        }
    }

    yield* capFrames(explore());

    yield {
        stepNumber: Math.min(step, FRAME_LIMIT + 1),
        entities: row(results.join(" "), results.join(" ").length, "sorted"),
        edges: [],
        description: `Done: ${results.length} ${target}-digit polydivisible number${results.length === 1 ? "" : "s"}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { results: results.slice(), count: results.length, target },
    };
}

const module: AlgorithmModule = {
    id: "polydivisible-numbers",
    name: "Polydivisible Numbers",
    category: "math",
    complexity: { time: "O(10 * b)", space: "O(length)" },
    defaultInput: { length: 3, maxResults: 8 },
    visualType: "text",
    run,
    pseudocode: [
        "start with an empty prefix and an empty result list",
        "let k be the length of the new number",
        "if k equals the target length, record the number as a result",
        "for each digit 0..9 to append, form the next number",
        "if the new number is not divisible by k, prune this branch",
        "otherwise keep the prefix and continue deeper",
        "stop once enough results are collected, else return to the caller",
        "done: return the collected polydivisible numbers",
    ],
    education: {
        intuition:
            "Think of a polydivisible number as a chain of prefixes where each link has to be divisible by its own length. A bad prefix poisons every extension, so depth-first search can cut whole subtrees the moment a remainder is nonzero. The surviving chains are surprisingly plentiful at first and then thin out as k grows.",
        invariants: [
            "Every prefix on the search stack is divisible by its own length.",
            "A pruned prefix has no descendant in the result set.",
            "Results are recorded in ascending numeric order.",
            "The first digit is never zero.",
        ],
        correctness:
            "The search tries digits in increasing order and only descends when the new prefix passes the divisibility test, so every recorded number satisfies the definition for all of its prefixes. Conversely, any polydivisible number has a chain of valid prefixes, and the search visits every valid prefix, so none is missed before the result cap is reached.",
        complexityRationale:
            "Each surviving prefix spawns at most ten children, so the work is proportional to ten times the number of explored prefixes. Recursion depth is the target length, and the result list holds at most the requested number of numbers.",
        uses: [
            "Teaching backtracking with pruning",
            "Generating puzzle and recreational number sequences",
            "Benchmarking branch-and-bound search",
            "OEIS sequence A144688 and related enumerations",
        ],
        references: [
            "OEIS A144688, Polydivisible numbers",
            "Pickover, Wonders of Numbers, chapter on polydivisible numbers",
            "Knuth, The Art of Computer Programming, Volume 4A, backtracking",
        ],
        workedExample:
            "For length 3 the first results are 102, 105, 108, 120, 123, 126, 129, 141: each starts with a digit divisible by 1, its two-digit prefix is even, and the full number is divisible by 3.",
    },
};

export default module;
