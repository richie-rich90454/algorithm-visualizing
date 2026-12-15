/**
 * footstep-planning-dp.ts - Choosing a Foothold Sequence for a Walking Robot.
 *
 * The terrain is a sequence of layers, one per forward step. Layer i offers
 * several lateral footholds, each with a terrain cost. The swing foot must land
 * on exactly one foothold per layer, and a step may move at most `reach`
 * footholds sideways; a longer lateral move costs `stepPenalty` per unit. The
 * cheapest walk is a shortest path in a layered graph:
 *
 *   dp[i][j] = min over k with |j - k| <= reach of
 *              dp[i - 1][k] + terrain[i][j] + stepPenalty * |j - k|
 *
 * with dp[0][j] = terrain[0][j]. Time O(L * J * reach), space O(L * J).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    layers?: number[][];
    reach?: number;
    stepPenalty?: number;
}

const DEFAULTS = {
    layers: [
        [1, 3, 2, 4],
        [2, 1, 4, 2],
        [3, 2, 1, 3],
        [2, 4, 2, 1],
    ],
    reach: 2,
    stepPenalty: 1,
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
                label: Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "-",
                value: Number.isFinite(value) ? value : 0,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, layer: row, foothold: col },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): { layers: number[][]; reach: number; stepPenalty: number } {
    const task = (input as Input | null) ?? {};
    const raw = Array.isArray(task.layers) && task.layers.length > 0 ? task.layers : DEFAULTS.layers;
    const layers = raw.slice(0, 6).map((layer) =>
        (Array.isArray(layer) && layer.length > 0 ? layer : [1])
            .slice(0, 6)
            .map((cost) => Math.max(0, Math.min(9, Math.floor(Number(cost))))));
    return {
        layers,
        reach: Math.max(1, Math.min(5, Math.floor(task.reach ?? DEFAULTS.reach))),
        stepPenalty: Math.max(0, task.stepPenalty ?? DEFAULTS.stepPenalty),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { layers, reach, stepPenalty } = normalize(input);
    const rows = layers.length;
    const dp: number[][] = Array.from(
        { length: rows },
        (_v, i) => new Array<number>(layers[i]?.length ?? 0).fill(Number.POSITIVE_INFINITY),
    );
    const parent: number[][] = Array.from(
        { length: rows },
        (_v, i) => new Array<number>(layers[i]?.length ?? 0).fill(-1),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Place one foot per layer across ${rows} layers with lateral reach ${reach}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows, reach, stepPenalty },
    };
    step += 1;

    const first = layers[0] ?? [];
    for (let j = 0; j < first.length; j += 1) dp[0]![j] = first[j] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(
            dp,
            new Map<string, EntityState>(
                first.map((_cost, j) => [`0,${j}`, "sorted"] as [string, EntityState]),
            ),
        ),
        edges: [],
        description: "First layer: every foothold is a possible start, costing its terrain value.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { footholds: first.length },
    };
    step += 1;

    for (let i = 1; i < rows; i += 1) {
        const layer = layers[i] ?? [];
        const previous = layers[i - 1] ?? [];
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Layer ${i}: connect each foothold to reachable footholds of layer ${i - 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { layer: i },
        };
        step += 1;

        for (let j = 0; j < layer.length; j += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "comparing"]])),
                edges: [],
                description: `Foothold ${j} on layer ${i} has terrain cost ${layer[j] ?? 0}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { layer: i, foothold: j },
            };
            step += 1;

            let best = Number.POSITIVE_INFINITY;
            let bestFrom = -1;
            const low = Math.max(0, j - reach);
            const high = Math.min(previous.length - 1, j + reach);
            for (let k = low; k <= high; k += 1) {
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([
                        [`${i},${j}`, "comparing"],
                        [`${i - 1},${k}`, "active"],
                    ])),
                    edges: [],
                    description: `Consider stepping from foothold ${k} on layer ${i - 1}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { layer: i, foothold: j, from: k },
                };
                step += 1;

                const candidate = (dp[i - 1]?.[k] ?? Number.POSITIVE_INFINITY)
                    + (layer[j] ?? 0)
                    + stepPenalty * Math.abs(j - k);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, new Map<string, EntityState>([
                        [`${i},${j}`, "comparing"],
                        [`${i - 1},${k}`, "active"],
                    ])),
                    edges: [],
                    description: `Candidate ${Math.round(candidate * 100) / 100} from foothold ${k}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { layer: i, foothold: j, from: k, candidate },
                };
                step += 1;

                if (candidate < best) {
                    best = candidate;
                    bestFrom = k;
                }
            }

            dp[i]![j] = best;
            parent[i]![j] = bestFrom;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${j}`, "sorted"]])),
                edges: [],
                description: `dp[${i}][${j}] = ${Math.round(best * 100) / 100} arriving from foothold ${bestFrom}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { layer: i, foothold: j, value: best, from: bestFrom },
            };
            step += 1;
        }
    }

    const last = layers[rows - 1] ?? [];
    let bestEnd = 0;
    for (let j = 1; j < last.length; j += 1) {
        if ((dp[rows - 1]?.[j] ?? Number.POSITIVE_INFINITY) < (dp[rows - 1]?.[bestEnd] ?? Number.POSITIVE_INFINITY)) {
            bestEnd = j;
        }
    }
    const path = new Array<number>(rows).fill(0);
    let j = bestEnd;
    for (let i = rows - 1; i >= 0; i -= 1) {
        path[i] = j;
        const from = parent[i]?.[j] ?? -1;
        if (from < 0) break;
        j = from;
    }
    const answer = dp[rows - 1]?.[bestEnd] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`${rows - 1},${bestEnd}`, "sorted"]])),
        edges: [],
        description: `Cheapest walk costs ${Math.round(answer * 100) / 100} through footholds ${path.join(" -> ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { answer, path, end: bestEnd },
    };
}

const module: AlgorithmModule = {
    id: "footstep-planning-dp",
    name: "Footstep Planning DP",
    category: "dynamic-programming",
    complexity: { time: "O(L\u00b7J\u00b7reach)", space: "O(L\u00b7J)" },
    defaultInput: {
        layers: DEFAULTS.layers,
        reach: DEFAULTS.reach,
        stepPenalty: DEFAULTS.stepPenalty,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with a row per layer and a column per foothold",
        "first layer: dp[0][j] <- terrain[0][j] for every foothold j",
        "for each later layer i from 1 to L-1",
        "for each foothold j in layer i",
        "for each foothold k in layer i-1 with |j-k| <= reach",
        "candidate <- dp[i-1][k] + terrain[i][j] + stepPenalty*|j-k|",
        "dp[i][j] <- best candidate, remembering k",
        "report the cheapest final foothold and backtrack the footstep path",
    ],
    education: {
        intuition:
            "A walking robot chooses where to put each foot, and the cost of a choice depends only on the previous foothold, not on the whole history. That locality is what makes the problem a layered shortest path: each layer's best arrival cost is all the next layer needs to know. The reach limit removes far-away predecessors, and the step penalty prefers short lateral moves when the terrain is otherwise equal.",
        invariants: [
            "dp[i][j] is the cheapest cost of any foothold sequence ending at foothold j of layer i.",
            "Only predecessors within `reach` contribute, so every transition is physically possible.",
            "Each layer's entries are final before the next layer is processed.",
        ],
        correctness:
            "Any walk ending at (i, j) has a unique previous foothold k, and its cost is the cost of a walk to (i-1, k) plus the terrain and step terms. The recurrence tries every legal k, so by induction on the layer index it computes the minimum over all walks. The answer is the minimum over the final layer, and the parent pointers reconstruct the walk that attains it.",
        complexityRationale:
            "There are L*J states and each one inspects at most 2*reach+1 predecessors, giving O(L*J*reach) time. The dp and parent tables each hold L*J entries, so space is O(L*J).",
        uses: [
            "Foothold selection for biped and quadruped locomotion",
            "Terrain-aware path planning on a discretized strip",
            "Teaching layered shortest-path dynamic programming",
        ],
        references: [
            "Kuffner, Nishiwaki, Kagami, Inaba, and Yokoi, Footstep planning among obstacles for biped robots, IROS, 2001",
            "Chestnutt, Lau, Cheung, Kuffner, Hodgins, and Kanade, Footstep planning for the Honda ASIMO humanoid, ICRA, 2005",
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
        ],
        workedExample:
            "With four layers, reach 2, and step penalty 1, the cheapest walk visits footholds 0, 1, 2, 2. Its terrain costs are 1 + 1 + 1 + 2 = 5 and its lateral moves cost 1 + 1 + 0 = 2, for a total of 7. Staying on foothold 0 the whole way costs only 1 + 2 + 3 + 2 = 8 with no penalty, which shows how the DP trades a small detour for cheaper terrain.",
    },
};

export default module;
