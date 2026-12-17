/**
 * partition-labels.ts - Partition Labels
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Split a string into as many parts as possible so that no character appears
 * in more than one part, and report each part's length.
 *
 * The last position of every character is recorded first. A scan keeps the
 * current part open from `start` to `end`, where `end` is the furthest last
 * position of any character seen since `start`. The part can close exactly
 * when the scan index reaches `end`: by then every character inside has had its
 * final occurrence, so no later part could need it. Closing as soon as
 * possible yields the maximum number of parts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one pass to record last positions, one pass to cut
 *   Space: O(1) extra for a fixed alphabet (a map of last positions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Characters are drawn as character boxes.
 *   - The character being scanned is YELLOW (comparing).
 *   - Characters in the open part are PINK (highlight).
 *   - A closed part turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each part is "closed": every character in it appears nowhere else.
 *   - The number of parts is maximal, and the partition is unique.
 *   - An empty string produces no parts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = "ababcbacadefegdehijhklij";

function normalize(input: unknown): string {
    if (typeof input === "string") return input;
    if (Array.isArray(input)) return input.map((item) => String(item)).join("");
    return DEFAULT_INPUT;
}

function makeChars(chars: string[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return chars.map((character, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: character,
        value: character,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const text = normalize(input);
    const chars = [...text];
    const last = new Map<string, number>();
    chars.forEach((character, index) => last.set(character, index));

    let step = 0;
    let start = 0;
    let end = 0;
    const parts: number[] = [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeChars(chars, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { start, end, parts: parts.length, sizes: parts.join(","), ...extra },
    });

    yield frame(new Map(), `Partition "${text}" into the most independent parts.`, 0);
    step += 1;

    yield frame(new Map(), `Last positions recorded for ${last.size} distinct character(s).`, 1);
    step += 1;

    for (let index = 0; index < chars.length; index += 1) {
        const character = chars[index] as string;
        const lastSeen = last.get(character) ?? index;
        end = Math.max(end, lastSeen);

        const openStates = new Map<number, EntityState>();
        for (let position = start; position <= index; position += 1)
            openStates.set(position, "highlight");
        openStates.set(index, "comparing");
        yield frame(
            openStates,
            `Scanning '${character}' at ${index}; the part must extend to ${end}.`,
            2,
            { index, character },
        );
        step += 1;

        if (index === end) {
            const size = end - start + 1;
            parts.push(size);
            const closedStates = new Map<number, EntityState>();
            for (let position = start; position <= end; position += 1)
                closedStates.set(position, "sorted");
            yield frame(
                closedStates,
                `Part ${parts.length} closes: '${chars.slice(start, end + 1).join("")}' has length ${size}.`,
                3,
                {
                    size,
                },
            );
            step += 1;

            start = index + 1;
            if (start < chars.length) {
                yield frame(new Map(), `Continuing from index ${start}.`, 4);
                step += 1;
            }
        }
    }

    yield frame(
        new Map<number, EntityState>(
            chars.map((_, index): [number, EntityState] => [index, "sorted"]),
        ),
        `Done: the part sizes are [${parts.join(", ")}].`,
        5,
        { result: parts.join(",") },
    );
}

const module: AlgorithmModule = {
    id: "partition-labels",
    name: "Partition Labels",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "text",
    run,
    pseudocode: [
        "start with the string",
        "record the last position of every character",
        "scan left to right, extending the current part's end to the last position of each character",
        "when the scan reaches the end, close the part and record its size",
        "continue from the next character",
        "done: report the part sizes",
    ],
    education: {
        intuition:
            "A part cannot close while any of its characters still appears later. So the boundary is the furthest last occurrence seen so far. Scanning with that running maximum and cutting exactly when the index catches it gives the finest possible split.",
        invariants: [
            "end is the maximum last occurrence of every character between start and the scan index.",
            "No character in a closed part appears after that part.",
            "Every closed part is as short as possible given the characters it contains.",
        ],
        correctness:
            "When the index equals end, every character in [start, end] has its last occurrence at or before end, so closing there never separates equal characters. Cutting earlier would split a character whose last occurrence is end, so the cut is also necessary. Repeating the argument on the remaining suffix gives the unique maximal partition.",
        complexityRationale:
            "Recording last positions is one pass over n characters, and the scan is a second pass with O(1) work per character. The last-position map holds at most one entry per alphabet symbol, so the extra space is O(1) for a fixed alphabet.",
        uses: [
            "Segmenting text into independent chunks",
            "Grouping records that share a key",
            "Teaching greedy interval closure",
        ],
        references: [
            "LeetCode 763, Partition Labels",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (greedy algorithms)",
        ],
        workedExample:
            'For "ababcbacadefegdehijhklij", \'a\' ends at 8, so the first part cannot close before 8; it becomes "ababcbaca" of length 9. The remaining characters close next at 15 ("defegde", length 7) and finally at 23 ("hijhklij", length 8).',
    },
};

export default module;
