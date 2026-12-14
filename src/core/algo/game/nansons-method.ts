/**
 * nansons-method.ts - Nanson's Method
 *
 * Nanson's method is a Borda count that eliminates in batches. Every active
 * candidate receives one point for each active rival ranked below it, and the
 * average score is computed across the field. All candidates scoring strictly
 * below that average are removed at once, and the reduced election is scored
 * again. Because the average always lies below the maximum, at least one
 * candidate survives each round, and the process stops when nobody is removed.
 *
 * Time O(rounds * voters * candidates); space O(voters * candidates).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ElectionInput {
    ballots?: number[][];
    candidates?: number;
}

const DEFAULT_BALLOTS = [
    [0, 1, 2, 3],
    [0, 2, 1, 3],
    [1, 0, 2, 3],
    [2, 1, 0, 3],
    [3, 0, 1, 2],
];

function sanitize(raw: unknown, m: number): number[][] {
    if (!Array.isArray(raw)) return [];
    return raw.map((ballot) => {
        const seen = new Set<number>();
        const out: number[] = [];
        if (Array.isArray(ballot)) {
            for (const entry of ballot) {
                const candidate = Math.floor(Number(entry));
                if (
                    Number.isInteger(candidate) &&
                    candidate >= 0 &&
                    candidate < m &&
                    !seen.has(candidate)
                ) {
                    seen.add(candidate);
                    out.push(candidate);
                }
            }
        }
        return out;
    });
}

function bordaScores(ballots: number[][], active: boolean[]): number[] {
    const scores = active.map(() => 0);
    for (const ballot of ballots) {
        const ranked = ballot.filter((candidate) => active[candidate] === true);
        const k = ranked.length;
        for (let position = 0; position < k; position += 1) {
            const candidate = ranked[position] ?? 0;
            scores[candidate] = (scores[candidate] ?? 0) + (k - 1 - position);
        }
    }
    return scores;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElectionInput | null) ?? {};
    const supplied = Array.isArray(task.ballots) ? task.ballots : DEFAULT_BALLOTS;
    let maxSeen = -1;
    for (const ballot of supplied) {
        if (Array.isArray(ballot))
            for (const entry of ballot) maxSeen = Math.max(maxSeen, Math.floor(Number(entry)) || 0);
    }
    const m = Math.max(
        2,
        Math.min(12, Math.floor(Number(task.candidates ?? maxSeen + 1)) || maxSeen + 1),
    );
    const ballots = sanitize(supplied, m);
    const active: boolean[] = Array.from({ length: m }, () => true);
    const eliminated: number[] = [];
    let scores = bordaScores(ballots, active);
    let average = 0;
    let winners: number[] = [];

    const cells = (round: number): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let candidate = 0; candidate < m; candidate += 1) {
            const alive = active[candidate] === true;
            const rows: Array<[number, string, EntityState]> = [
                [0, `C${candidate}`, alive ? "unvisited" : "error"],
                [1, String(scores[candidate] ?? 0), alive ? "comparing" : "idle"],
                [
                    2,
                    alive ? `in avg ${average.toFixed(2)}` : "eliminated",
                    alive ? "visited" : "error",
                ],
            ];
            for (const [row, label, state] of rows) {
                entities.push({
                    id: `cell-${candidate}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 1
                            ? (scores[candidate] ?? 0)
                            : row === 2
                              ? alive
                                  ? 1
                                  : 0
                              : candidate,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col: candidate,
                        candidate,
                        active: alive,
                        score: scores[candidate] ?? 0,
                        eliminated: !alive,
                        round,
                    },
                });
            }
        }
        return entities;
    };

    const meta = (
        round: number,
        extra: Record<string, number | string | number[] | boolean> = {},
    ) => ({
        round,
        candidates: m,
        ballots: ballots.length,
        scores: [...scores],
        average,
        active: active.map((alive, index) => (alive ? index : -1)).filter((index) => index >= 0),
        eliminated: [...eliminated],
        winners: [...winners],
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(0),
        edges: [],
        description: `Nanson's method on ${ballots.length} ranked ballots over ${m} candidates.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells(0),
        edges: [],
        description: `All ${m} candidates start in the running field.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, { activeCount: m }),
    };
    step += 1;

    let round = 0;
    for (;;) {
        round += 1;
        scores = bordaScores(ballots, active);
        yield {
            stepNumber: step,
            entities: cells(round),
            edges: [],
            description: `Round ${round}: Borda scores are ${scores
                .map((score, index) => (active[index] ? `${index}:${score}` : ""))
                .filter(Boolean)
                .join(", ")}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(round),
        };
        step += 1;

        const alive = active.filter(Boolean).length;
        const total = scores.reduce((sum, score) => sum + score, 0);
        average = alive > 0 ? total / alive : 0;
        yield {
            stepNumber: step,
            entities: cells(round),
            edges: [],
            description: `The ${alive} active candidates average ${average.toFixed(2)} Borda points.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(round),
        };
        step += 1;

        const cut: number[] = [];
        for (let candidate = 0; candidate < m; candidate += 1) {
            if (active[candidate] && (scores[candidate] ?? 0) < average) cut.push(candidate);
        }
        for (const candidate of cut) {
            active[candidate] = false;
            eliminated.push(candidate);
        }
        yield {
            stepNumber: step,
            entities: cells(round),
            edges: [],
            description:
                cut.length > 0
                    ? `Eliminating ${cut.join(", ")} for scoring below the average.`
                    : "Nobody scores below the average, so the field is stable.",
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(round, { eliminatedNow: cut }),
        };
        step += 1;

        winners = active
            .map((aliveFlag, index) => (aliveFlag ? index : -1))
            .filter((index) => index >= 0);
        if (cut.length === 0) {
            yield {
                stepNumber: step,
                entities: cells(round),
                edges: [],
                description: `No candidate falls below the average; ${winners.join(", ")} remain.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(round),
            };
            step += 1;
            break;
        }

        yield {
            stepNumber: step,
            entities: cells(round),
            edges: [],
            description: `${winners.length} candidates remain; rescoring the reduced field.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: meta(round, { activeCount: winners.length }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: cells(round),
        edges: [],
        description:
            winners.length === 1
                ? `Nanson's method elects candidate ${winners[0]} with ${scores[winners[0] ?? 0] ?? 0} points.`
                : `Nanson's method leaves a tie among ${winners.join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta(round, { tied: winners.length > 1 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Borda scores tell us how strongly the electorate prefers each candidate overall. Nanson's insight is that a candidate weaker than the average candidate is a liability to the field, so remove every such candidate at once and rescore. Repeated trimming converges on candidates that survive comparison with the average.",
        invariants: [
            "At least one candidate survives every elimination round because the maximum score is never below the average.",
            "Only active candidates receive points, so eliminated candidates stop influencing later scores.",
            "The active set shrinks monotonically, so the procedure runs at most as many rounds as there are candidates.",
        ],
        correctness:
            "In each round the candidate with the largest Borda score is at or above the average, so the elimination set is never the whole field. Hence the active count strictly decreases on every eliminating round and the loop terminates. When no candidate is below the average, all remaining candidates have equal scores, and Nanson's rule declares that field the winner set. Each round only uses the pairwise ranking information encoded in the ballots, so the outcome depends on the profile rather than the candidate order.",
        complexityRationale:
            "Scoring one round scans every ballot and, for each ranked candidate, counts active rivals below it, which is bounded by voters times candidates. There are at most candidates rounds, giving O(rounds * voters * candidates). The ballots and the per-candidate score table use O(voters * candidates) space.",
        uses: [
            "Committee elections that want Borda information without a weak compromise winner",
            "Aggregating ranked survey responses with automatic elimination of mediocre options",
            "Teaching elimination-based positional rules in social choice courses",
        ],
        references: [
            "Nanson, Methods of Election, Transactions and Proceedings of the Royal Society of Victoria (1882)",
            "Fishburn, The Theory of Social Choice (1973)",
        ],
        workedExample:
            "Four candidates with ballots 0>1>2>3, 0>2>1>3, 1>0>2>3, 2>1>0>3, 3>0>1>2. The Borda scores are 0: 11, 1: 9, 2: 7, 3: 3, averaging 7.5, so candidate 3 is eliminated. Rescoring the three survivors gives 0: 8, 1: 6, 2: 4, averaging 6, so candidate 2 goes. Between 0 and 1 the scores are 4 and 2, averaging 3, so candidate 1 is removed and candidate 0 wins.",
    },
    id: "nansons-method",
    name: "Nanson's Method",
    category: "game",
    complexity: { time: "O(rounds * voters * candidates)", space: "O(voters * candidates)" },
    defaultInput: { ballots: DEFAULT_BALLOTS, candidates: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the ranked ballots and the candidate count",
        "start with every candidate still in the running",
        "award each active candidate one point per active rival ranked below it",
        "compute the average Borda score across the active candidates",
        "eliminate every active candidate scoring below that average",
        "if the field did not shrink, the remaining candidates are the winners",
        "otherwise recompute scores on the reduced field",
        "done: report the surviving winner or the tied set",
    ],
};

export default module;
