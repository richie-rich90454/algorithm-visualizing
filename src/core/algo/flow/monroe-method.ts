/**
 * monroe-method.ts – Monroe's Fully Proportional Representation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Monroe elects k candidates from an approval profile and assigns every voter
 * to exactly one elected candidate. Each winner may represent at most a quota
 * of ceil(n / k) voters. The score of a winner set is the best total number of
 * voter-winner approvals over all quota-respecting assignments, and the method
 * picks the winner set with the largest score. This exact version enumerates
 * winner sets and solves each assignment by dynamic programming, which is
 * practical only for small profiles.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(m,k) · k · 3^n) – winner sets times the assignment DP
 *   Space: O(2^n) for the memo tables of one winner set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The approval matrix has voters as rows and candidates as columns.
 *   - Candidates in the current winner set are YELLOW (comparing).
 *   - Candidates in the best winner set so far are GREEN (sorted).
 *   - A voter's assigned winner is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every voter is assigned exactly once.
 *   - No winner represents more than the quota.
 *   - The score is the sum of approvals of assigned voters.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    voters?: string[];
    candidates?: string[];
    approvals?: number[][];
    seats?: number;
}

const DEFAULT_VOTERS = ["v0", "v1", "v2", "v3", "v4"];
const DEFAULT_CANDIDATES = ["c0", "c1", "c2", "c3"];
const DEFAULT_APPROVALS = [
    [1, 1, 0, 0],
    [1, 0, 1, 0],
    [0, 1, 1, 0],
    [1, 0, 0, 1],
    [0, 1, 0, 1],
];

function popcount(x: number): number {
    let value = x;
    let count = 0;
    while (value > 0) {
        count += value & 1;
        value >>= 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const voters = task.voters ?? DEFAULT_VOTERS;
    const candidates = task.candidates ?? DEFAULT_CANDIDATES;
    const n = voters.length;
    const m = candidates.length;
    const seats = Math.max(0, Math.min(m, Math.floor(task.seats ?? 2)));
    const source = task.approvals ?? DEFAULT_APPROVALS;
    const approvals: number[][] = Array.from({ length: n }, (_, voter) =>
        Array.from({ length: m }, (_, candidate) =>
            source[voter]?.[candidate] ? 1 : 0,
        ),
    );
    const quota = seats > 0 ? Math.ceil(n / seats) : 0;

    const subsets: number[][] = [];
    const choose = (start: number, current: number[]): void => {
        if (current.length === seats) {
            subsets.push([...current]);
            return;
        }
        for (let index = start; index < m; index += 1) {
            current.push(index);
            choose(index + 1, current);
            current.pop();
        }
    };
    choose(0, []);

    let step = 0;
    let bestSubset: number[] = [];
    let bestAssignment: number[] = [];
    let bestScore = -1;

    const frame = (
        line: number,
        description: string,
        subset: number[],
        assignment: number[] = [],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        entities.push({
            id: "corner",
            type: "cell",
            label: "v\\c",
            value: 0,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: 0 },
        });
        candidates.forEach((candidate, index) => {
            let state: EntityState = "unvisited";
            if (bestSubset.includes(index)) {
                state = "sorted";
            }
            if (subset.includes(index)) {
                state = "comparing";
            }
            entities.push({
                id: `head-c-${index}`,
                type: "cell",
                label: candidate,
                value: candidate,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index + 1 },
            });
        });
        voters.forEach((voter, index) => {
            entities.push({
                id: `head-v-${index}`,
                type: "cell",
                label: voter,
                value: voter,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: index + 1, col: 0 },
            });
        });
        for (let voter = 0; voter < n; voter += 1) {
            for (let candidate = 0; candidate < m; candidate += 1) {
                const assigned = assignment[voter] === candidate;
                entities.push({
                    id: `a-${voter}-${candidate}`,
                    type: "cell",
                    label: String(approvals[voter]?.[candidate] ?? 0),
                    value: approvals[voter]?.[candidate] ?? 0,
                    state: assigned ? "path" : "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: voter + 1,
                        col: candidate + 1,
                        approved: approvals[voter]?.[candidate] === 1,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                subset: subset.join(","),
                bestSubset: bestSubset.join(","),
                bestScore,
                assignment: assignment.join(","),
                ...extra,
            },
        };
    };

    yield frame(
        0,
        `Approval profile with ${n} voters, ${m} candidates, and ${seats} seats.`,
        [],
        [],
        { voters: n, candidates: m, seats },
    );

    yield frame(
        2,
        `Quota is ceil(${n} / ${seats}) = ${quota} voters per elected candidate.`,
        [],
        [],
        { quota },
    );

    /** Best quota-respecting assignment for a fixed winner set. */
    const solveAssignment = (subset: number[]): { score: number; assignment: number[] } => {
        const k = subset.length;
        if (k === 0) {
            return { score: 0, assignment: new Array<number>(n).fill(-1) };
        }
        const full = (1 << n) - 1;
        const memo = new Map<string, number>();
        const choice = new Map<string, number>();
        const scoreOf = (mask: number, candidate: number): number => {
            let score = 0;
            for (let voter = 0; voter < n; voter += 1) {
                if ((mask & (1 << voter)) !== 0) {
                    score += approvals[voter]?.[candidate] ?? 0;
                }
            }
            return score;
        };
        const solve = (winner: number, mask: number): number => {
            if (winner === k) {
                return mask === 0 ? 0 : -Infinity;
            }
            const key = `${winner}:${mask}`;
            const cached = memo.get(key);
            if (cached !== undefined) {
                return cached;
            }
            const remainingWinners = k - winner - 1;
            const remainingVoters = popcount(mask);
            let best = -Infinity;
            let bestSub = -1;
            let sub = mask;
            for (;;) {
                const size = popcount(sub);
                if (size <= quota && remainingVoters - size <= remainingWinners * quota) {
                    const value = scoreOf(sub, subset[winner] as number) + solve(winner + 1, mask ^ sub);
                    if (value > best) {
                        best = value;
                        bestSub = sub;
                    }
                }
                if (sub === 0) {
                    break;
                }
                sub = (sub - 1) & mask;
            }
            memo.set(key, best);
            choice.set(key, bestSub);
            return best;
        };
        const score = solve(0, full);
        const assignment = new Array<number>(n).fill(-1);
        let mask = full;
        for (let winner = 0; winner < k; winner += 1) {
            const sub = choice.get(`${winner}:${mask}`) ?? 0;
            for (let voter = 0; voter < n; voter += 1) {
                if ((sub & (1 << voter)) !== 0) {
                    assignment[voter] = subset[winner] as number;
                }
            }
            mask ^= sub;
        }
        return { score: Number.isFinite(score) ? score : 0, assignment };
    };

    for (const subset of subsets) {
        yield frame(1, `Try winner set {${subset.map((index) => candidates[index]).join(", ")}}.`, subset);

        const { score, assignment } = solveAssignment(subset);
        yield frame(
            3,
            `Assign voters to {${subset.map((index) => candidates[index]).join(", ")}} within quota ${quota}.`,
            subset,
            assignment,
            { score },
        );

        yield frame(
            4,
            `Winner set {${subset.map((index) => candidates[index]).join(", ")}} scores ${score}.`,
            subset,
            assignment,
            { score },
        );

        if (score > bestScore) {
            bestScore = score;
            bestSubset = [...subset];
            bestAssignment = [...assignment];
            yield frame(5, `New best: score ${score} for {${subset.map((index) => candidates[index]).join(", ")}}.`, subset, assignment, {
                improved: true,
            });
        } else if (score === bestScore) {
            yield frame(6, `Tie at ${score}; keep the earlier winner set {${bestSubset.map((index) => candidates[index]).join(", ")}}.`, subset, assignment, {
                tie: true,
            });
        }
    }

    yield frame(
        6,
        `Ties are resolved toward the lexicographically smallest winner set; the retained set is {${bestSubset
            .map((index) => candidates[index])
            .join(", ")}}.`,
        bestSubset,
        bestAssignment,
        { tieBreak: true },
    );

    yield frame(
        7,
        `Done: winners {${bestSubset.map((index) => candidates[index]).join(", ")}} with score ${bestScore}.`,
        bestSubset,
        bestAssignment,
        { final: true },
    );
}

const module: AlgorithmModule = {
    id: "monroe-method",
    name: "Monroe's Method",
    category: "flow",
    complexity: { time: "O(C(m,k)·k·3^n)", space: "O(2^n)" },
    defaultInput: {
        voters: DEFAULT_VOTERS,
        candidates: DEFAULT_CANDIDATES,
        approvals: DEFAULT_APPROVALS,
        seats: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the approval matrix, the voters, and k seats",
        "enumerate every k-subset of candidates as a possible winner set",
        "set the quota to ceil(voters / k)",
        "assign each voter to one winner without exceeding the quota",
        "score an assignment by the number of voter-winner approvals",
        "keep the winner set whose best assignment scores highest",
        "break ties by the lexicographically smallest winner set",
        "done: report the winners, the assignment, and the score",
    ],
    education: {
        intuition:
            "Proportional representation is not just about counting first choices; it is about letting every voter be represented by someone they approve. Monroe fixes k seats, gives each winner a fair quota of voters, and asks for the assignment of voters to winners that maximizes approvals. Trying every winner set and solving each assignment exactly gives the optimal committee for a small profile.",
        invariants: [
            "Every voter is assigned to exactly one winner.",
            "No winner represents more than ceil(n/k) voters.",
            "For a fixed winner set the DP returns the maximum approval score.",
        ],
        correctness:
            "For a fixed winner set, any feasible assignment partitions the voters into at most k quota-sized groups, one per winner. The DP tries every such partition: it picks the voters for the first winner, then recurses on the rest, and the capacity test enforces the quota. By induction it returns the best score for the suffix, so it returns the best assignment overall. Enumerating all winner sets and taking the largest score therefore gives Monroe's optimum.",
        complexityRationale:
            "There are C(m,k) winner sets. For each, the DP has k·2^n states and each state scans submasks of its voter mask, which sums to 3^n transitions. The memo tables use 2^n entries per winner, so the space is O(2^n) beyond the frames.",
        uses: [
            "Proportional committee elections with approval ballots",
            "Participatory budgeting and advisory boards",
            "Comparing multiwinner voting rules in social choice",
        ],
        references: [
            "B. Monroe, Fully Proportional Representation, American Political Science Review, 1995",
            "Faliszewski, Skowron, Slinko, and Talmon, Multiwinner Voting: A New Challenge for Social Choice Theory, 2017",
        ],
        workedExample:
            "With five voters, four candidates, two seats, and quota three, suppose c0 and c1 are elected. Three voters can go to c0 and two to c1. If every assigned voter approved their winner, the score is five, which is the maximum possible and beats any set that leaves a voter with a non-approved winner.",
    },
};

export default module;
