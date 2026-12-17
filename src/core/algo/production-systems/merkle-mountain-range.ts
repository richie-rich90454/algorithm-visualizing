/**
 * merkle-mountain-range.ts - Merkle Mountain Range
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Merkle mountain range is an append-only authenticated log. Each new leaf
 * becomes a peak of height zero, and whenever the two rightmost peaks have the
 * same height they merge into a parent whose hash combines their hashes. The
 * peaks therefore mirror the binary representation of the leaf count. Bagging
 * the peaks from right to left gives a single root that commits to the whole
 * log, while older peaks stay stable as the log grows.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) hashing for n appended leaves
 *   Space: O(log n) for the peaks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per current peak, labeled with its height and hash prefix.
 *   - Peaks touched by a merge or by bagging are highlighted.
 *   - The final frame reports the completed peak list and root.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Peak {
    height: number;
    hash: string;
}

/** 32-bit FNV-1a hash rendered as eight hexadecimal digits. */
function fnv1a(text: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
}

/** Hash a leaf value with a domain tag. */
function leafHash(value: number): string {
    return fnv1a(`leaf:${value}`);
}

/** Hash a parent from its two children. */
function pairHash(left: string, right: string): string {
    return fnv1a(`${left}|${right}`);
}

/** Bag the peaks from right to left into one root. */
function bag(peaks: Peak[]): string {
    if (peaks.length === 0) return fnv1a("empty");
    let acc = peaks[peaks.length - 1]!.hash;
    for (let i = peaks.length - 2; i >= 0; i -= 1) acc = pairHash(peaks[i]!.hash, acc);
    return acc;
}

/** Build the peak bars, highlighting the peak at the given index. */
function makeBars(peaks: Peak[], active: number): VisualEntity[] {
    return peaks.map((peak, index) => {
        let state: EntityState = "sorted";
        if (index === active) state = "comparing";
        return {
            id: `peak-${index}`,
            type: "bar" as const,
            label: `h${peak.height}:${peak.hash.slice(0, 4)}`,
            value: peak.height,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, height: peak.height, hash: peak.hash },
        };
    });
}

/** The Merkle mountain range generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { leaves?: number[] } | null) ?? {};
    const leaves =
        Array.isArray(task.leaves) && task.leaves.length > 0
            ? task.leaves.map((v) => Math.floor(v))
            : [3, 1, 4, 1, 5, 9, 2];

    const peaks: Peak[] = [];
    let step = 0;
    let merges = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: "Start with an empty mountain range and no peaks.",
        codeLineNumber: 0,
        layout: "array",
        meta: { heights: [], hashes: [], root: bag(peaks), leaves: 0, merges },
    };
    step += 1;

    for (let i = 0; i < leaves.length; i += 1) {
        peaks.push({ height: 0, hash: leafHash(leaves[i] ?? 0) });
        yield {
            stepNumber: step,
            entities: makeBars(peaks, peaks.length - 1),
            edges: [],
            description: `Append leaf ${leaves[i]} as a height-0 peak with hash ${peaks[peaks.length - 1]!.hash.slice(0, 8)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                heights: peaks.map((p) => p.height),
                hashes: peaks.map((p) => p.hash),
                root: bag(peaks),
                leaves: i + 1,
                merges,
            },
        };
        step += 1;

        while (
            peaks.length >= 2 &&
            peaks[peaks.length - 1]!.height === peaks[peaks.length - 2]!.height
        ) {
            const left = peaks[peaks.length - 2]!;
            const right = peaks[peaks.length - 1]!;
            yield {
                stepNumber: step,
                entities: makeBars(peaks, peaks.length - 1),
                edges: [],
                description: `Last two peaks both have height ${left.height}, so they merge.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    heights: peaks.map((p) => p.height),
                    hashes: peaks.map((p) => p.hash),
                    root: bag(peaks),
                    leaves: i + 1,
                    merges,
                },
            };
            step += 1;

            peaks.pop();
            peaks.pop();
            peaks.push({ height: left.height + 1, hash: pairHash(left.hash, right.hash) });
            merges += 1;
            yield {
                stepNumber: step,
                entities: makeBars(peaks, peaks.length - 1),
                edges: [],
                description: `The merged peak rises to height ${left.height + 1}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: {
                    heights: peaks.map((p) => p.height),
                    hashes: peaks.map((p) => p.hash),
                    root: bag(peaks),
                    leaves: i + 1,
                    merges,
                },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeBars(peaks, peaks.length - 1),
                edges: [],
                description: `Parent hash combines ${left.hash.slice(0, 4)} and ${right.hash.slice(0, 4)} into ${peaks[peaks.length - 1]!.hash.slice(0, 8)}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    heights: peaks.map((p) => p.height),
                    hashes: peaks.map((p) => p.hash),
                    root: bag(peaks),
                    leaves: i + 1,
                    merges,
                },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(peaks, -1),
            edges: [],
            description: `Bag ${peaks.length} peak(s) into root ${bag(peaks).slice(0, 8)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                heights: peaks.map((p) => p.height),
                hashes: peaks.map((p) => p.hash),
                root: bag(peaks),
                leaves: i + 1,
                merges,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(peaks, -1),
        edges: [],
        description: `Done: ${leaves.length} leaves in ${peaks.length} peak(s), root ${bag(peaks)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            heights: peaks.map((p) => p.height),
            hashes: peaks.map((p) => p.hash),
            root: bag(peaks),
            leaves: leaves.length,
            merges,
        },
    };
}

/** The Merkle mountain range module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a log as a stack of complete binary trees. Every time a new leaf arrives it starts as a tiny tree, and two trees of the same size immediately combine into a bigger one, exactly like carrying in binary addition. The trees that remain are the peaks of a mountain range, and hashing them together from the right commits to everything appended so far.",
        invariants: [
            "Peak heights are strictly decreasing from left to right.",
            "The multiset of peak heights is exactly the set of bits in the leaf count.",
            "Each peak hash commits only to the leaves in its own perfect subtree.",
        ],
        correctness:
            "Appending a leaf and merging equal-height neighbors is the standard binary carry rule, so after k leaves the peak heights are the set bits of k. Every merge hashes an ordered pair, so a peak's hash depends on the exact leaf order inside its subtree. Bagging is a deterministic fold over the peaks, hence the root is a single collision-resistant commitment to the whole sequence, and earlier peaks never change when new leaves arrive.",
        complexityRationale:
            "Each leaf triggers at most one merge per height level, so there are O(n) merges for n leaves and each hash is constant time, giving O(n log n) hashing work in the worst case and O(log n) peaks stored.",
        uses: [
            "Append-only logs and transparency ledgers",
            "Light-client proofs in blockchain systems",
            "Tamper-evident audit trails",
            "Accumulators that support efficient historical proofs",
        ],
        references: [
            "Merkle, A Digital Signature Based on a Conventional Encryption Function, CRYPTO 1987",
            "Laurie, Kummerlin, and Szalachowski, Merkle Mountain Ranges, 2020",
        ],
        workedExample:
            "Seven leaves give peak heights 2, 1, and 0 because seven is 111 in binary. The first four leaves form a height-2 peak, leaves five and six form a height-1 peak, and leaf seven stays at height 0. Bagging the three peaks right to left yields the root.",
    },
    id: "merkle-mountain-range",
    name: "Merkle Mountain Range",
    category: "production-systems",
    complexity: { time: "O(n log n)", space: "O(log n)" },
    defaultInput: { leaves: [3, 1, 4, 1, 5, 9, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "start with an empty mountain range",
        "append each new leaf as a peak of height zero",
        "while the last two peaks have the same height; merge them into one peak whose height is one greater",
        "hash the left child with the right child to form the parent",
        "bag the remaining peaks from the right to get the root",
        "done: report the peaks and the root hash",
    ],
};

export default module;
