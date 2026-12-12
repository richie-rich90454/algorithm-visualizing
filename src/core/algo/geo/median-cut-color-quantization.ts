/**
 * median-cut-color-quantization.ts - Median Cut Color Quantization.
 *
 * Reduces a list of RGB colors to a small palette. One box starts with every
 * color; repeatedly the box with the widest color range is split along its
 * longest channel at the median, until the requested number of boxes exists.
 * Each box contributes its mean color to the palette.
 *
 * Time O(k * n log n), space O(n + k).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type RGB = [number, number, number];

const DEFAULT_COLORS: RGB[] = [
    [220, 20, 20],
    [200, 40, 30],
    [240, 10, 10],
    [20, 200, 20],
    [30, 180, 40],
    [10, 220, 30],
    [20, 20, 220],
    [30, 40, 200],
    [10, 10, 240],
    [200, 200, 20],
    [20, 200, 200],
    [200, 20, 200],
];

function clampChannel(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(255, Math.round(n)));
}

function normalizeColors(raw: unknown): RGB[] {
    if (!Array.isArray(raw)) return DEFAULT_COLORS;
    const colors: RGB[] = [];
    raw.slice(0, 24).forEach((entry) => {
        if (!Array.isArray(entry)) return;
        colors.push([clampChannel(entry[0]), clampChannel(entry[1]), clampChannel(entry[2])]);
    });
    return colors.length > 0 ? colors : DEFAULT_COLORS;
}

function hex(color: RGB): string {
    return `#${color.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function meanOf(colors: RGB[], indices: number[]): RGB {
    if (indices.length === 0) return [0, 0, 0];
    const sum = [0, 0, 0];
    for (const index of indices) {
        const color = colors[index] ?? [0, 0, 0];
        sum[0] += color[0];
        sum[1] += color[1];
        sum[2] += color[2];
    }
    return [
        Math.round(sum[0]! / indices.length),
        Math.round(sum[1]! / indices.length),
        Math.round(sum[2]! / indices.length),
    ];
}

/** Longest channel of a box and its extent. */
function widestChannel(colors: RGB[], indices: number[]): { channel: number; range: number } {
    const lo = [255, 255, 255];
    const hi = [0, 0, 0];
    for (const index of indices) {
        const color = colors[index] ?? [0, 0, 0];
        for (let c = 0; c < 3; c += 1) {
            lo[c] = Math.min(lo[c]!, color[c]!);
            hi[c] = Math.max(hi[c]!, color[c]!);
        }
    }
    let channel = 0;
    let range = hi[0]! - lo[0]!;
    for (let c = 1; c < 3; c += 1) {
        const r = hi[c]! - lo[c]!;
        if (r > range) {
            range = r;
            channel = c;
        }
    }
    return { channel, range };
}

function makeCells(
    colors: RGB[],
    boxes: number[][],
    states: Map<number, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    boxes.forEach((box, row) => {
        box.forEach((index, col) => {
            const color = colors[index] ?? [0, 0, 0];
            cells.push({
                id: `color-${index}`,
                type: "cell" as const,
                label: hex(color),
                value: hex(color),
                state: states.get(index) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, box: row, colorIndex: index },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { colors?: unknown; paletteSize?: unknown } | null) ?? {};
    const colors = normalizeColors(task.colors);
    const requested = Number(task.paletteSize);
    const paletteSize = Math.min(
        colors.length,
        Math.max(2, Number.isFinite(requested) ? Math.floor(requested) : 6),
    );

    let boxes: number[][] = [colors.map((_c, index) => index)];
    let step = 0;

    const emit = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => {
        const maxLen = boxes.reduce((m, box) => Math.max(m, box.length), 1);
        return {
            stepNumber: step++,
            entities: makeCells(colors, boxes, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { rows: boxes.length, cols: maxLen, boxes: boxes.length, paletteSize, ...meta },
        };
    };

    yield emit(
        `Start with one box holding ${colors.length} colors; the target palette has ${paletteSize} entries.`,
        0,
        new Map(colors.map((_c, index) => [index, "active" as EntityState])),
        { colors: colors.map(hex) },
    );

    while (boxes.length < paletteSize && boxes.some((box) => box.length >= 2)) {
        yield emit(
            `Boxes: ${boxes.length} of ${paletteSize}. Choose the box with the widest range.`,
            1,
            new Map(),
            { boxes: boxes.length },
        );

        let chosen = 0;
        let chosenWidth = widestChannel(colors, boxes[0] ?? []);
        for (let b = 1; b < boxes.length; b += 1) {
            const width = widestChannel(colors, boxes[b] ?? []);
            const better =
                width.range > chosenWidth.range ||
                (width.range === chosenWidth.range && (boxes[b]?.length ?? 0) > (boxes[chosen]?.length ?? 0));
            if (better) {
                chosen = b;
                chosenWidth = width;
            }
        }
        const boxIndices = boxes[chosen] ?? [];
        const activeStates = new Map<number, EntityState>();
        for (const index of boxIndices) activeStates.set(index, "active");
        yield emit(
            `Box ${chosen} has ${boxIndices.length} colors and widest range ${chosenWidth.range}.`,
            2,
            activeStates,
            { box: chosen, range: chosenWidth.range, count: boxIndices.length },
        );

        const channel = chosenWidth.channel;
        const channelName = ["red", "green", "blue"][channel] ?? "red";
        yield emit(
            `Split box ${chosen} along the ${channelName} channel.`,
            3,
            activeStates,
            { box: chosen, channel },
        );

        const sorted = [...boxIndices].sort((a, b) => {
            const ca = colors[a] ?? [0, 0, 0];
            const cb = colors[b] ?? [0, 0, 0];
            return ca[channel]! - cb[channel]! || ca[0]! - cb[0]! || ca[1]! - cb[1]! || ca[2]! - cb[2]!;
        });
        boxes[chosen] = sorted;
        const mid = Math.floor(sorted.length / 2);
        const sortedStates = new Map<number, EntityState>();
        sorted.forEach((index, position) => sortedStates.set(index, position < mid ? "comparing" : "pivot"));
        yield emit(
            `Sort box ${chosen} by ${channelName}; split after position ${mid}.`,
            4,
            sortedStates,
            { box: chosen, channel, median: mid },
        );

        const left = sorted.slice(0, mid);
        const right = sorted.slice(mid);
        boxes = [...boxes.slice(0, chosen), left, right, ...boxes.slice(chosen + 1)];
        const splitStates = new Map<number, EntityState>();
        left.forEach((index) => splitStates.set(index, "comparing"));
        right.forEach((index) => splitStates.set(index, "sorted"));
        yield emit(
            `Replace box ${chosen} with a left box of ${left.length} and a right box of ${right.length}.`,
            5,
            splitStates,
            { box: chosen, channel, left: left.length, right: right.length },
        );
    }

    const palette = boxes.map((box) => meanOf(colors, box));
    const assignment: number[] = new Array<number>(colors.length).fill(0);
    boxes.forEach((box, b) => box.forEach((index) => {
        assignment[index] = b;
    }));
    let error = 0;
    colors.forEach((color, index) => {
        const boxIndex = assignment[index] ?? 0;
        const rep = palette[boxIndex] ?? [0, 0, 0];
        error += (color[0] - rep[0]) ** 2 + (color[1] - rep[1]) ** 2 + (color[2] - rep[2]) ** 2;
    });

    const paletteCells: VisualEntity[] = palette.map((color, index) => ({
        id: `color-${index}`,
        type: "cell" as const,
        label: hex(color),
        value: hex(color),
        state: "sorted" as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, box: index, size: boxes[index]?.length ?? 0 },
    }));
    yield {
        stepNumber: step++,
        entities: paletteCells,
        edges: [],
        description: `Done: ${palette.length}-color palette with total squared error ${error}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 1,
            cols: palette.length,
            boxes: boxes.length,
            paletteSize,
            palette: palette.map(hex),
            assignment,
            error,
        },
    };
}

const module: AlgorithmModule = {
    id: "median-cut-color-quantization",
    name: "Median Cut Color Quantization",
    category: "geometry",
    complexity: { time: "O(k·n log n)", space: "O(n + k)" },
    defaultInput: { colors: DEFAULT_COLORS, paletteSize: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up one box holding every input color",
        "while there are fewer boxes than the palette size and some box can split",
        "  pick the box with the largest color range",
        "  choose its longest channel as the split axis",
        "  sort that box's colors along the channel and split at the median",
        "  replace the box with the two halves",
        "done: average each box for the palette and map colors to their box",
    ],
    education: {
        intuition:
            "Colors that look alike should share a palette entry. Median cut keeps groups compact by repeatedly taking the most spread-out group and cutting it in half along the channel where it varies most. Each final group is represented by its average color.",
        invariants: [
            "The boxes always partition the input colors.",
            "Every split produces two nonempty boxes, so the box count grows by exactly one.",
            "Each palette entry is the mean of the colors assigned to its box.",
        ],
        correctness:
            "The procedure terminates because each iteration increases the box count by one up to the palette size or until no box has two colors. The final boxes are a partition, so assigning every color to its box's mean is well defined. Median cuts do not claim to minimize squared error exactly; they greedily reduce the largest range, which is why the reported error is an upper bound on the optimal quantizer error for the same palette size.",
        complexityRationale:
            "Each split sorts one box, costing at most O(n log n), and there are at most k-1 splits, so the time is O(k·n log n). Storing the colors, boxes, and palette takes O(n + k) space.",
        uses: [
            "Reducing images to a small indexed palette",
            "Color compression for GIF and embedded displays",
            "Choosing representative colors for data visualization",
        ],
        references: [
            "Heckbert, Color Image Quantization for Frame Buffer Display, SIGGRAPH 1982",
            "Gervautz and Purgathofer, A Simple Method for Color Quantization: Octree Quantization, 1990",
            "Szeliski, Computer Vision: Algorithms and Applications, Springer, 2022",
        ],
        workedExample:
            "Twelve colors in three tight clusters (reds, greens, blues) with a palette size of 3: the first cut separates the widest channel, the next cuts the widest remaining group, and the final palette lands near one average per cluster, so every color maps to a close entry with small error.",
    },
};

export default module;
