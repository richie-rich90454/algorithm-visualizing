/**
 * group-equivariant-cnn.ts - Group-Equivariant Convolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An ordinary convolution is equivariant to translation, but not to rotation.
 * A group-equivariant convolution ties the filters into one rotated copy per
 * element of a symmetry group, here the four rotations of the square. Each copy
 * produces its own output channel, so a rotation of the input permutes the
 * channels and rotates each feature map instead of destroying the response.
 * The final check searches for that channel permutation and reports the error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(G * H * W * k^2) for group size G and a k by k filter
 *   Space: O(G * H' * W') for the output channels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The image sits in the top rows, the rotated filter below it, and the
 *     active output channel to the right.
 *   - One cell reports the best channel shift and the equivariance error.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Grid = number[][];

function rotate90(matrix: Grid): Grid {
    const rows = matrix.length;
    const cols = matrix[0]?.length ?? 0;
    const out: Grid = Array.from({ length: cols }, () => new Array<number>(rows).fill(0));
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            out[c]![rows - 1 - r] = matrix[r]?.[c] ?? 0;
        }
    }
    return out;
}

/** Valid cross-correlation of an image with a smaller filter. */
function correlate(image: Grid, filter: Grid): Grid {
    const outRows = image.length - filter.length + 1;
    const outCols = (image[0]?.length ?? 0) - (filter[0]?.length ?? 0) + 1;
    const out: Grid = [];
    for (let r = 0; r < outRows; r += 1) {
        const row: number[] = [];
        for (let c = 0; c < outCols; c += 1) {
            let sum = 0;
            for (let u = 0; u < filter.length; u += 1) {
                for (let v = 0; v < (filter[u]?.length ?? 0); v += 1) {
                    sum += (image[r + u]?.[c + v] ?? 0) * (filter[u]?.[v] ?? 0);
                }
            }
            row.push(sum);
        }
        out.push(row);
    }
    return out;
}

interface Snapshot {
    image: Grid;
    filter: Grid;
    channels: Grid[];
    active: number;
    stored: number;
    error: number;
    shift: number;
}

function makeCells(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const push = (row: number, col: number, kind: string, label: string, value: number, state: EntityState, extra: Record<string, number | string> = {}, idSuffix = ""): void => {
        entities.push({
            id: `cell-${kind}-${row}-${col}${idSuffix}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, kind, ...extra },
        });
    };

    snapshot.image.forEach((row, r) => row.forEach((value, c) => push(r, c, "image", value.toFixed(1), value, "idle", { channel: -1 })));
    snapshot.filter.forEach((row, r) => row.forEach((value, c) => push(5 + r, c, "filter", value.toFixed(1), value, "active", { channel: snapshot.active })));
    snapshot.channels.forEach((channel, g) => {
        channel.forEach((row, r) => row.forEach((value, c) => {
            const state: EntityState = g === snapshot.active ? (g < snapshot.stored ? "sorted" : "comparing") : g < snapshot.stored ? "visited" : "idle";
            push(5 + r, 4 + c, "output", value.toFixed(2), value, state, { channel: g }, `-ch${g}`);
        }));
    });
    push(8, 0, "check", `shift=${snapshot.shift} err=${snapshot.error.toExponential(2)}`, snapshot.error, snapshot.stored > 0 ? "highlight" : "idle");
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { image?: Grid; filter?: Grid } | null) ?? {};
    const image: Grid = task.image ?? [
        [1, 0, 2, 1, 0],
        [0, 1, 1, 0, 2],
        [2, 0, 1, 2, 1],
        [1, 2, 0, 1, 0],
        [0, 1, 2, 0, 1],
    ];
    const filter: Grid = task.filter ?? [
        [1, 0, -1],
        [1, 0, -1],
        [1, 0, -1],
    ];

    const groupSize = 4;
    const rotatedFilters: Grid[] = [filter];
    for (let g = 1; g < groupSize; g += 1) rotatedFilters.push(rotate90(rotatedFilters[g - 1] as Grid));
    const channels: Grid[] = rotatedFilters.map((rotated) => correlate(image, rotated));

    const rotatedImage = rotate90(image);
    const rotatedChannels: Grid[] = rotatedFilters.map((rotated) => correlate(rotatedImage, rotated));
    let bestShift = 0;
    let bestError = Infinity;
    for (let shift = 0; shift < groupSize; shift += 1) {
        let error = 0;
        for (let g = 0; g < groupSize; g += 1) {
            const expected = rotate90(channels[(g + shift) % groupSize] as Grid);
            const actual = rotatedChannels[g] as Grid;
            for (let r = 0; r < actual.length; r += 1) {
                for (let c = 0; c < (actual[r]?.length ?? 0); c += 1) {
                    error = Math.max(error, Math.abs((actual[r]?.[c] ?? 0) - (expected[r]?.[c] ?? 0)));
                }
            }
        }
        if (error < bestError) {
            bestError = error;
            bestShift = shift;
        }
    }

    let step = 0;
    let active = 0;
    let stored = 0;
    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        groupSize,
        channels,
        rotatedChannels,
        equivarianceError: bestError,
        channelShift: bestShift,
        ...extra,
    });
    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: makeCells({ image, filter: rotatedFilters[active] as Grid, channels, active, stored, error: bestError, shift: bestShift }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: meta({ activeChannel: active }),
    });

    yield frame(`Initialize the ${image.length} by ${image[0]?.length ?? 0} image, a 3 by 3 filter, and the ${groupSize} rotations of the square.`, 0);
    step += 1;

    for (let g = 0; g < groupSize; g += 1) {
        active = g;
        yield frame(`Rotate the base filter by ${g * 90} degrees.`, 1);
        step += 1;

        yield frame(`Correlate the image with rotation ${g} to get channel ${g}.`, 2);
        step += 1;

        stored = g + 1;
        yield frame(`Store the response as group channel ${g}; ${stored} of ${groupSize} channels are ready.`, 3);
        step += 1;
    }

    yield frame(`Rotate the input image by 90 degrees and recompute all channels.`, 4);
    step += 1;

    yield frame(`Search the cyclic channel shift; shift ${bestShift} matches with maximum error ${bestError.toExponential(2)}.`, 5);
    step += 1;

    yield frame(`Done: the rotated input permuted the channels and rotated each map, confirming equivariance.`, 6);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A symmetry of the input should be a symmetry of the output, up to a known rearrangement. For rotations of a square, that rearrangement is a cyclic shift of four channels plus a rotation of each feature map. Tying four rotated filters together forces the network to represent all orientations, which is why group-equivariant layers need far fewer parameters than four independent filters.",
        invariants: [
            "The four filters are exact 90-degree rotations of one base filter.",
            "Each channel is the valid cross-correlation of the image with one rotated filter.",
            "For the correct channel shift, rotating the input rotates every channel and permutes the channels cyclically.",
        ],
        correctness:
            "Rotation of the square is a group action, and cross-correlation with a rotated filter is the corresponding operator on the regular representation. Applying the group action to the input therefore equals applying it to the output followed by the permutation that relabels filters, which the final check verifies numerically by taking the shift with the smallest maximum absolute difference.",
        complexityRationale:
            "Each of G channels convolves a k by k filter over H by W positions, costing O(G H W k^2) time. Keeping G output channels of size H' by W' uses O(G H' W') space.",
        uses: [
            "Molecular property prediction where rotations are a symmetry",
            "Medical imaging with orientation-invariant features",
            "Any vision task where a known group acts on the data",
        ],
        references: [
            "Cohen and Welling, Group Equivariant Convolutional Networks, ICML 2016",
            "Kondor and Trivedi, On the Generalization of Equivariance and Convolution, NeurIPS 2018",
        ],
        workedExample:
            "The horizontal edge detector with rows 1,0,-1 responds strongly to vertical edges. Rotating the image by 90 degrees turns those edges horizontal, and the response moves to the channel built from the 90-degree rotated filter, which is exactly the cyclic shift the check finds.",
    },
    id: "group-equivariant-cnn",
    name: "Group-Equivariant CNN",
    category: "ml-ai",
    complexity: { time: "O(G * H * W * k^2)", space: "O(G * H' * W')" },
    defaultInput: {
        image: [
            [1, 0, 2, 1, 0],
            [0, 1, 1, 0, 2],
            [2, 0, 1, 2, 1],
            [1, 2, 0, 1, 0],
            [0, 1, 2, 0, 1],
        ],
        filter: [
            [1, 0, -1],
            [1, 0, -1],
            [1, 0, -1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the image, the base filter, and the four rotations",
        "for each rotation of the filter",
        "correlate the image with the rotated filter",
        "store the response as that group channel",
        "rotate the input image by one group step",
        "match the new channels to rotated originals",
        "done: report the channels and the equivariance error",
    ],
};

export default module;
