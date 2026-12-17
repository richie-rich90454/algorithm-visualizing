/**
 * russian-doll-envelopes.ts - Russian Doll Envelopes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An envelope [w, h] fits inside another when both its width and its height
 * are strictly smaller. The longest nesting chain is found in two moves:
 * sort by width ascending and, for equal widths, height descending, then find
 * the longest strictly increasing subsequence (LIS) of the heights. The
 * descending tie-break is the key trick: two envelopes of the same width can
 * never join the same chain, because the later one always has the smaller
 * height.
 *
 * The LIS itself is computed with patience sorting: `tails[len]` is the
 * smallest possible tail height of an increasing chain of length len + 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) - one sort plus a binary search per envelope
 *   Space: O(n) for the tails and their owners
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The envelope being processed is YELLOW (comparing).
 *   - The tail probed by the binary search is PURPLE (pivot).
 *   - Envelopes that currently own a tail are PINK (highlight).
 *   - The chain that survives at the end is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Equal widths never chain, thanks to the descending height tie-break.
 *   - Equal heights never chain either: the search replaces the first tail
 *     that is greater than or equal to the height.
 *   - Invalid entries are ignored; an empty list nests zero envelopes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT: number[][] = [
    [5, 4],
    [6, 4],
    [6, 7],
    [2, 3],
];

function normalize(input: unknown): number[][] {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const pairs: number[][] = [];
    for (const item of source) {
        if (Array.isArray(item) && item.length >= 2) {
            const width = Number(item[0]);
            const height = Number(item[1]);
            if (Number.isFinite(width) && Number.isFinite(height)) {
                pairs.push([Math.trunc(width), Math.trunc(height)]);
            }
        }
    }
    return pairs;
}

function makeBars(items: number[][], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return items.map(([width, height], index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${width ?? 0}×${height ?? 0}`,
        value: height ?? 0,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, envelopeWidth: width ?? 0, envelopeHeight: height ?? 0 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const items = normalize(input);

    let step = 0;
    let comparisons = 0;
    const tails: number[] = [];
    const owners: number[] = [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(items, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { chains: tails.length, comparisons, ...extra },
    });

    yield frame(new Map(), "Russian doll envelopes: each bar shows width×height.", 0);
    step += 1;

    items.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0) || (b[1] ?? 0) - (a[1] ?? 0));
    yield frame(
        new Map<number, EntityState>(
            items.map((_, index): [number, EntityState] => [index, "highlight"]),
        ),
        "Sorted by width ascending; equal widths now run height descending.",
        1,
    );
    step += 1;

    for (let index = 0; index < items.length; index += 1) {
        const height = items[index]?.[1] ?? 0;
        const ownerStates = new Map<number, EntityState>(
            owners.map((owner) => [owner, "highlight" as EntityState]),
        );
        ownerStates.set(index, "comparing");
        yield frame(
            ownerStates,
            `Envelope ${index} has height ${height}; searching the tails.`,
            2,
            { index },
        );
        step += 1;

        let lo = 0;
        let hi = tails.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            comparisons += 1;
            const probe = tails[mid] ?? 0;
            const probeStates = new Map<number, EntityState>(ownerStates);
            if (owners[mid] !== undefined) probeStates.set(owners[mid] as number, "pivot");
            yield frame(
                probeStates,
                `Probe tail ${mid} = ${probe}: ${probe < height ? "search right" : "search left"}.`,
                3,
                { index, mid },
            );
            step += 1;
            if (probe < height) lo = mid + 1;
            else hi = mid;
        }

        const extendsChain = lo === tails.length;
        tails[lo] = height;
        owners[lo] = index;
        const placedStates = new Map<number, EntityState>(
            owners.map((owner) => [owner, "highlight" as EntityState]),
        );
        placedStates.set(index, "sorted");
        yield frame(
            placedStates,
            extendsChain
                ? `Height ${height} extends the longest chain to ${tails.length}.`
                : `Height ${height} replaces tail ${lo}, keeping the chain of length ${tails.length} smallest.`,
            4,
            { index, slot: lo },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>(
        owners.map((owner) => [owner, "sorted" as EntityState]),
    );
    yield frame(
        finalStates,
        `Done: the longest nesting chain has ${tails.length} envelope(s).`,
        5,
        { result: tails.length },
    );
}

const module: AlgorithmModule = {
    id: "russian-doll-envelopes",
    name: "Russian Doll Envelopes",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the envelopes",
        "sort by width ascending, breaking ties by height descending",
        "let tails be the smallest tail height for each chain length",
        "for each envelope, binary-search its height in tails",
        "replace the first tail that is at least the height; append if none is",
        "done: the number of tails is the longest nesting chain",
    ],
    education: {
        intuition:
            "Sorting by width turns the two-dimensional nesting problem into a one-dimensional one: a chain must increase in height as it moves right. Equal widths are the trap, so their heights are ordered descending - any two envelopes of the same width then appear in the wrong order for an increasing subsequence. Patience sorting keeps, for every chain length, the smallest possible final height, and a binary search finds the slot a new height belongs to.",
        invariants: [
            "tails[len] is the smallest tail height among all increasing chains of length len + 1 seen so far.",
            "tails is strictly increasing from left to right.",
            "Every owner in tails comes from an envelope that was processed after the previous owner and has a larger height.",
        ],
        correctness:
            "After the width-descending-height sort, an increasing subsequence of heights is exactly a nesting chain: widths strictly increase along the sequence, and equal widths cannot contribute two entries because their heights are descending. The patience invariant is preserved by each replacement, which never lengthens a chain except when the height is larger than every tail. At the end the number of tails equals the length of the longest increasing subsequence, hence the largest nesting chain.",
        complexityRationale:
            "Sorting costs O(n log n). Each envelope performs one binary search over at most n tails, so the total is O(n log n) comparisons and the tails array uses O(n) space.",
        uses: [
            "Box and pallet nesting in logistics",
            "Window and layout containment checks",
            "Teaching the sort-then-LIS reduction for partial orders",
        ],
        references: [
            "LeetCode 354, Russian Doll Envelopes",
            "Schensted, Longest increasing and decreasing subsequences, Canadian Journal of Mathematics, 1961",
        ],
        workedExample:
            "For [[5,4],[6,4],[6,7],[2,3]] the sorted order is [2,3], [5,4], [6,7], [6,4]. The heights 3, 4, 7, 4 build tails [3], [3,4], [3,4,7], and the last 4 replaces the tail 4 at slot 1, leaving [3,4,7]; the chain length is 3, realized by [2,3] inside [5,4] inside [6,7].",
    },
};

export default module;
