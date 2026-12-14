/**
 * proportional-approval-voting.ts - Proportional Approval Voting
 *
 * Each voter approves a set of candidates, and a committee of fixed size is
 * chosen. A voter who sees t approved candidates on the committee contributes
 * the harmonic number H(t) = 1 + 1/2 + ... + 1/t, so the first approved seat
 * matters most and later ones add diminishing credit. The committee score is
 * the sum over voters, and the best committee maximizes it. The harmonic
 * discount is what makes the rule proportional: a large bloc gains little from
 * piling all its seats on one representative.
 *
 * This module enumerates every committee, so it caps the candidate count at
 * ten and is intended as an exact teaching implementation.
 *
 * Time O(C(n, k) * voters * k); space O(voters * candidates).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PavInput {
    candidates?: string[];
    ballots?: number[][];
    seats?: number;
}

const DEFAULT_BALLOTS = [
    [0, 1],
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 3],
];

function harmonic(t: number): number {
    let total = 0;
    for (let j = 1; j <= t; j += 1) total += 1 / j;
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PavInput | null) ?? {};
    let maxSeen = -1;
    const supplied =
        Array.isArray(task.ballots) && task.ballots.length > 0 ? task.ballots : DEFAULT_BALLOTS;
    for (const ballot of supplied) {
        if (Array.isArray(ballot))
            for (const entry of ballot) maxSeen = Math.max(maxSeen, Math.floor(Number(entry)) || 0);
    }
    const m = Math.max(
        2,
        Math.min(
            10,
            Array.isArray(task.candidates) && task.candidates.length > 0
                ? task.candidates.length
                : maxSeen + 1,
        ),
    );
    const names =
        Array.isArray(task.candidates) && task.candidates.length >= m
            ? task.candidates.slice(0, m).map((name) => String(name))
            : Array.from({ length: m }, (_, index) => `C${index}`);
    const ballots: boolean[][] = supplied.map((ballot) => {
        const row = Array.from({ length: m }, () => false);
        if (Array.isArray(ballot)) {
            for (const entry of ballot) {
                const candidate = Math.floor(Number(entry));
                if (candidate >= 0 && candidate < m) row[candidate] = true;
            }
        }
        return row;
    });
    const seats = Math.max(1, Math.min(m, Math.floor(Number(task.seats ?? 2)) || 2));
    const voters = ballots.length;

    const scoreOf = (committee: number[]): number => {
        let total = 0;
        for (const ballot of ballots) {
            let count = 0;
            for (const candidate of committee) if (ballot[candidate]) count += 1;
            total += harmonic(count);
        }
        return total;
    };

    let best: number[] = [];
    let bestScore = -1;
    let considered = 0;

    const cells = (committee: number[], score: number): VisualEntity[] => {
        const inCommittee = new Set(committee);
        const entities: VisualEntity[] = [];
        for (let voter = 0; voter < voters; voter += 1) {
            const ballot = ballots[voter] ?? [];
            for (let candidate = 0; candidate < m; candidate += 1) {
                const approved = ballot[candidate] === true;
                const chosen = inCommittee.has(candidate);
                entities.push({
                    id: `cell-${voter}-${candidate}`,
                    type: "cell" as const,
                    label: chosen ? "IN" : approved ? "1" : "0",
                    value: chosen ? 2 : approved ? 1 : 0,
                    state: (chosen ? "sorted" : approved ? "visited" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: voter,
                        col: candidate,
                        voter,
                        candidate,
                        approved,
                        inCommittee: chosen,
                    },
                });
            }
        }
        const row = voters;
        for (let candidate = 0; candidate < m; candidate += 1) {
            entities.push({
                id: `cell-${row}-${candidate}`,
                type: "cell" as const,
                label:
                    candidate === 0
                        ? `score ${score.toFixed(3)}`
                        : inCommittee.has(candidate)
                          ? "seat"
                          : "-",
                value: inCommittee.has(candidate) ? 1 : 0,
                state: (inCommittee.has(candidate) ? "pivot" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col: candidate,
                    candidate,
                    inCommittee: inCommittee.has(candidate),
                    score,
                },
            });
        }
        return entities;
    };

    const meta = (
        committee: number[],
        score: number,
        extra: Record<string, number | number[] | boolean> = {},
    ) => ({
        voters,
        candidates: m,
        seats,
        committee: [...committee],
        score,
        best: [...best],
        bestScore,
        considered,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells([], 0),
        edges: [],
        description: `${voters} approval ballots over ${m} candidates; choose ${seats} seats to maximize the harmonic score.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta([], 0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: cells([], 0),
        edges: [],
        description: `Enumerating all ${m} choose ${seats} committees exhaustively.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta([], 0, { combinations: true }),
    };
    step += 1;

    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let candidate = 0; candidate < m; candidate += 1)
            if (mask & (1 << candidate)) bits += 1;
        if (bits !== seats) continue;
        const committee = Array.from({ length: m }, (_, candidate) => candidate).filter(
            (candidate) => (mask & (1 << candidate)) !== 0,
        );
        considered += 1;

        const counts = ballots.map(
            (ballot) => committee.filter((candidate) => ballot[candidate]).length,
        );
        yield {
            stepNumber: step,
            entities: cells(committee, 0),
            edges: [],
            description: `Committee ${committee.join(",")}: voters approve ${counts.join(",")} of its seats.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(committee, 0, { counts }),
        };
        step += 1;

        const score = scoreOf(committee);
        yield {
            stepNumber: step,
            entities: cells(committee, score),
            edges: [],
            description: `Harmonic contributions ${counts.map((count) => harmonic(count).toFixed(3)).join(" + ")} give ${score.toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(committee, score, { counts }),
        };
        step += 1;

        if (score > bestScore + 1e-12) {
            best = committee;
            bestScore = score;
            yield {
                stepNumber: step,
                entities: cells(committee, score),
                edges: [],
                description: `New best committee ${committee.join(",")} with score ${score.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(committee, score, { improved: true }),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: cells(best, bestScore),
        edges: [],
        description: `Proportional approval voting selects ${best.join(",")} with score ${bestScore.toFixed(3)} after ${considered} committees.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(best, bestScore, { optimal: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a bloc of voters already has one representative, a second one is worth less to them, just as the second unit of a good is worth less in economics. Give a voter 1 for the first approved winner, 1/2 more for the second, 1/3 more for the third, and add these credits across everyone. The committee that maximizes the total spreads seats across blocs instead of handing them all to the largest one.",
        invariants: [
            "The score of a committee depends only on the set of seats, not on their order.",
            "A voter's contribution is nondecreasing in the number of approved seats, with increments 1/j.",
            "For one seat, the winner is a candidate with the most approvals.",
        ],
        correctness:
            "Enumerating every size-k subset checks all feasible committees, so the maximum score is attained. The harmonic weight H(t) equals the sum of 1/j for j up to t, which is exactly the marginal value of adding the t-th approved seat; consequently a committee's score is the sum over voters of the marginal values of the seats they approve. Ties are left optimal because the algorithm only replaces the incumbent on a strict improvement.",
        complexityRationale:
            "There are C(m, k) committees, and scoring one touches each voter and each of its k seats, so the worst case is O(C(m, k) * voters * k). Each frame rebuilds a voters-by-candidates grid, and the ballots use O(voters * candidates) space.",
        uses: [
            "Participatory budgeting and committee selection with approval ballots",
            "Recommending a slate of items that covers many user tastes",
            "Teaching proportionality axioms such as justified representation",
        ],
        references: [
            "Thiele, Om Flerfoldsvalg (1895)",
            "Aziz, Brill, Conitzer, Elkind, Freeman, and Walsh, Justified Representation in Approval-Based Committee Elections (2017)",
            "Lackner and Skowron, Multi-Winner Voting with Approval Preferences (2023)",
        ],
        workedExample:
            "Four voters approve A, B; A, B; A, C; B, C, and we elect two of A, B, C. The committee A, B gives counts 2, 2, 1, 1 and score H(2)+H(2)+H(1)+H(1) = 1.5+1.5+1+1 = 5. Committee A, C gives 2, 1, 2, 1 and also 5. Committee B, C gives 1, 2, 1, 2 and 5. All three tie, so the first enumerated committee is reported.",
    },
    id: "proportional-approval-voting",
    name: "Proportional Approval Voting",
    category: "game",
    complexity: { time: "O(C(n, k) * voters * k)", space: "O(voters * candidates)" },
    defaultInput: { candidates: ["A", "B", "C", "D"], ballots: DEFAULT_BALLOTS, seats: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read approvals, candidate count, and seat count",
        "enumerate every committee of the required size",
        "for each voter count approved candidates on the committee",
        "add the harmonic number of that count to the committee score",
        "keep the committee with the largest total score",
        "done: report the winning committee and its score",
    ],
};

export default module;
