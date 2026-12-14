/**
 * bsdiff.ts – Suffix-Sort Binary Delta (bsdiff)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * bsdiff builds a patch between an old and a new byte sequence. It sorts every
 * suffix of the old sequence once, then for each position in the new sequence
 * binary-searches that sorted list to find the longest matching old suffix.
 * Long matches become diff blocks: byte-wise differences that a patcher adds
 * back onto the old bytes. Unmatched bytes become extra blocks copied verbatim.
 * Each block is described by a control triple (diff length, extra length, seek)
 * so the patcher can replay the whole patch with sequential reads.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m log m) for the suffix sort plus O(n log m · L) matching
 *   Space: O(m + n) for the suffix array, control triples, and blocks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per new byte, labeled with its character.
 *   - Patched bytes are GREEN; the block being emitted is YELLOW.
 *   - Metadata records the control triples, diff, and extra streams.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Triple {
    diffLength: number;
    extraLength: number;
    seek: number;
}

const MIN_MATCH = 4;
const LIMIT = 48;

/** Lexicographic comparison of two suffixes. */
function compareSuffix(a: number[], ai: number, b: number[], bi: number): number {
    while (ai < a.length && bi < b.length) {
        if (a[ai] !== b[bi]) return (a[ai] as number) - (b[bi] as number);
        ai += 1;
        bi += 1;
    }
    return a.length - ai - (b.length - bi);
}

/** Length of the common prefix of two suffixes. */
function commonPrefix(a: number[], ai: number, b: number[], bi: number): number {
    let length = 0;
    while (ai + length < a.length && bi + length < b.length && a[ai + length] === b[bi + length]) {
        length += 1;
    }
    return length;
}

/** Suffix array by direct lexicographic sort, adequate for short teaching inputs. */
export function buildSuffixArray(data: number[]): number[] {
    const suffixes = data.map((_, index) => index);
    suffixes.sort((left, right) => compareSuffix(data, left, data, right));
    return suffixes;
}

/** Longest match of new[at..] inside old, using the suffix array. */
function longestMatch(
    newData: number[],
    at: number,
    oldData: number[],
    suffixes: number[],
): { start: number; length: number } {
    let low = 0;
    let high = suffixes.length;
    let best = { start: 0, length: 0 };
    while (low < high) {
        const mid = (low + high) >> 1;
        const start = suffixes[mid] as number;
        const length = commonPrefix(newData, at, oldData, start);
        if (length > best.length) best = { start, length };
        if (compareSuffix(newData, at, oldData, start) > 0) low = mid + 1;
        else high = mid;
    }
    for (const index of [low - 1, low]) {
        if (index >= 0 && index < suffixes.length) {
            const start = suffixes[index] as number;
            const length = commonPrefix(newData, at, oldData, start);
            if (length > best.length) best = { start, length };
        }
    }
    return best;
}

/** Build control triples plus diff and extra byte streams. */
export function makePatch(
    oldData: number[],
    newData: number[],
): { ctrl: Triple[]; diff: number[]; extra: number[] } {
    const suffixes = buildSuffixArray(oldData);
    const ctrl: Triple[] = [];
    const diff: number[] = [];
    const extra: number[] = [];
    let position = 0;
    let oldPosition = 0;

    while (position < newData.length) {
        const match = longestMatch(newData, position, oldData, suffixes);
        if (match.length >= MIN_MATCH) {
            if (match.start !== oldPosition) {
                ctrl.push({ diffLength: 0, extraLength: 0, seek: match.start - oldPosition });
                oldPosition = match.start;
            }
            ctrl.push({ diffLength: match.length, extraLength: 0, seek: 0 });
            for (let k = 0; k < match.length; k += 1) {
                diff.push(
                    ((newData[position + k] as number) - (oldData[oldPosition + k] as number)) &
                        0xff,
                );
            }
            position += match.length;
            oldPosition += match.length;
        } else {
            let run = 0;
            while (position + run < newData.length) {
                const next = longestMatch(newData, position + run, oldData, suffixes);
                if (next.length >= MIN_MATCH) break;
                run += 1;
            }
            if (run === 0) run = 1;
            ctrl.push({ diffLength: 0, extraLength: run, seek: 0 });
            for (let k = 0; k < run; k += 1) extra.push(newData[position + k] as number);
            position += run;
        }
    }
    return { ctrl, diff, extra };
}

/** Replay a patch to reconstruct the new sequence; the patcher the test mirrors. */
export function applyPatch(
    oldData: number[],
    ctrl: Triple[],
    diff: number[],
    extra: number[],
): number[] {
    const output: number[] = [];
    let oldPosition = 0;
    let diffPosition = 0;
    let extraPosition = 0;
    for (const triple of ctrl) {
        for (let k = 0; k < triple.diffLength; k += 1) {
            output.push(((diff[diffPosition] as number) + (oldData[oldPosition] as number)) & 0xff);
            diffPosition += 1;
            oldPosition += 1;
        }
        for (let k = 0; k < triple.extraLength; k += 1) {
            output.push(extra[extraPosition] as number);
            extraPosition += 1;
        }
        oldPosition += triple.seek;
    }
    return output;
}

function toBytes(task: { oldText?: string; newText?: string; old?: number[]; new?: number[] }): {
    oldData: number[];
    newData: number[];
} {
    const oldData = Array.isArray(task.old)
        ? task.old.map((b) => b & 0xff)
        : [...(typeof task.oldText === "string" ? task.oldText : "the quick brown fox")].map(
              (c) => c.charCodeAt(0) & 0xff,
          );
    const newData = Array.isArray(task.new)
        ? task.new.map((b) => b & 0xff)
        : [...(typeof task.newText === "string" ? task.newText : "the quick red fox jumps")].map(
              (c) => c.charCodeAt(0) & 0xff,
          );
    return { oldData: oldData.slice(0, LIMIT), newData: newData.slice(0, LIMIT) };
}

function makeBars(newData: number[], covered: number, current: number): VisualEntity[] {
    if (newData.length === 0) {
        return [
            {
                id: "bar-empty",
                type: "bar" as const,
                label: "-",
                value: 0,
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return newData.map((value, index) => {
        let state: EntityState = "idle";
        if (index < covered) state = "sorted";
        if (index >= current && index < covered) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: String.fromCharCode(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: value,
            metadata: { index, byte: value, patched: index < covered },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { oldText?: string; newText?: string; old?: number[]; new?: number[] } | null) ??
        {};
    const { oldData, newData } = toBytes(task);
    const { ctrl, diff, extra } = makePatch(oldData, newData);
    const reconstructed = applyPatch(oldData, ctrl, diff, extra);
    const roundTrip = reconstructed.join(",") === newData.join(",");
    const suffixes = buildSuffixArray(oldData);

    let step = 0;
    let covered = 0;
    const frame = (
        description: string,
        line: number,
        current = covered,
        emitted: Triple[] = [],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(newData, covered, current),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            oldLength: oldData.length,
            newLength: newData.length,
            suffixArray: suffixes,
            ctrl: emitted.map((t) => [t.diffLength, t.extraLength, t.seek]),
            diffLength: diff.length,
            extraLength: extra.length,
            diff: [...diff],
            extra: [...extra],
            patchBytes: diff.length + extra.length,
            roundTrip,
        },
    });

    yield frame(`Read ${oldData.length} old byte(s) and ${newData.length} new byte(s).`, 0);
    yield frame(`Sort the ${suffixes.length} suffix(es) of the old sequence.`, 1);
    const emitted: Triple[] = [];
    let position = 0;
    let oldPosition = 0;
    for (const triple of ctrl) {
        emitted.push(triple);
        if (triple.seek !== 0) {
            yield frame(
                `Binary search aligns the next block at old position ${oldPosition + triple.seek}.`,
                2,
                position,
                [...emitted],
            );
            oldPosition += triple.seek;
            yield frame(
                `Emit a control triple (0, 0, ${triple.seek}) to seek the old position.`,
                4,
                position,
                [...emitted],
            );
        } else if (triple.diffLength > 0) {
            yield frame(
                `Binary search finds a match of ${triple.diffLength} byte(s) at old position ${oldPosition}.`,
                2,
                position,
                [...emitted],
            );
            position += triple.diffLength;
            oldPosition += triple.diffLength;
            covered = position;
            yield frame(
                `Emit a diff block of ${triple.diffLength} byte(s): each new byte minus the matching old byte.`,
                3,
                position - triple.diffLength,
                [...emitted],
            );
        } else {
            position += triple.extraLength;
            covered = position;
            yield frame(
                `No long match: emit ${triple.extraLength} literal byte(s) as an extra block.`,
                5,
                position - triple.extraLength,
                [...emitted],
            );
        }
    }
    yield frame(
        `Apply the patch: add each diff byte to the old sequence and copy each extra byte; ${reconstructed.length} byte(s) rebuilt, match: ${roundTrip}.`,
        6,
        covered,
        ctrl,
    );
    yield frame(
        `After every triple, advance the old position by the seek field and continue.`,
        7,
        covered,
        ctrl,
    );
    yield frame(
        `Done: ${ctrl.length} control triple(s), ${diff.length} diff byte(s), ${extra.length} extra byte(s) for ${newData.length} new byte(s).`,
        8,
        covered,
        ctrl,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two versions of a file share long stretches. bsdiff finds those stretches by sorting all suffixes of the old file and binary-searching for each new position. A shared stretch is not copied directly; instead the byte-wise difference is stored, which stays small when the two versions are similar. Bytes with no good match are stored literally. The control triples tell the patcher how many diff bytes, how many literal bytes, and how far to jump in the old file.",
        invariants: [
            "Every diff byte is the new byte minus the old byte at the aligned position, modulo 256.",
            "Every extra byte is copied verbatim from the new sequence.",
            "The seek field moves the patcher's old position without producing output.",
        ],
        correctness:
            "The patcher maintains an old position and a new position. For a diff triple it adds each stored difference to the old byte at the aligned position, which recovers the new byte because addition modulo 256 inverts subtraction. For an extra triple it copies stored literals. The seek triple changes only the old position, matching the alignment the encoder used. Since the encoder emits triples covering the new sequence in order, replaying them produces exactly the new sequence.",
        complexityRationale:
            "Sorting m suffixes with a comparison sort costs O(m log m) comparisons, each up to O(m) bytes in the worst case. Matching each of n positions does a binary search over m suffixes with O(L) prefix checks. The suffix array, triples, and byte streams are all linear in the input sizes.",
        uses: [
            "Shipping binary updates that contain only the changed parts",
            "Efficient over-the-air updates for firmware and applications",
            "Versioned storage that keeps one base copy plus small patches",
        ],
        references: [
            "Percival, Naive Differences of Executable Code, 2003",
            "Macdonald, bsdiff and bspatch, 2006",
            "Manber and Myers, Suffix Arrays: A New Method for On-Line String Searches, SIAM Journal on Computing, 1993",
        ],
        workedExample:
            "Old text 'abcXdef' and new text 'abcYdef'. The suffix sort exposes the shared prefix abc. The diff block stores Y minus X for the changed byte, and the patcher adds that difference to X to recover Y. The surrounding matches are stored as diff blocks too, with a seek triple when the old alignment jumps. Replaying the triples rebuilds 'abcYdef'.",
    },
    id: "bsdiff",
    name: "bsdiff Binary Delta",
    category: "production-systems",
    complexity: { time: "O(m log m + n log m · L)", space: "O(m + n)" },
    defaultInput: { oldText: "the quick brown fox", newText: "the quick red fox jumps" },
    visualType: "array",
    run,
    pseudocode: [
        "read the old and new byte sequences",
        "sort the suffixes of the old sequence",
        "for each position in the new sequence find the longest old match by binary search",
        "if the match is long enough, emit a diff block of that length",
        "record a control triple with the seek needed to reach the match",
        "otherwise gather literal bytes and emit them as an extra block",
        "apply the patch by adding diff bytes to the old sequence and copying extra bytes",
        "adjust the old position by the seek and repeat",
        "done: return the control triples, diff, and extra streams",
    ],
};

export default module;
