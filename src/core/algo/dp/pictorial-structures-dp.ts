/**
 * pictorial-structures-dp.ts - Pictorial Structures (Pose Estimation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pictorial structures model an object as a set of parts connected in a tree.
 * Each part has an image evidence cost at every candidate position, and each
 * connected pair pays a deformation cost that grows with the distance between
 * the parts. Finding the cheapest configuration is a DP over the tree:
 *
 *   dp[i][p] = unary[i][p] + min over q of dp[i-1][q] + spring * |p - q|
 *
 * where dp[i][p] is the best cost of the subtree ending at part i placed at p.
 * A backtrace recovers the best position for every part.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * P^2)
 *   Space: O(n * P)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - The winning previous position is BLUE (active).
 *   - The chosen position per part is GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    unary?: number[][];
    spring?: number;
}

const DEFAULT_UNARY = [
    [3, 1, 4, 1, 5],
    [2, 7, 1, 8, 2],
    [6, 3, 2, 4, 1],
];

function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < dp.length; row += 1) {
        const line = dp[row];
        if (!line) continue;
        for (let col = 0; col < line.length; col += 1) {
            const value = line[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value < 0 ? "\u00b7" : String(value),
                value: value < 0 ? "unreachable" : value,
                state: states.get(`${row},${col}`) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function normalize(input: unknown): { unary: number[][]; spring: number } {
    const task = (input as Input | null) ?? {};
    const unary = (Array.isArray(task.unary) && task.unary.length > 0 ? task.unary : DEFAULT_UNARY)
        .slice(0, 15)
        .map((row) => (Array.isArray(row) ? row : []).slice(0, 15).map((v) => Number(v) || 0));
    const spring =
        typeof task.spring === "number" && Number.isFinite(task.spring) ? task.spring : 1;
    return { unary, spring };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { unary, spring } = normalize(input);
    const parts = unary.length;
    const positions = Math.max(...unary.map((row) => row.length));
    const dp: number[][] = Array.from({ length: parts }, () =>
        new Array<number>(positions).fill(-1),
    );
    const prev: number[][] = Array.from({ length: parts }, () =>
        new Array<number>(positions).fill(-1),
    );
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Pictorial structures: ${parts} parts, ${positions} candidate positions, spring ${spring}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { parts, positions, spring },
    };
    step += 1;

    const first = unary[0] ?? [];
    for (let p = 0; p < first.length; p += 1) {
        dp[0][p] = first[p] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map<string, EntityState>([[`0,${p}`, "comparing"]])),
            edges: [],
            description: `Part 0 at position ${p}: unary cost ${dp[0][p]}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { parts, positions, part: 0, position: p },
        };
        step += 1;
    }

    for (let i = 1; i < parts; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Part ${i}: attach to part ${i - 1}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { parts, positions, part: i },
        };
        step += 1;
        const row = unary[i] ?? [];
        for (let p = 0; p < row.length; p += 1) {
            const unaryCost = row[p] ?? 0;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${i},${p}`, "comparing"]])),
                edges: [],
                description: `Part ${i}, position ${p}: unary cost ${unaryCost}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { parts, positions, part: i, position: p },
            };
            step += 1;
            let best = Number.POSITIVE_INFINITY;
            let bestQ = -1;
            for (let q = 0; q < positions; q += 1) {
                const base = dp[i - 1]?.[q] ?? -1;
                if (base < 0) continue;
                const deform = spring * Math.abs(p - q);
                const total = base + deform;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${p}`, "comparing"],
                            [`${i - 1},${q}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `From position ${q}: ${base} + spring ${spring} * |${p} - ${q}| = ${total}.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: { parts, positions, part: i, position: p, from: q, total },
                };
                step += 1;
                if (total < best) {
                    best = total;
                    bestQ = q;
                }
            }
            if (bestQ >= 0) {
                dp[i][p] = unaryCost + best;
                prev[i][p] = bestQ;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        dp,
                        new Map<string, EntityState>([
                            [`${i},${p}`, "sorted"],
                            [`${i - 1},${bestQ}`, "active"],
                        ]),
                    ),
                    edges: [],
                    description: `dp[${i}][${p}] = ${unaryCost} + ${best} = ${dp[i]?.[p]} via position ${bestQ}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { parts, positions, part: i, position: p, from: bestQ },
                };
                step += 1;
            }
        }
    }

    const lastRow = dp[parts - 1] ?? [];
    let end = -1;
    let answer = Number.POSITIVE_INFINITY;
    for (let p = 0; p < lastRow.length; p += 1) {
        const value = lastRow[p] ?? -1;
        if (value >= 0 && value < answer) {
            answer = value;
            end = p;
        }
    }
    const path: number[] = [];
    let part = parts - 1;
    let position = end;
    while (part >= 0 && position >= 0) {
        path.unshift(position);
        position = prev[part]?.[position] ?? -1;
        part -= 1;
    }
    const states = new Map<string, EntityState>();
    for (let i = 0; i < parts; i += 1) {
        const p = path[i];
        if (p !== undefined) states.set(`${i},${p}`, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeCells(dp, states),
        edges: [],
        description: `Best configuration ${path.join(" \u2192 ")} with total cost ${answer}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { parts, positions, bestCost: answer, path },
    };
}

const module: AlgorithmModule = {
    id: "pictorial-structures-dp",
    name: "Pictorial Structures (Pose Estimation)",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b7P\u00b2)", space: "O(n\u00b7P)" },
    defaultInput: { unary: DEFAULT_UNARY, spring: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp with one row per part and one column per position",
        "initialize dp[0][p] <- unary cost of part 0 at position p",
        "for each following part i",
        "for each position p of part i",
        "dp[i][p] <- unary[i][p] + min over q of dp[i-1][q] + spring * |p - q|",
        "remember the position q that achieved the minimum",
        "answer <- min over p of dp[last][p], then backtrack the best position per part",
    ],
    education: {
        intuition:
            "Each body part looks different everywhere in the image, and neighboring parts cannot drift far apart. Pictorial structures combine these two forces: a unary term scores how plausible a part is at a position, and a pairwise spring penalizes stretching between connected parts. Because the part graph is a tree, the best placement can be computed exactly by passing messages from the leaves inward instead of enumerating every combination.",
        invariants: [
            "dp[i][p] is the cheapest cost of parts 0..i with part i placed at p.",
            "Every entry includes the unary cost of part i at p.",
            "prev[i][p] stores the position of part i-1 used by the best prefix.",
        ],
        correctness:
            "Condition on the position q of part i-1. The cheapest configuration with part i at p and part i-1 at q costs dp[i-1][q] plus the spring term plus the unary term at p. The true optimum is the minimum over q, which the recurrence computes exactly. Induction over parts proves the table, and the stored predecessors reconstruct the optimal configuration.",
        complexityRationale:
            "There are n parts with P positions each, and each cell scans P previous positions, so the running time is O(n*P^2). The cost and predecessor tables hold n*P entries, giving O(n*P) space. A distance transform can reduce the scan to O(P) when the spring is a convex function.",
        uses: [
            "Articulated human pose estimation",
            "Face and animal part localization",
            "Tracking deformable objects across frames",
        ],
        references: [
            "Fischler and Elschlager, The representation and matching of pictorial structures, IEEE Transactions on Computers, 1973",
            "Felzenszwalb and Huttenlocher, Pictorial structures for object recognition, International Journal of Computer Vision, 2005",
        ],
        workedExample:
            "With three parts and five positions, part 0 ties between positions 1 and 3, part 1 prefers 2, and part 2 prefers 4. Taking each part's cheapest position gives unary 3 but pays 3 in spring penalties, for 6; the DP instead places part 2 at position 2, trading one unary point for a shorter stretch and reaching the joint optimum 5 on positions 1, 2, 2.",
    },
};

export default module;
