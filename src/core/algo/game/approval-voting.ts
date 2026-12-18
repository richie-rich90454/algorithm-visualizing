/**
 * approval-voting.ts - Approval Voting Tally
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each voter approves any number of candidates and the candidate approved by
 * the most voters wins. Unlike plurality voting, a voter can support several
 * compatible candidates, so the rule rewards broad acceptability rather than
 * a single favorite. Ties are allowed and every tied candidate shares the
 * win. Approval voting is the simplest scoring rule that is monotone and
 * never penalizes a voter for approving an additional candidate.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is an exact tally of a fixed profile of approval ballots. It does not
 * model strategic approval behavior, ballot truncation, or weighted voters.
 * The grid shows every ballot and a running tally row.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(voters * candidates)
 *   Space: O(voters * candidates) for the displayed grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows are voters plus one tally row; columns are candidates.
 *   - A ballot cell is one when the voter approves that candidate.
 *   - The candidate column being tallied is highlighted.
 *   - Winners turn green in the final frames.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ApprovalInput {
    candidates?: string[];
    ballots?: number[][];
}

const DEFAULT_CANDIDATES = ["Alice", "Bob", "Carol", "Dana"];
const DEFAULT_BALLOTS = [
    [0, 1],
    [1, 2],
    [0, 2],
    [0, 1, 2],
    [2, 3],
];

function makeCells(
    candidates: string[],
    ballots: boolean[][],
    counts: number[],
    activeCandidate: number,
    winners: number[],
    finalState: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows = ballots.length + 1;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < candidates.length; col += 1) {
            const isTally = row === ballots.length;
            const approved = isTally ? counts[col] > 0 : (ballots[row]?.[col] ?? false);
            const value = isTally ? (counts[col] ?? 0) : approved ? 1 : 0;
            let state: EntityState = "idle";
            if (isTally && winners.includes(col)) state = finalState ? "sorted" : "pivot";
            else if (col === activeCandidate) state = isTally ? "active" : "comparing";
            else if (approved) state = "highlight";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: isTally ? `tally ${counts[col] ?? 0}` : approved ? "yes" : "-",
                value,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    kind: isTally ? "tally" : "ballot",
                    approved,
                    count: counts[col] ?? 0,
                    candidate: candidates[col] ?? "",
                },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ApprovalInput | null) ?? {};
    const candidates =
        Array.isArray(task.candidates) && task.candidates.length > 0
            ? task.candidates.map((candidate) => String(candidate))
            : DEFAULT_CANDIDATES;
    const rawBallots = Array.isArray(task.ballots) ? task.ballots : DEFAULT_BALLOTS;
    const ballots: boolean[][] = rawBallots.map((ballot) => {
        const row = Array.from({ length: candidates.length }, () => false);
        if (Array.isArray(ballot)) {
            for (const choice of ballot) {
                const index = Math.floor(Number(choice));
                if (index >= 0 && index < candidates.length) (row as boolean[])[index] = true;
            }
        }
        return row;
    });

    const counts: number[] = Array.from({ length: candidates.length }, () => 0);
    const totalApprovals = ballots.reduce(
        (sum, row) => sum + row.filter((approved) => approved).length,
        0,
    );

    const meta = (
        activeCandidate: number,
        winners: number[],
        extra: Record<string, number | boolean | number[]> = {},
    ) => ({
        voters: ballots.length,
        candidates: candidates.length,
        counts: counts.slice(),
        totalApprovals,
        activeCandidate,
        winners: winners.slice(),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(candidates, ballots, counts, -1, [], false),
        edges: [],
        description: `${ballots.length} voters submit approval ballots over ${candidates.length} candidates, totaling ${totalApprovals} approvals.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(-1, []),
    };
    step += 1;

    for (let candidate = 0; candidate < candidates.length; candidate += 1) {
        (counts as number[])[candidate] = 0;
        yield {
            stepNumber: step,
            entities: makeCells(candidates, ballots, counts, candidate, [], false),
            edges: [],
            description: `Start the tally for ${candidates[candidate]} at zero.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(candidate, []),
        };
        step += 1;

        for (let voter = 0; voter < ballots.length; voter += 1) {
            if (ballots[voter]?.[candidate]) {
                (counts as number[])[candidate] = (counts[candidate] ?? 0) + 1;
            }
            yield {
                stepNumber: step,
                entities: makeCells(candidates, ballots, counts, candidate, [], false),
                edges: [],
                description: ballots[voter]?.[candidate]
                    ? `Voter ${voter} approves ${candidates[candidate]}, raising the count to ${counts[candidate]}.`
                    : `Voter ${voter} does not approve ${candidates[candidate]}; the count stays ${counts[candidate]}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: meta(candidate, [], { voter }),
            };
            step += 1;
        }
    }

    const maxCount = Math.max(...counts);
    const winners = counts.reduce<number[]>((out, count, index) => {
        if (count === maxCount) out.push(index);
        return out;
    }, []);

    yield {
        stepNumber: step,
        entities: makeCells(candidates, ballots, counts, -1, winners, false),
        edges: [],
        description: `The largest approval count is ${maxCount}, reached by ${winners.map((index) => candidates[index]).join(" and ")}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: meta(-1, winners, { maxCount }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(candidates, ballots, counts, -1, winners, true),
        edges: [],
        description:
            winners.length === 1
                ? `${candidates[winners[0]]} wins approval voting with ${maxCount} approvals.`
                : `Approval voting ties between ${winners.map((index) => candidates[index]).join(" and ")} with ${maxCount} approvals each.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: meta(-1, winners, { maxCount, tied: winners.length > 1 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of forcing each voter to name one favorite, ask which candidates are acceptable. Count, for each candidate, how many voters said yes. The candidate with the most yes votes is the one the electorate can broadly live with. Ties are genuine and are reported rather than broken arbitrarily.",
        invariants: [
            "Each candidate's count never exceeds the number of voters.",
            "The sum of the counts equals the total number of approvals.",
            "A winner's count is at least every other candidate's count.",
            "Adding an approval to a ballot can never lower that candidate's count.",
        ],
        correctness:
            "The tally row is updated exactly once for every approved ballot cell, so after the scan it equals the number of voters who approved each candidate. Taking the maximum and collecting every candidate that attains it enumerates exactly the argmax set, so each reported winner is optimal and every optimal candidate is reported. Because the rule only depends on the counts, the order in which candidates are tallied does not change the result.",
        complexityRationale:
            "Every cell of the voters by candidates ballot matrix is visited once, giving linear time in the matrix size. The grid of displayed cells is the same size, so it dominates the storage.",
        uses: [
            "Multi-winner and single-winner elections with many acceptable options",
            "Polling and survey questions that allow multiple selections",
            "Rate limit-free consensus checks in small committees",
        ],
        references: [
            "Brams and Fishburn, Approval Voting (1983)",
            "Arrow, Social Choice and Individual Values (1951)",
            "Myerson, Game Theory: Analysis of Conflict (1991), Chapter 4",
        ],
        workedExample:
            "With ballots {A, B}, {B, C}, {A, C}, {A, B, C}, {C, D}, the counts are A: 3, B: 3, C: 4, D: 1. C has the most approvals and wins, even though three candidates appear on more than half the ballots.",
    },
    id: "approval-voting",
    name: "Approval Voting",
    category: "game",
    complexity: { time: "O(voters * candidates)", space: "O(voters * candidates)" },
    defaultInput: {},
    visualType: "grid",
    run,
    pseudocode: [
        "read the approval sets for every candidate",
        "start each candidate's approval count at zero",
        "for each voter, add one to every approved candidate",
        "keep the candidates whose count is maximal",
        "done: report the winners, ties share the win",
    ],
};

export default module;
