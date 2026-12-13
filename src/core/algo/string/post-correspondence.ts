/**
 * post-correspondence.ts – Bounded Post Correspondence Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given pairs of words (top_i, bottom_i), the Post correspondence problem
 * asks for a sequence of indices whose concatenated top words equal the
 * concatenated bottom words. The problem is undecidable in general, so any
 * program must bound its search. This module runs a breadth-first search over
 * partial concatenations, keeping a state only while one string is a prefix
 * of the other, since any other state can never become equal by appending
 * more words. The first state with equal strings gives the shortest solution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V * P * L) – V visited states, P pairs, L longest word
 *   Space: O(V * L) for the queue and the visited set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two rows are the current top and bottom concatenations.
 *   - Their shared prefix is BLUE (active).
 *   - The words just appended are PINK (highlight).
 *   - A state that cannot match is RED (error).
 *   - A solved state is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Only prefix-compatible states are expanded.
 *   - The visited set prevents the same pair of strings from repeating.
 *   - The search is bounded, so "no solution" means none within the bounds.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Pair = [string, string];

interface State {
    top: string;
    bottom: string;
    path: number[];
}

/** Validate and normalize the pair list. */
function parsePairs(raw: unknown): Pair[] {
    if (!Array.isArray(raw)) {
        return [
            ["a", "ab"],
            ["ba", "a"],
            ["ab", "b"],
        ];
    }
    const pairs: Pair[] = [];
    for (const entry of raw) {
        if (!Array.isArray(entry) || entry.length !== 2) {
            continue;
        }
        const [top, bottom] = entry as unknown[];
        if (
            typeof top === "string" &&
            typeof bottom === "string" &&
            top.length > 0 &&
            bottom.length > 0 &&
            top.length <= 6 &&
            bottom.length <= 6
        ) {
            pairs.push([top, bottom]);
        }
        if (pairs.length >= 6) {
            break;
        }
    }
    return pairs.length > 0
        ? pairs
        : [
              ["a", "ab"],
              ["ba", "a"],
              ["ab", "b"],
          ];
}

/** Length of the shared prefix. */
function commonPrefix(a: string, b: string): number {
    const limit = Math.min(a.length, b.length);
    let index = 0;
    while (index < limit && a[index] === b[index]) {
        index += 1;
    }
    return index;
}

/**
 * Build the two character rows.
 *
 * @param top Top concatenation.
 * @param bottom Bottom concatenation.
 * @param solved Whether the two strings are equal and a solution was found.
 * @param topTail Length of the freshly appended top word.
 * @param bottomTail Length of the freshly appended bottom word.
 * @returns Character entities.
 */
function render(
    top: string,
    bottom: string,
    solved: boolean,
    topTail: number,
    bottomTail: number,
): VisualEntity[] {
    const shared = commonPrefix(top, bottom);
    const row = (text: string, kind: string, tail: number): VisualEntity[] =>
        makeCharacters(text, kind).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (solved) {
                state = "sorted";
            } else if (index >= text.length - tail && tail > 0) {
                state = "highlight";
            } else if (index < shared) {
                state = "active";
            }
            return { ...char, state };
        });
    return [...row(top, "top", topTail), ...row(bottom, "bottom", bottomTail)];
}

/**
 * The Post correspondence generator.
 *
 * @param input `{ pairs, maxStates, maxLength }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pairs?: unknown; maxStates?: number; maxLength?: number } | null) ?? {};
    const pairs = parsePairs(task.pairs);
    const maxStates =
        typeof task.maxStates === "number" && task.maxStates >= 5 && task.maxStates <= 200
            ? Math.trunc(task.maxStates)
            : 60;
    const maxLength =
        typeof task.maxLength === "number" && task.maxLength >= 4 && task.maxLength <= 32
            ? Math.trunc(task.maxLength)
            : 16;

    const queue: State[] = [{ top: "", bottom: "", path: [] }];
    const seen = new Set<string>(["|"]);
    let processed = 0;
    let visited = 1;
    let solved = false;
    let solution: number[] = [];
    let finalState: State = { top: "", bottom: "", path: [] };
    let step = 0;

    const frame = (
        state: State,
        solvedHere: boolean,
        description: string,
        line: number,
        topTail = 0,
        bottomTail = 0,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: render(state.top, state.bottom, solvedHere, topTail, bottomTail),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            top: state.top,
            bottom: state.bottom,
            depth: state.path.length,
            path: state.path.join(","),
            queueSize: queue.length,
            visited,
            solved,
            pairs: pairs.length,
            ...extra,
        },
    });

    yield frame(queue[0] as State, false, `Search for a matching sequence among ${pairs.length} word pairs.`, 0);
    step += 1;

    while (queue.length > 0 && processed < maxStates) {
        const state = queue.shift() as State;
        processed += 1;
        yield frame(state, false, `Pop the shortest pending state after ${state.path.length} pair(s).`, 1);
        step += 1;

        if (state.top === state.bottom && state.path.length > 0) {
            solved = true;
            solution = state.path;
            finalState = state;
            yield frame(state, true, `Top equals bottom: the sequence ${state.path.join(", ")} is a solution.`, 3);
            step += 1;
            break;
        }
        yield frame(state, false, `Top and bottom are not equal yet.`, 2);
        step += 1;

        if (state.path.length > 0 && !state.top.startsWith(state.bottom) && !state.bottom.startsWith(state.top)) {
            yield frame(state, false, `Neither string is a prefix of the other, so no extension can make them equal.`, 4);
            step += 1;
            continue;
        }

        for (let index = 0; index < pairs.length; index += 1) {
            const pair = pairs[index] as Pair;
            const next: State = {
                top: state.top + pair[0],
                bottom: state.bottom + pair[1],
                path: [...state.path, index],
            };
            yield frame(
                next,
                false,
                `Append pair ${index}: top "${next.top}", bottom "${next.bottom}".`,
                5,
                pair[0].length,
                pair[1].length,
                { pairIndex: index },
            );
            step += 1;

            if (next.top.length > maxLength || next.bottom.length > maxLength) {
                yield frame(next, false, `The concatenation exceeds the length bound ${maxLength}, so discard it.`, 6, 0, 0, {
                    discarded: "length",
                });
                step += 1;
                continue;
            }

            const key = `${next.top}|${next.bottom}`;
            if (seen.has(key)) {
                yield frame(next, false, `This state was already visited, so discard it.`, 6, 0, 0, {
                    discarded: "visited",
                });
                step += 1;
                continue;
            }

            seen.add(key);
            visited += 1;
            queue.push(next);
            yield frame(next, false, `Enqueue the new state (queue size ${queue.length}).`, 6, 0, 0, {
                enqueued: true,
            });
            step += 1;
        }
    }

    yield frame(
        finalState,
        solved,
        solved
            ? `Done: solution ${solution.join(", ")} was found.`
            : `Done: no solution within ${maxLength} characters and ${maxStates} states.`,
        7,
        0,
        0,
        { exhausted: !solved },
    );
}

/** The Post Correspondence module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow the top and bottom strings together and throw away any state where they already disagree, because appending more words cannot repair a mismatch. Breadth-first search returns the shortest matching sequence first.",
        invariants: [
            "Every queued state is prefix-compatible or empty.",
            "The visited set contains every state ever queued.",
            "The path stored with a state concatenates exactly to its two strings.",
        ],
        correctness:
            "Appending words only extends both strings, so if at some position they differ and neither is a prefix of the other, no extension can make them equal; discarding is safe. Every sequence corresponds to a path of states, and the visited set only removes a state reached by a longer or equal path, which cannot yield a shorter solution. Therefore the first equal state popped is a shortest solution, and if the queue empties first no solution exists within the bounds. The problem is undecidable in general, so the bounds are what make it terminate.",
        complexityRationale:
            "Each of V states tries P pairs and builds strings of length at most L, so O(V * P * L) time. The queue and seen set store O(V) states of O(L) characters, so O(V * L) space.",
        uses: [
            "Teaching undecidability and search pruning",
            "Testing string constraint solvers",
            "Modeling domino tiling puzzles",
        ],
        references: [
            "Post, A Variant of a Recursively Unsolvable Problem, Bulletin of the AMS, 1946",
            "Sipser, Introduction to the Theory of Computation, chapter on undecidability",
        ],
        workedExample:
            'For pairs (a, ab), (ba, a), (ab, b): take pair 0 to get top "a" and bottom "ab", then pair 1 to get top "aba" and bottom "aba". The sequence 0, 1 solves the instance.',
    },
    id: "post-correspondence",
    name: "Post Correspondence",
    category: "string",
    complexity: { time: "O(V * P * L)", space: "O(V * L)" },
    defaultInput: { pairs: [["a", "ab"], ["ba", "a"], ["ab", "b"]], maxStates: 60, maxLength: 16 },
    visualType: "text",
    run,
    pseudocode: [
        "start with empty top and bottom strings and a queue holding that state",
        "while the queue is not empty and the state budget lasts",
        "pop the state with the shortest sequence",
        "if top equals bottom, return the sequence of pairs",
        "if neither string is a prefix of the other, discard the state",
        "for each pair, append its top to top and its bottom to bottom",
        "enqueue the new state if it is unseen and within the length bound",
        "done: report no solution within the bound if the queue empties",
    ],
};

export default module;
