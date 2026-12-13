/**
 * pit-stop-strategy-dp.ts - Optimal Pit-Stop Planning by Dynamic Programming.
 *
 * A race of L laps is split into stints. Within a stint on compound c, lap k
 * of the stint costs base[c] + degradation[c] * k, so tires get slower the
 * longer they stay on. Every stint after the first also pays a fixed pit loss.
 *
 * best[l] = min over start p < l and compound c of
 *             best[p] + stintTime(p, l, c) + (p > 0 ? pitLoss : 0).
 *
 * Time O(L^2 * C), space O(L).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Compound {
    name: string;
    base: number;
    degradation: number;
}

const DEFAULT_COMPOUNDS: Compound[] = [
    { name: "Soft", base: 1, degradation: 0.12 },
    { name: "Medium", base: 1.15, degradation: 0.06 },
    { name: "Hard", base: 1.3, degradation: 0.025 },
];

function clampInt(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
}

function clampNumber(value: unknown, fallback: number, lo: number, hi: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

function normalizeCompounds(raw: unknown): Compound[] {
    if (!Array.isArray(raw)) return DEFAULT_COMPOUNDS;
    const compounds: Compound[] = [];
    raw.forEach((entry, index) => {
        const record = (entry as { name?: unknown; base?: unknown; degradation?: unknown } | null) ?? {};
        const base = Number(record.base);
        if (!Number.isFinite(base) || base <= 0) return;
        compounds.push({
            name: typeof record.name === "string" && record.name.length > 0 ? record.name : `Compound ${index + 1}`,
            base: clampNumber(base, 1, 0.1, 5),
            degradation: clampNumber(record.degradation, 0.05, 0, 1),
        });
    });
    return compounds.length >= 2 ? compounds.slice(0, 4) : DEFAULT_COMPOUNDS;
}

/** Total time of a stint from lap p up to lap l on compound c. */
function stintTime(p: number, l: number, compound: Compound): number {
    const length = l - p;
    return length * compound.base + compound.degradation * ((length - 1) * length) / 2;
}

function round(value: number): number {
    return Math.round(value * 1000) / 1000;
}

function makeCells(best: number[], states: Map<number, EntityState>): VisualEntity[] {
    return best.map((value, index) => ({
        id: `cell-0-${index}`,
        type: "cell" as const,
        label: value === Number.POSITIVE_INFINITY ? "inf" : String(round(value)),
        value: value === Number.POSITIVE_INFINITY ? "inf" : round(value),
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, lap: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        laps?: unknown;
        pitLoss?: unknown;
        compounds?: unknown;
    } | null) ?? {};

    const laps = clampInt(task.laps, 8, 3, 10);
    const pitLoss = clampNumber(task.pitLoss, 2.5, 0, 5);
    const compounds = normalizeCompounds(task.compounds);

    const best: number[] = new Array<number>(laps + 1).fill(Number.POSITIVE_INFINITY);
    const choice: Array<{ start: number; compound: number } | null> = new Array(laps + 1).fill(null);

    let step = 0;
    const emit = (
        description: string,
        line: number,
        states: Map<number, EntityState>,
        meta: Record<string, number | string | boolean | number[] | string[]>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(best, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: 1, cols: laps + 1, laps, pitLoss, ...meta },
    });

    yield emit(
        `Race of ${laps} laps on ${compounds.map((c) => c.name).join(", ")}; pit loss ${pitLoss}.`,
        0,
        new Map(),
        { compounds: compounds.map((c) => c.name) },
    );

    best[0] = 0;
    yield emit(
        "Initialize: finishing zero laps costs zero, every later lap is unreachable.",
        1,
        new Map([[0, "sorted"]]),
        { endLap: 0, value: 0 },
    );

    for (let l = 1; l <= laps; l += 1) {
        yield emit(
            `Plan the first ${l} lap(s): try every start of the final stint.`,
            2,
            new Map([[l, "active"]]),
            { endLap: l, value: best[l] === Number.POSITIVE_INFINITY ? "inf" : round(best[l]!) },
        );
        for (let p = 0; p < l; p += 1) {
            yield emit(
                `Start the last stint at lap ${p}; the prefix costs ${round(best[p] ?? 0)}.`,
                3,
                new Map([
                    [p, "comparing"],
                    [l, "active"],
                ]),
                { endLap: l, startLap: p },
            );
            for (let c = 0; c < compounds.length; c += 1) {
                const compound = compounds[c]!;
                const stint = stintTime(p, l, compound);
                yield emit(
                    `${compound.name} from lap ${p} to ${l}: stint time ${round(stint)}.`,
                    4,
                    new Map([
                        [p, "comparing"],
                        [l, "active"],
                    ]),
                    { endLap: l, startLap: p, compound: compound.name, stint: round(stint) },
                );
                const pit = p > 0 ? pitLoss : 0;
                const total = (best[p] ?? Number.POSITIVE_INFINITY) + stint + pit;
                if (total < (best[l] ?? Number.POSITIVE_INFINITY)) {
                    best[l] = total;
                    choice[l] = { start: p, compound: c };
                    yield emit(
                        `Relax lap ${l}: ${round(best[p] ?? 0)} + ${round(stint)} + ${round(pit)} = ${round(total)}.`,
                        5,
                        new Map([
                            [p, "comparing"],
                            [l, "sorted"],
                        ]),
                        { endLap: l, startLap: p, compound: compound.name, total: round(total) },
                    );
                }
            }
        }
    }

    const planLaps: number[] = [];
    const planCompounds: number[] = [];
    let cursor = laps;
    let guard = 0;
    while (cursor > 0 && guard <= laps) {
        const pick = choice[cursor];
        if (!pick) break;
        planLaps.push(cursor - pick.start);
        planCompounds.push(pick.compound);
        cursor = pick.start;
        guard += 1;
    }
    planLaps.reverse();
    planCompounds.reverse();
    const answer = best[laps] ?? Number.POSITIVE_INFINITY;

    yield {
        stepNumber: step++,
        entities: planCompounds.map((c, index) => ({
            id: `cell-0-${index}`,
            type: "cell" as const,
            label: `${compounds[c]?.name ?? "?"} ${planLaps[index] ?? 0}`,
            value: planLaps[index] ?? 0,
            state: "sorted" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, compound: c, laps: planLaps[index] ?? 0 },
        })),
        edges: [],
        description: `Done: fastest plan is ${round(answer)} with stints [${planLaps.join(", ")}] on [${planCompounds.map((c) => compounds[c]?.name ?? "?").join(", ")}].`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 1,
            cols: planLaps.length,
            laps,
            pitLoss,
            answer: round(answer),
            planLaps,
            planCompounds,
        },
    };
}

const module: AlgorithmModule = {
    id: "pit-stop-strategy-dp",
    name: "Pit-Stop Strategy (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(L²·C)", space: "O(L)" },
    defaultInput: { laps: 8, pitLoss: 2.5, compounds: DEFAULT_COMPOUNDS },
    visualType: "grid",
    run,
    pseudocode: [
        "set up best[l] as the minimum time to finish the first l laps",
        "best[0] <- 0; best[l] <- infinity for every l > 0",
        "for end lap l from 1 to L",
        "  for start lap p from 0 to l-1",
        "    for each compound c: stint <- sum over laps k in [p, l) of base[c] + degradation[c]·(k-p)",
        "    relax best[l] with best[p] + stint + pit loss when p > 0",
        "done: follow the stored (start, compound) choices for the fastest plan",
    ],
    education: {
        intuition:
            "Any race plan is a sequence of stints, and the cost of a stint depends only on where it starts, where it ends, and the tire compound. Once the best time for the first p laps is known, the last stint is an independent add-on, so the plan can be built left to right.",
        invariants: [
            "best[l] is the minimum time to complete exactly the first l laps, ending at a pit or at the finish.",
            "Each update comes from a feasible prefix plus one valid stint, so best never underestimates the optimum.",
            "The stored choice at lap l identifies the start and compound of the final stint.",
        ],
        correctness:
            "Take an optimal plan for l laps and look at its last stint, which starts at some lap p on compound c. Everything before it is an optimal plan for p laps, otherwise swapping in a better prefix would improve the whole plan. The algorithm tests exactly that decomposition for every p and c, so best[l] equals the optimum; induction on l proves it for every lap.",
        complexityRationale:
            "For each end lap l there are l starts and C compounds, so the total work is the sum of l·C over l, which is O(L²·C). The best array and the choices take O(L) space.",
        uses: [
            "Race strategy and tire-stint planning",
            "Scheduling machine maintenance with wear-dependent cost",
            "Segmenting a workload into batches with setup costs",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
            "Clayton and Buck, Motorsport Strategy: Applying Race Strategy to Optimize Performance, 2019",
        ],
        workedExample:
            "On a short race with a slow but durable Hard tire and a fast but fading Soft tire, the DP compares a single long Hard stint against a Soft-Hard split that pays one pit loss. The better total wins, and the stored choices name the stopping lap.",
    },
};

export default module;
