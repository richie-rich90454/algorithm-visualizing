/**
 * sensor-placement-dp.ts - Maximum-Weight Coverage with k Sensors on a Line.
 *
 * Targets sit at positions on a line with positive weights. A sensor of radius
 * r covers every target within distance r, so one sensor covers a contiguous
 * block of targets whose span is at most 2r (place it at the midpoint). With k
 * sensors we want the maximum total weight covered:
 *
 *   dp[j][b] = max over a with position[b] - position[a] <= 2r of
 *              ( prefix[b+1] - prefix[a]
 *                + max over p < a of dp[j-1][p] )
 *
 * where dp[j][b] means j sensors have been placed and the last one covers a
 * block ending at target b. Overlapping blocks never help, so requiring
 * p < a loses no optimal solution. Time O(k * n^2), space O(k * n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    positions?: number[];
    weights?: number[];
    radius?: number;
    sensors?: number;
}

const DEFAULTS = {
    positions: [0, 1, 3, 4, 7],
    weights: [2, 3, 1, 4, 2],
    radius: 1,
    sensors: 2,
};

function makeCells(
    dp: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(Math.round(value * 100) / 100),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, sensor: row, target: col },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): { positions: number[]; weights: number[]; radius: number; sensors: number } {
    const task = (input as Input | null) ?? {};
    const rawPositions = Array.isArray(task.positions) && task.positions.length > 0
        ? task.positions
        : DEFAULTS.positions;
    const positions = [...new Set(rawPositions.map((p) => Math.max(0, Math.min(30, Math.floor(Number(p))))))]
        .sort((a, b) => a - b)
        .slice(0, 10);
    const rawWeights = Array.isArray(task.weights) ? task.weights : DEFAULTS.weights;
    const weights = positions.map((_p, i) =>
        Math.max(1, Math.min(20, Math.floor(Number(rawWeights[i] ?? rawWeights[rawWeights.length - 1] ?? 1)))));
    const radius = Math.max(0, Math.min(5, Math.floor(task.radius ?? DEFAULTS.radius)));
    const sensors = Math.max(1, Math.min(Math.min(4, positions.length), Math.floor(task.sensors ?? DEFAULTS.sensors)));
    return { positions, weights, radius, sensors };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { positions, weights, radius, sensors } = normalize(input);
    const n = positions.length;
    const prefix = new Array<number>(n + 1).fill(0);
    for (let i = 0; i < n; i += 1) prefix[i + 1] = (prefix[i] ?? 0) + (weights[i] ?? 0);
    const dp: number[][] = Array.from({ length: sensors + 1 }, () => new Array<number>(n).fill(0));
    const choice: ({ a: number; from: number } | null)[][] = Array.from(
        { length: sensors + 1 },
        () => new Array<{ a: number; from: number } | null>(n).fill(null),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Place ${sensors} sensors of radius ${radius} over ${n} weighted targets on a line.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { sensors, targets: n, radius, positions, weights },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: "Zero sensors cover nothing, so the first row is all zero.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { row: 0, value: 0 },
    };
    step += 1;

    for (let j = 1; j <= sensors; j += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Sensor ${j}: extend the best coverage of ${j - 1} sensors.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { sensor: j },
        };
        step += 1;

        for (let b = 0; b < n; b += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${j},${b}`, "comparing"]])),
                edges: [],
                description: `End the last covered block at target ${b}, position ${positions[b]}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { sensor: j, target: b, position: positions[b] },
            };
            step += 1;

            let best = Number.NEGATIVE_INFINITY;
            let bestA = b;
            let bestFrom = -1;
            for (let a = b; a >= 0; a -= 1) {
                if ((positions[b] ?? 0) - (positions[a] ?? 0) > 2 * radius) break;
                const covered = (prefix[b + 1] ?? 0) - (prefix[a] ?? 0);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([[`${j},${b}`, "comparing"]])),
                    edges: [],
                    description: `Block ${a}..${b} spans ${(positions[b] ?? 0) - (positions[a] ?? 0)} and weighs ${covered}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { sensor: j, target: b, from: a, covered },
                };
                step += 1;

                let previous = 0;
                let previousIndex = -1;
                if (j > 1) {
                    previous = Number.NEGATIVE_INFINITY;
                    for (let p = 0; p < a; p += 1) {
                        if ((dp[j - 1]?.[p] ?? Number.NEGATIVE_INFINITY) > previous) {
                            previous = dp[j - 1]?.[p] ?? 0;
                            previousIndex = p;
                        }
                    }
                    if (previousIndex < 0) previous = 0;
                }
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([
                        [`${j},${b}`, "comparing"],
                        ...(previousIndex >= 0 ? [[`${j - 1},${previousIndex}`, "active"] as [string, EntityState]] : []),
                    ])),
                    edges: [],
                    description: `Best coverage before target ${a} with ${j - 1} sensors is ${Math.round(previous * 100) / 100}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { sensor: j, target: b, from: a, previous },
                };
                step += 1;

                const candidate = covered + previous;
                if (candidate > best) {
                    best = candidate;
                    bestA = a;
                    bestFrom = previousIndex;
                }
            }

            dp[j]![b] = best;
            choice[j]![b] = { a: bestA, from: bestFrom };
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${j},${b}`, "sorted"]])),
                edges: [],
                description: `dp[${j}][${b}] = ${Math.round(best * 100) / 100} using block ${bestA}..${b}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { sensor: j, target: b, value: best, start: bestA },
            };
            step += 1;
        }
    }

    let bestSensor = 0;
    let bestEnd = -1;
    let answer = 0;
    for (let j = 1; j <= sensors; j += 1) {
        for (let b = 0; b < n; b += 1) {
            if ((dp[j]?.[b] ?? Number.NEGATIVE_INFINITY) > answer) {
                answer = dp[j]?.[b] ?? 0;
                bestSensor = j;
                bestEnd = b;
            }
        }
    }
    const placement: { start: number; end: number }[] = [];
    let b = bestEnd;
    for (let j = bestSensor; j >= 1; j -= 1) {
        const picked = choice[j]?.[b];
        if (!picked) break;
        placement.unshift({ start: picked.a, end: b });
        b = picked.from;
        if (b < 0) break;
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`${bestSensor},${Math.max(0, bestEnd)}`, "sorted"]])),
        edges: [],
        description: `Maximum covered weight ${Math.round(answer * 100) / 100} with blocks ${placement.map((p) => `${p.start}..${p.end}`).join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer, placement, sensors, targets: n },
    };
}

const module: AlgorithmModule = {
    id: "sensor-placement-dp",
    name: "Sensor Placement DP",
    category: "dynamic-programming",
    complexity: { time: "O(k\u00b7n\u00b2)", space: "O(k\u00b7n)" },
    defaultInput: {
        positions: DEFAULTS.positions,
        weights: DEFAULTS.weights,
        radius: DEFAULTS.radius,
        sensors: DEFAULTS.sensors,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with a row per sensor and a column per target",
        "dp[0][i] <- 0 for every target i",
        "for sensor j from 1 to k",
        "for target i from 0 to n-1",
        "a <- first target of a block ending at i whose span is at most 2*radius",
        "best previous <- max over p < a of dp[j-1][p], or 0",
        "dp[j][i] <- weight(a..i) + best previous",
        "report the maximum over j <= k and i of dp[j][i]",
    ],
    education: {
        intuition:
            "A sensor covers a contiguous run of targets, and on a line the best use of several sensors is to let their runs be disjoint. That turns a geometric covering problem into an interval DP: decide where the last covered block ends, and combine its weight with the best coverage of the targets strictly before it. The radius only limits how long a block may be, which is why the inner loop stops as soon as the span exceeds twice the radius.",
        invariants: [
            "dp[j][b] is the maximum weight covered by j sensors whose rightmost covered target is b.",
            "The block [a, b] assigned to a sensor has span at most 2r, so some midpoint covers it.",
            "Blocks combined by the recurrence are disjoint and ordered, so no target is counted twice.",
        ],
        correctness:
            "Given any placement, sort its covered targets and trim overlaps so each sensor owns a disjoint interval; this is always possible because assigning an overlapped target to either sensor keeps each interval a subset of what one sensor already covered. The resulting intervals are ordered and each spans at most 2r. The DP tries every possible last interval [a, b] and every optimal prefix ending before a, so by induction on the number of sensors it attains the best placement, and the maximum over b is the global optimum.",
        complexityRationale:
            "There are k*n table entries. For each entry the block start a walks left until the span exceeds 2r, at most n options, and the prefix maximum costs another O(n), giving O(k*n^2) time. The dp and choice tables take O(k*n) space.",
        uses: [
            "Placing limited monitoring stations along a corridor or pipeline",
            "Selecting wildlife camera or air-quality sensor sites",
            "Teaching interval DP with a geometric feasibility rule",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Addison-Wesley, 2005",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Ilyas and Mahgoub, Handbook of Sensor Networks: Compact Wireless and Wired Sensing Systems, CRC Press, 2004",
        ],
        workedExample:
            "Targets at 0, 1, 3, 4, 7 with weights 2, 3, 1, 4, 2 and radius 1 allow blocks of span at most 2. With one sensor the best block is 0..1 or 3..4, both weight 5. With two sensors the blocks 0..1 and 3..4 are disjoint, so their weights add to 10, which the DP reports as the optimum.",
    },
};

export default module;
