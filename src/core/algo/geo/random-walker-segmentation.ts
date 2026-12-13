/**
 * random-walker-segmentation.ts - Random Walker Image Segmentation.
 *
 * Each pixel is a vertex of a grid graph whose edge weights fall off with the
 * intensity difference: w = exp(-beta * (dI / 255)^2). A foreground seed has
 * probability 1 and a background seed 0. The probability that a random walk
 * from a pixel reaches a foreground seed first is harmonic:
 *
 *   p_i = (sum over neighbors j of w_ij * p_j) / (sum over neighbors j of w_ij)
 *
 * Gauss-Seidel sweeps solve that linear system in place; thresholding at 0.5
 * gives the segmentation.
 *
 * Time O(sweeps * pixels * 4), space O(pixels).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_GRID = [
    [10, 10, 30, 200],
    [10, 20, 40, 200],
    [40, 30, 20, 200],
    [200, 200, 200, 200],
];

const DEFAULT_SEEDS = [
    { x: 0, y: 0, label: 1 },
    { x: 1, y: 0, label: 1 },
    { x: 3, y: 3, label: 0 },
    { x: 2, y: 3, label: 0 },
];

interface Seed {
    x: number;
    y: number;
    label: 0 | 1;
}

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function normalizeGrid(raw: unknown): number[][] {
    if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_GRID;
    const source = raw.slice(0, 6);
    const first = Array.isArray(source[0]) ? source[0] : [];
    const cols = Math.max(3, Math.min(6, first.length > 0 ? first.length : 4));
    return source.map((row) => {
        const values = Array.isArray(row) ? row : [];
        const out: number[] = [];
        for (let c = 0; c < cols; c += 1) out.push(clampInt(values[c], 0, 0, 255));
        return out;
    });
}

function normalizeSeeds(raw: unknown, rows: number, cols: number): Seed[] {
    if (!Array.isArray(raw)) raw = DEFAULT_SEEDS;
    const seeds: Seed[] = [];
    const seen = new Set<string>();
    (raw as unknown[]).forEach((entry) => {
        const record = (entry as { x?: unknown; y?: unknown; label?: unknown } | null) ?? {};
        const x = clampInt(record.x, 0, 0, cols - 1);
        const y = clampInt(record.y, 0, 0, rows - 1);
        const label = Number(record.label) >= 0.5 ? 1 : 0;
        const key = `${x},${y}`;
        if (seen.has(key)) return;
        seen.add(key);
        seeds.push({ x, y, label });
    });
    const hasForeground = seeds.some((seed) => seed.label === 1);
    const hasBackground = seeds.some((seed) => seed.label === 0);
    const addSeed = (label: 0 | 1): void => {
        for (let y = rows - 1; y >= 0; y -= 1) {
            for (let x = cols - 1; x >= 0; x -= 1) {
                if (!seen.has(`${x},${y}`)) {
                    seen.add(`${x},${y}`);
                    seeds.push({ x, y, label });
                    return;
                }
            }
        }
    };
    if (!hasForeground) addSeed(1);
    if (!hasBackground) addSeed(0);
    return seeds;
}

function makeCells(
    probabilities: number[][],
    seeds: Seed[],
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const seedAt = new Map<string, Seed>();
    for (const seed of seeds) seedAt.set(`${seed.x},${seed.y}`, seed);
    probabilities.forEach((row, y) => {
        row.forEach((p, x) => {
            const seed = seedAt.get(`${x},${y}`);
            cells.push({
                id: `cell-${x}-${y}`,
                type: "cell" as const,
                label: seed ? (seed.label === 1 ? "FG" : "BG") : p.toFixed(2),
                value: seed ? seed.label : Math.round(p * 1000) / 1000,
                state: states.get(`${x},${y}`) ?? (seed ? (seed.label === 1 ? "sorted" : "visited") : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: y, col: x, x, y, seed: seed ? seed.label : -1, probability: p },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { grid?: unknown; seeds?: unknown; beta?: unknown; maxSweeps?: unknown } | null) ?? {};
    const grid = normalizeGrid(task.grid);
    const rows = grid.length;
    const cols = grid[0]?.length ?? 0;
    const seeds = normalizeSeeds(task.seeds, rows, cols);
    const beta = clampInt(task.beta, 20, 1, 100);
    const maxSweeps = clampInt(task.maxSweeps, 200, 5, 400);

    const probabilities: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0.5));
    const seedMap = new Map<string, Seed>();
    for (const seed of seeds) seedMap.set(`${seed.x},${seed.y}`, seed);

    const neighbors = (x: number, y: number): Array<[number, number]> => {
        const out: Array<[number, number]> = [];
        if (x > 0) out.push([x - 1, y]);
        if (x + 1 < cols) out.push([x + 1, y]);
        if (y > 0) out.push([x, y - 1]);
        if (y + 1 < rows) out.push([x, y + 1]);
        return out;
    };
    const weight = (x: number, y: number, nx: number, ny: number): number => {
        const diff = (grid[y]?.[x] ?? 0) - (grid[ny]?.[nx] ?? 0);
        return Math.exp(-beta * (diff / 255) ** 2);
    };

    let step = 0;
    const emit = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(probabilities, seeds, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, beta, ...meta },
    });

    yield emit(
        `Grid ${rows}x${cols}; edge weights exp(-${beta} * (dI/255)^2).`,
        0,
        new Map(),
        { seeds: seeds.map((seed) => `${seed.x},${seed.y}=${seed.label}`) },
    );

    for (const seed of seeds) {
        probabilities[seed.y]![seed.x] = seed.label;
    }
    yield emit(
        "Pin the seeds: foreground pixels to 1 and background pixels to 0.",
        1,
        new Map(seeds.map((seed) => [`${seed.x},${seed.y}`, seed.label === 1 ? "sorted" : "visited"])),
        { value: 0 },
    );

    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            if (!seedMap.has(`${x},${y}`)) probabilities[y]![x] = 0.5;
        }
    }
    yield emit(
        "Initialize every unseeded pixel to probability 0.5.",
        2,
        new Map(),
        { value: 0.5 },
    );

    let sweep = 0;
    let lastChange = Number.POSITIVE_INFINITY;
    while (sweep < maxSweeps && lastChange > 1e-7) {
        yield emit(
            `Sweep ${sweep}: revisit unseeded pixels in row-major order.`,
            3,
            new Map(),
            { sweep },
        );
        let maxChange = 0;
        for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < cols; x += 1) {
                if (seedMap.has(`${x},${y}`)) continue;
                yield emit(
                    `Pixel (${x}, ${y}): average its neighbors.`,
                    4,
                    new Map([[`${x},${y}`, "active"]]),
                    { sweep, pixel: [x, y] },
                );
                let numerator = 0;
                let denominator = 0;
                for (const [nx, ny] of neighbors(x, y)) {
                    const w = weight(x, y, nx, ny);
                    numerator += w * (probabilities[ny]?.[nx] ?? 0);
                    denominator += w;
                }
                const next = denominator > 0 ? numerator / denominator : (probabilities[y]?.[x] ?? 0.5);
                const change = Math.abs(next - (probabilities[y]?.[x] ?? 0.5));
                maxChange = Math.max(maxChange, change);
                probabilities[y]![x] = next;
                yield emit(
                    `Pixel (${x}, ${y}) becomes ${next.toFixed(4)} (change ${change.toFixed(5)}).`,
                    5,
                    new Map([[`${x},${y}`, "comparing"]]),
                    { sweep, pixel: [x, y], change: Math.round(change * 1e5) / 1e5 },
                );
            }
        }
        lastChange = maxChange;
        yield emit(
            `Sweep ${sweep} finished; largest change ${maxChange.toFixed(6)}.`,
            6,
            new Map(),
            { sweep, maxChange: Math.round(maxChange * 1e6) / 1e6 },
        );
        sweep += 1;
    }

    const flat = probabilities.flat();
    const labels = probabilities.map((row) => row.map((p) => (p > 0.5 ? 1 : 0)));
    const states = new Map<string, EntityState>();
    labels.forEach((row, y) => row.forEach((label, x) => {
        if (!seedMap.has(`${x},${y}`)) states.set(`${x},${y}`, label === 1 ? "comparing" : "unvisited");
    }));
    yield emit(
        `Done after ${sweep} sweep(s): threshold at 0.5 to label every pixel.`,
        7,
        states,
        {
            sweeps: sweep,
            probabilities: flat.map((p) => Math.round(p * 1e6) / 1e6),
            labels: labels.flat(),
        },
    );
}

const module: AlgorithmModule = {
    id: "random-walker-segmentation",
    name: "Random Walker Segmentation",
    category: "geometry",
    complexity: { time: "O(sweeps·pixels)", space: "O(pixels)" },
    defaultInput: { grid: DEFAULT_GRID, seeds: DEFAULT_SEEDS, beta: 20, maxSweeps: 200 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the grid graph with intensity-difference weights and mark the seeds",
        "fix seed probabilities: foreground <- 1, background <- 0",
        "initialize every unseeded pixel to 0.5",
        "repeat until the largest change is below a tolerance",
        "  for each unseeded pixel in scan order",
        "    p <- weighted average of its neighbors' probabilities",
        "    record the largest change over the sweep",
        "done: threshold p at 0.5 to label foreground and background",
    ],
    education: {
        intuition:
            "Imagine releasing a random walker at a pixel and letting it wander on the grid, with steps preferring neighbors of similar intensity. The pixel belongs to the foreground if the walker is more likely to touch a foreground seed first. Those hitting probabilities are harmonic functions, so each unseeded pixel is simply the weighted average of its neighbors.",
        invariants: [
            "Seed probabilities never change from 1 and 0.",
            "Every unseeded probability stays a convex combination of its neighbors, so it remains within 0..1.",
            "The largest change over a sweep is nonincreasing once the iteration approaches the fixed point.",
        ],
        correctness:
            "The hitting probability is the unique harmonic function with the given boundary values. Gauss-Seidel is a fixed-point iteration for that linear system; because the grid graph is connected and the boundary is nonempty, the iteration matrix has spectral radius below one and converges to the unique solution. Thresholding the converged probabilities therefore yields the random walker labels.",
        complexityRationale:
            "A sweep touches every unseeded pixel and looks at at most four neighbors, so one sweep is O(pixels). The number of sweeps depends on the weights and the tolerance, giving O(sweeps·pixels) time. The probability, label, and seed arrays hold O(pixels) entries.",
        uses: [
            "Interactive image segmentation from a few scribbles",
            "Medical image region labeling",
            "Graph-based semi-supervised learning",
        ],
        references: [
            "Grady, Random Walks for Image Segmentation, IEEE TPAMI, 2006",
            "Doyle and Snell, Random Walks and Electric Networks, 1984",
            "Szeliski, Computer Vision: Algorithms and Applications, Springer, 2022",
        ],
        workedExample:
            "On a 4x4 grid split by a sharp intensity boundary, seeds on the two sides give a probability field that jumps across the boundary: interior pixels of each side stay near their seed value, and only the pixels touching the boundary sit near 0.5.",
    },
};

export default module;
