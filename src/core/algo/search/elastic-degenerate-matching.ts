/**
 * elastic-degenerate-matching.ts - Pattern matching in elastic-degenerate text
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An elastic-degenerate (ED) text is a sequence of segments, and every segment
 * is a finite set of strings. Picking one string from each segment and joining
 * the choices yields a concrete string; the ED text is the collection of all
 * such strings. This module finds every right endpoint where a solid pattern
 * can end, without expanding the ED text.
 *
 * The search keeps a set of active states of the KMP automaton for the
 * pattern. A state q at a segment boundary means that some concrete prefix of
 * the ED text has a suffix equal to the first q pattern characters. Every
 * alternative of the next segment is pushed through the automaton from each
 * active state, and the resulting states are unioned. A state that reaches the
 * pattern length reports a match and falls back along the failure link so
 * overlapping matches are not lost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * m) with N the total length of all alternatives and m the
 *          pattern length; each character advances at most m states
 *   Space: O(m) automaton state plus the reported endpoints
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every character of every alternative is a box, grouped by segment.
 *   - The character under the cursor is YELLOW (comparing) and the rest of the
 *     scanned alternative is PINK (highlight).
 *   - Every recorded right endpoint stays GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The result is exactly the set of endpoints reachable in some expansion.
 *   - The active set never holds more than m + 1 states, so branching in the
 *     ED text does not cause exponential work.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SEGMENTS: string[][] = [["ab", "ba"], ["a", "b"], ["a"]];
const DEFAULT_PATTERN = "ba";
const MAX_SEGMENTS = 8;
const MAX_ALTERNATIVES = 4;
const MAX_STRING_LENGTH = 12;
const MAX_PATTERN_LENGTH = 12;

interface EdsInput {
    segments?: string[][];
    pattern?: string;
}

interface EdsView {
    segment: number;
    alternative: number;
    offset: number;
    matched: Set<string>;
}

/** Key for one character position in the ED text. */
function positionKey(segment: number, alternative: number, offset: number): string {
    return `${segment}:${alternative}:${offset}`;
}

/** Build one character box per character of every alternative, plus separators. */
function makeEntities(segments: string[][], view: EdsView): VisualEntity[] {
    const entities: VisualEntity[] = [];
    segments.forEach((alternatives, segment) => {
        alternatives.forEach((text, alternative) => {
            if (alternative > 0) {
                entities.push({
                    id: `sep-s${segment}-a${alternative}`,
                    type: "character" as const,
                    label: "|",
                    value: "|",
                    state: "idle" as const,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { segment, alternative, offset: -1, kind: "separator" },
                });
            }
            for (let offset = 0; offset < text.length; offset += 1) {
                const key = positionKey(segment, alternative, offset);
                let state: EntityState = "idle";
                if (view.matched.has(key)) {
                    state = "sorted";
                } else if (segment === view.segment && alternative === view.alternative) {
                    if (offset === view.offset) state = "comparing";
                    else if (offset < view.offset) state = "highlight";
                }
                entities.push({
                    id: `char-s${segment}-a${alternative}-${offset}`,
                    type: "character" as const,
                    label: text[offset] ?? "",
                    value: text[offset] ?? "",
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { segment, alternative, offset, kind: "char" },
                });
            }
        });
        if (segment < segments.length - 1) {
            entities.push({
                id: `sep-s${segment}`,
                type: "character" as const,
                label: "\u2016",
                value: "\u2016",
                state: "idle" as const,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { segment, alternative: -1, offset: -1, kind: "segment-separator" },
            });
        }
    });
    if (entities.length === 0) {
        entities.push({
            id: "char-empty",
            type: "character" as const,
            label: "\u2205",
            value: "\u2205",
            state: "unvisited" as const,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { segment: -1, alternative: -1, offset: -1, kind: "empty" },
        });
    }
    return entities;
}

/** KMP failure links, with fail[m] the longest proper border of the pattern. */
function buildFailure(pattern: string): number[] {
    const m = pattern.length;
    const fail = new Array<number>(m + 1).fill(0);
    let k = 0;
    for (let i = 1; i < m; i += 1) {
        while (k > 0 && pattern[i] !== pattern[k]) k = fail[k] ?? 0;
        if (pattern[i] === pattern[k]) k += 1;
        fail[i + 1] = k;
    }
    return fail;
}

/** One automaton transition: the longest pattern prefix that is a suffix. */
function advance(state: number, character: string, pattern: string, fail: number[]): number {
    let q = state;
    while (q > 0 && (q === pattern.length || pattern[q] !== character)) q = fail[q] ?? 0;
    if (q < pattern.length && pattern[q] === character) q += 1;
    return q;
}

/** Sort endpoint keys by segment, then alternative, then offset. */
function sortEndpoints(keys: string[]): string[] {
    return [...keys].sort((left, right) => {
        const a = left.split(":").map(Number);
        const b = right.split(":").map(Number);
        for (let i = 0; i < 3; i += 1) {
            const diff = (a[i] ?? 0) - (b[i] ?? 0);
            if (diff !== 0) return diff;
        }
        return 0;
    });
}

/** The elastic-degenerate matching generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EdsInput | null) ?? {};
    const rawSegments = Array.isArray(task.segments) ? task.segments : DEFAULT_SEGMENTS;
    const segments: string[][] = rawSegments
        .slice(0, MAX_SEGMENTS)
        .map((segment) =>
            Array.isArray(segment) && segment.length > 0
                ? segment
                      .slice(0, MAX_ALTERNATIVES)
                      .map((text) => String(text).slice(0, MAX_STRING_LENGTH))
                : [""],
        );
    const pattern = (typeof task.pattern === "string" ? task.pattern : DEFAULT_PATTERN).slice(
        0,
        MAX_PATTERN_LENGTH,
    );
    const m = pattern.length;

    const matched = new Set<string>();
    const matches = new Set<string>();
    let step = 0;

    const view: EdsView = { segment: -1, alternative: -1, offset: -1, matched };
    const frame = (
        codeLineNumber: number,
        description: string,
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(segments, view),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    const fail = buildFailure(pattern);
    yield frame(0, `Built the KMP failure links for "${pattern}" (length ${m}).`, {
        pattern,
        failure: fail,
        states: [0],
        matches: sortEndpoints([...matches]),
    });

    let active = new Set<number>([0]);
    yield frame(1, "The active state set starts as {0}, the empty prefix.", {
        states: [...active].sort((a, b) => a - b),
        matches: sortEndpoints([...matches]),
    });

    if (m === 0) {
        yield frame(11, "The pattern is empty, so no endpoint is reported.", {
            matches: [],
            segments: segments.length,
        });
        return;
    }

    for (let segment = 0; segment < segments.length; segment += 1) {
        const alternatives = segments[segment] ?? [];
        view.segment = segment;
        view.alternative = -1;
        view.offset = -1;
        yield frame(2, `Segment ${segment} has ${alternatives.length} alternative(s).`, {
            segment,
            alternatives: alternatives.length,
            states: [...active].sort((a, b) => a - b),
        });
        yield frame(3, `Reset the next state set for segment ${segment}.`, {
            segment,
            states: [...active].sort((a, b) => a - b),
        });

        const next = new Set<number>();
        for (let alternative = 0; alternative < alternatives.length; alternative += 1) {
            const text = alternatives[alternative] ?? "";
            view.alternative = alternative;
            view.offset = -1;
            yield frame(4, `Reading alternative ${alternative} of segment ${segment}: "${text}".`, {
                segment,
                alternative,
                text,
                states: [...active].sort((a, b) => a - b),
            });

            let working = new Set<number>(active);
            yield frame(5, `The working set starts from the ${working.size} active state(s).`, {
                segment,
                alternative,
                states: [...working].sort((a, b) => a - b),
            });

            for (let offset = 0; offset < text.length; offset += 1) {
                const character = text[offset] ?? "";
                view.offset = offset;
                yield frame(
                    6,
                    `Compare "${character}" at offset ${offset} against the automaton.`,
                    {
                        segment,
                        alternative,
                        offset,
                        character,
                        states: [...working].sort((a, b) => a - b),
                    },
                );

                const nextWorking = new Set<number>();
                const hits: string[] = [];
                for (const state of working) {
                    let reached = advance(state, character, pattern, fail);
                    if (reached === m) {
                        const key = positionKey(segment, alternative, offset);
                        matches.add(key);
                        hits.push(key);
                        reached = fail[m] ?? 0;
                    }
                    nextWorking.add(reached);
                }
                working = nextWorking;
                yield frame(
                    7,
                    `Advanced to the state set {${[...working].sort((a, b) => a - b).join(", ")}}.`,
                    {
                        segment,
                        alternative,
                        offset,
                        states: [...working].sort((a, b) => a - b),
                    },
                );

                if (hits.length > 0) {
                    for (const key of hits) matched.add(key);
                    yield frame(
                        8,
                        `The pattern ends at ${hits.join(", ")}; falling back along the failure link.`,
                        {
                            segment,
                            alternative,
                            offset,
                            states: [...working].sort((a, b) => a - b),
                            matches: sortEndpoints([...matches]),
                        },
                    );
                }
            }

            for (const state of working) next.add(state);
            yield frame(
                9,
                `Alternative ${alternative} ends with state(s) {${[...working].sort((a, b) => a - b).join(", ")}}.`,
                {
                    segment,
                    alternative,
                    states: [...working].sort((a, b) => a - b),
                },
            );
        }

        active = next;
        yield frame(
            10,
            `Segment ${segment} leaves the active state set {${[...active].sort((a, b) => a - b).join(", ")}}.`,
            {
                segment,
                states: [...active].sort((a, b) => a - b),
            },
        );
    }

    yield frame(11, `Done: ${matches.size} distinct right endpoint(s) for "${pattern}".`, {
        pattern,
        matches: sortEndpoints([...matches]),
        endpoints: matches.size,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "An elastic-degenerate text is a branching sequence of strings, so expanding it can blow up exponentially. Instead, track just enough information to continue every branch at once: the set of pattern prefixes that some branch has matched so far. A KMP automaton turns each new character into a deterministic state update, so the whole branch set collapses into at most m + 1 states.",
        invariants: [
            "After processing a segment, the active set contains exactly the automaton states reachable from some choice of one string per earlier segment.",
            "A state q means some concrete expansion prefix has a suffix equal to the first q characters of the pattern.",
            "Every reported endpoint is reachable in at least one concrete expansion, and every concrete match is reported.",
        ],
        correctness:
            "The proof is an induction over segments. Initially only the empty prefix state 0 is reachable. For each alternative, the KMP automaton is deterministic, so pushing every active state through the alternative yields exactly the states reachable by choosing that alternative. Unioning over alternatives gives exactly the states reachable after the segment, which is the induction step. Whenever the automaton reaches the pattern length, the corresponding concrete expansion contains the pattern ending at that character; falling back to the failure link preserves overlapping occurrences. Hence the reported set equals the set of endpoints in the union of all expansions.",
        complexityRationale:
            "There are at most m + 1 distinct states. Every character of every alternative is read once and advances at most m + 1 states, so the time is O(N * m) where N is the total length of all alternatives. The active and working sets hold at most m + 1 states, so auxiliary space is O(m) apart from the reported endpoints.",
        uses: [
            "Variant-aware pattern search in genomic reference graphs",
            "Scanning consensus sequences that contain ambiguous regions",
            "Matching signatures against a family of possible payloads",
        ],
        references: [
            "Iliopoulos, Kundu, and Pissis, Efficient Pattern Matching in Elastic-Degenerate Strings, Information and Computation, 2021",
            "Crochemore and Rytter, Text Algorithms, Oxford University Press",
            "Knuth, Morris, and Pratt, Fast Pattern Matching in Strings, SIAM Journal on Computing, 1977",
        ],
        workedExample:
            "Take segments [ab, ba], [a, b], [a] and pattern ba. The four expansions are aba, abb, baa, and bab. Pattern ba ends inside the second alternative of segment 0 in baa and bab, at the first alternative of segment 1 in those same strings, and at segment 2 in aba, so the reported endpoints are 0:1:1, 1:0:0, and 2:0:0. Marking every branch separately would need four scans; the active-set search needs one pass over the alternatives.",
    },
    id: "elastic-degenerate-matching",
    name: "Elastic-Degenerate String Matching",
    category: "searching",
    complexity: { time: "O(N*m)", space: "O(m)" },
    defaultInput: { segments: DEFAULT_SEGMENTS, pattern: DEFAULT_PATTERN },
    visualType: "text",
    run,
    pseudocode: [
        "let P be the pattern and m its length; build KMP failure links for P",
        "let S ← {0}, the active automaton states at the start of the text",
        "for each segment T[i] with alternatives s1..sk:",
        "    create an empty set N for the states after this segment",
        "    for each alternative s in T[i]:",
        "        start the working set W from S",
        "        for each character c of s:",
        "            advance every state in W by c through the automaton",
        "            when a state reaches m, record the endpoint and use fail[m]",
        "        add every state in W to N",
        "    S ← N (advance the state set)",
        "return the recorded right endpoints",
    ],
};

export default module;
