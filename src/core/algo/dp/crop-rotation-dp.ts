/**
 * crop-rotation-dp.ts - Multi-Season Crop Rotation by Dynamic Programming.
 *
 * A farmer picks one crop per season. Profit depends on the crop, on whether it
 * follows the same crop (a rotation penalty) or a different one (a rotation
 * bonus), and on the soil nitrogen level. Legumes add nitrogen while heavy
 * feeders consume it, so the nitrogen state couples the seasons.
 *
 * Backward recurrence:
 *   V[t][p][n] = max over crops c of ( profit(p, c, n) + V[t+1][c][n'] )
 * where n' is the clamped nitrogen after planting c.
 *
 * Time O(T * C^2 * N), space O(T * C * N).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Crop {
    name: string;
    profit: number;
    nitrogenDelta: number;
    nitrogenBonus: number;
}

const DEFAULT_CROPS: Crop[] = [
    { name: "Corn", profit: 4, nitrogenDelta: -1, nitrogenBonus: 1 },
    { name: "Soy", profit: 2, nitrogenDelta: 1, nitrogenBonus: 0 },
    { name: "Wheat", profit: 3, nitrogenDelta: 0, nitrogenBonus: 0 },
];

const NONE = -999;

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function normalizeCrops(raw: unknown): Crop[] {
    if (!Array.isArray(raw)) return DEFAULT_CROPS;
    const crops: Crop[] = [];
    raw.forEach((entry, index) => {
        const record = (entry as {
            name?: unknown;
            profit?: unknown;
            nitrogenDelta?: unknown;
            nitrogenBonus?: unknown;
        } | null) ?? {};
        const profit = Number(record.profit);
        if (!Number.isFinite(profit)) return;
        crops.push({
            name: typeof record.name === "string" && record.name.length > 0 ? record.name : `Crop ${index + 1}`,
            profit: Math.floor(profit),
            nitrogenDelta: clampInt(record.nitrogenDelta, 0, -2, 2),
            nitrogenBonus: clampInt(record.nitrogenBonus, 0, 0, 2),
        });
    });
    return crops.slice(0, 4).length > 0 ? crops.slice(0, 4) : DEFAULT_CROPS;
}

function makeCells(
    table: Array<Array<number | null>>,
    states: Map<string, EntityState>,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    table.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value === null ? "·" : String(value),
                value: value === null ? "unset" : value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, previous: r - 1, nitrogen: c },
            });
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        crops?: unknown;
        seasons?: unknown;
        maxNitrogen?: unknown;
        initialNitrogen?: unknown;
    } | null) ?? {};

    const crops = normalizeCrops(task.crops);
    const count = crops.length;
    const seasons = clampInt(task.seasons, 5, 2, 6);
    const maxNitrogen = clampInt(task.maxNitrogen, 2, 1, 3);
    const initialNitrogen = clampInt(task.initialNitrogen, 1, 0, maxNitrogen);

    const value: number[][][] = Array.from({ length: seasons + 1 }, () =>
        Array.from({ length: count + 1 }, () => new Array<number>(maxNitrogen + 1).fill(0)),
    );
    const choice: number[][][] = Array.from({ length: seasons + 1 }, () =>
        Array.from({ length: count + 1 }, () => new Array<number>(maxNitrogen + 1).fill(0)),
    );

    const rows = count + 1;
    const cols = maxNitrogen + 1;
    let step = 0;

    const table = (t: number): Array<Array<number | null>> =>
        Array.from({ length: rows }, (_v, pi) =>
            Array.from({ length: cols }, (_w, n) => {
                if (t === seasons) return 0;
                const v = value[t]?.[pi]?.[n] ?? 0;
                return v === NONE ? null : v;
            }),
        );

    const emit = (
        description: string,
        line: number,
        t: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(table(t), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows, cols, seasons, maxNitrogen, previousCrop: -1, ...meta },
    });

    // Mark season rows unfilled with the sentinel so the display can show dots.
    const resetRow = (t: number): void => {
        for (let pi = 0; pi <= count; pi += 1) {
            for (let n = 0; n <= maxNitrogen; n += 1) value[t]![pi]![n] = NONE;
        }
    };

    yield emit(
        `Crop rotation over ${seasons} seasons with ${count} crops and nitrogen 0..${maxNitrogen}.`,
        0,
        0,
        new Map(),
        { crops: crops.map((crop) => crop.name), initialNitrogen },
    );

    yield emit(
        "Base case: after the last season no profit remains, so the final row is zero.",
        1,
        seasons,
        new Map(Array.from({ length: rows * cols }, (_v, k) => [`${Math.floor(k / cols)},${k % cols}`, "sorted"] as [string, EntityState])),
        { season: seasons, value: 0 },
    );

    for (let t = seasons - 1; t >= 0; t -= 1) {
        resetRow(t);
        yield emit(
            `Season ${t}: fill the value table for every previous crop and nitrogen level.`,
            2,
            t,
            new Map(),
            { season: t },
        );
        for (let pi = 0; pi <= count; pi += 1) {
            const previous = pi - 1;
            yield emit(
                previous < 0
                    ? "Previous crop is fallow; there is no rotation effect yet."
                    : `Previous crop ${crops[previous]?.name}; try every next crop.`,
                3,
                t,
                new Map(Array.from({ length: cols }, (_v, n) => [`${pi},${n}`, "active"] as [string, EntityState])),
                { season: t, previousCrop: previous },
            );
            for (let n = 0; n <= maxNitrogen; n += 1) {
                yield emit(
                    `Nitrogen ${n} after ${previous < 0 ? "fallow" : crops[previous]?.name}: choose a crop.`,
                    4,
                    t,
                    new Map([[`${pi},${n}`, "active"]]),
                    { season: t, previousCrop: previous, nitrogen: n },
                );
                let best = Number.NEGATIVE_INFINITY;
                let bestCrop = 0;
                for (let c = 0; c < count; c += 1) {
                    const crop = crops[c]!;
                    const rotation = previous < 0 ? 0 : previous === c ? -2 : 1;
                    const gain = crop.profit + rotation + crop.nitrogenBonus * n;
                    const nextNitrogen = Math.max(0, Math.min(maxNitrogen, n + crop.nitrogenDelta));
                    const total = gain + (value[t + 1]?.[c + 1]?.[nextNitrogen] ?? 0);
                    yield emit(
                        `Plant ${crop.name}: gain ${crop.profit} ${rotation >= 0 ? "+" : "-"} ${Math.abs(rotation)} rotation + ${crop.nitrogenBonus * n} nitrogen = ${gain}; next nitrogen ${nextNitrogen}; total ${total}.`,
                        5,
                        t,
                        new Map([
                            [`${pi},${n}`, "active"],
                            [`${c + 1},${nextNitrogen}`, "comparing"],
                        ]),
                        { season: t, previousCrop: previous, nitrogen: n, crop: crop.name, total },
                    );
                    if (total > best) {
                        best = total;
                        bestCrop = c;
                        yield emit(
                            `New best at (${pi}, ${n}): ${crops[bestCrop]?.name} gives ${best}.`,
                            6,
                            t,
                            new Map([[`${pi},${n}`, "comparing"]]),
                            { season: t, previousCrop: previous, nitrogen: n, crop: crops[bestCrop]?.name ?? "", value: best },
                        );
                    }
                }
                value[t]![pi]![n] = best;
                choice[t]![pi]![n] = bestCrop;
            }
        }
    }

    const rotation: string[] = [];
    let pi = 0;
    let nitrogen = initialNitrogen;
    for (let t = 0; t < seasons; t += 1) {
        const c = choice[t]?.[pi]?.[nitrogen] ?? 0;
        rotation.push(crops[c]?.name ?? "");
        nitrogen = Math.max(0, Math.min(maxNitrogen, nitrogen + (crops[c]?.nitrogenDelta ?? 0)));
        pi = c + 1;
    }
    const answer = value[0]?.[0]?.[initialNitrogen] ?? 0;
    yield {
        stepNumber: step++,
        entities: rotation.map((name, index) => ({
            id: `cell-0-${index}`,
            type: "cell" as const,
            label: name,
            value: name,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, season: index },
        })),
        edges: [],
        description: `Done: best rotation [${rotation.join(" -> ")}] earns ${answer}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            rows: 1,
            cols: seasons,
            seasons,
            maxNitrogen,
            answer,
            rotation,
            finalNitrogen: nitrogen,
        },
    };
}

const module: AlgorithmModule = {
    id: "crop-rotation-dp",
    name: "Crop Rotation (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(T·C²·N)", space: "O(T·C·N)" },
    defaultInput: {
        crops: DEFAULT_CROPS,
        seasons: 5,
        maxNitrogen: 2,
        initialNitrogen: 1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the value table over seasons, previous crop, and soil nitrogen",
        "base case: after the last season the remaining value is zero",
        "for season t from the last one back to the first",
        "  for each possible previous crop p",
        "    for each soil nitrogen level n",
        "      for each candidate crop c: total <- profit(p, c, n) + V[t+1][c][n']",
        "      keep the crop that maximizes the total and remember it",
        "done: follow the stored choices from the start for the best rotation",
    ],
    education: {
        intuition:
            "The only link between seasons is the previous crop and the soil nitrogen it leaves behind. Once those two numbers are fixed, the future is independent of how they arose, so the best remaining profit can be memoized for each (season, previous crop, nitrogen) state and reused.",
        invariants: [
            "V[t][p][n] is the maximum profit from seasons t..T-1 given previous crop p and nitrogen n.",
            "Nitrogen always stays within 0..maxNitrogen after the clamp.",
            "The stored choice at each state is a crop that attains V[t][p][n].",
        ],
        correctness:
            "For any state, an optimal plan plants some crop c first and then follows an optimal plan from the resulting state. The algorithm tries every c and adds the exact continuation value, so it never misses the optimal first crop; backward induction from the zero base case proves every entry is optimal. The predecessor choices reproduce one optimal rotation.",
        complexityRationale:
            "There are T seasons, C+1 previous-crop values, and N+1 nitrogen levels. Each state examines C crops, giving O(T·C²·N) time. The value and choice tables each store O(T·C·N) entries.",
        uses: [
            "Farm rotation planning with soil-fertility dynamics",
            "Multi-year land-use and agroforestry scheduling",
            "A compact discrete-time Markov decision process example",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Heady and Dillon, Agricultural Production Functions, Iowa State University Press, 1961",
            "Puterman, Markov Decision Processes, Wiley, 1994",
        ],
        workedExample:
            "Two seasons, two crops, and nitrogen capped at 1: Corn earns 4 and drains nitrogen, Soy earns 2 and feeds it. Corn then Soy gains a rotation bonus and recovers nitrogen, while Corn twice pays a penalty. The DP compares both orders and keeps the better total.",
    },
};

export default module;
