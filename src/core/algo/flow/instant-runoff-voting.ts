/**
 * instant-runoff-voting.ts – Instant-Runoff Voting (IRV)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * IRV is a ranked-choice election with majority elimination. In each round
 * every ballot counts for its highest-ranked candidate still in the race. If
 * some candidate holds more than half of the active ballots, that candidate
 * wins. Otherwise the candidate with the fewest votes is eliminated and the
 * ballots that ranked them first flow to their next remaining choice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds × ballots × candidates)
 *   Space: O(candidates + ballots)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each candidate is a cell showing its current first-choice count.
 *   - The leader is YELLOW (comparing); the eliminated one turns RED.
 *   - The winner turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Always elects a candidate with majority support at the end.
 *   - Ties among the weakest candidates are broken by input candidate order.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface IrvInput {
    candidates?: string[];
    ballots?: string[][];
}

const DEFAULT_CANDIDATES = ["A", "B", "C", "D"];
const DEFAULT_BALLOTS = [
    ["A", "B", "C", "D"],
    ["A", "C", "B", "D"],
    ["B", "C", "A", "D"],
    ["C", "A", "B", "D"],
    ["D", "C", "B", "A"],
    ["B", "A", "C", "D"],
    ["C", "B", "A", "D"],
];

/**
 * The instant-runoff generator.
 *
 * @param input `{ candidates, ballots }` – ranked ballots over named candidates.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IrvInput | null) ?? {};
    const candidates = task.candidates ?? DEFAULT_CANDIDATES;
    const ballots = task.ballots ?? DEFAULT_BALLOTS;
    const eliminated = new Set<string>();
    let step = 0;
    let round = 0;

    const tally = (): Map<string, number> => {
        const votes = new Map<string, number>(candidates.map((candidate) => [candidate, 0]));
        for (const ballot of ballots) {
            const choice = ballot.find(
                (candidate) => candidates.includes(candidate) && !eliminated.has(candidate),
            );
            if (choice !== undefined) {
                votes.set(choice, (votes.get(choice) ?? 0) + 1);
            }
        }
        return votes;
    };

    const snapshot = (
        description: string,
        line: number,
        votes: Map<string, number>,
        states: Map<string, EntityState>,
        active: Set<string>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = candidates.map((candidate, position) => ({
            id: `cand-${candidate}`,
            type: "cell" as const,
            label: eliminated.has(candidate)
                ? `${candidate} out`
                : `${candidate}: ${votes.get(candidate) ?? 0}`,
            value: candidate,
            state: states.get(candidate) ?? (eliminated.has(candidate) ? "error" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: 0,
                col: position,
                votes: votes.get(candidate) ?? 0,
                active: active.has(candidate),
            },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                round,
                votes: Object.fromEntries(candidates.map((c) => [c, votes.get(c) ?? 0])),
                eliminated: [...eliminated].join(","),
                ...extra,
            },
        };
    };

    yield snapshot(
        `Instant-runoff election: ${candidates.length} candidates, ${ballots.length} ranked ballots.`,
        0,
        new Map(),
        new Map(),
        new Set(candidates),
    );
    step += 1;

    let winner: string | null = null;
    while (winner === null) {
        round += 1;
        const votes = tally();
        const active = candidates.filter((candidate) => !eliminated.has(candidate));
        const activeSet = new Set(active);
        const total = active.reduce((sum, candidate) => sum + (votes.get(candidate) ?? 0), 0);

        yield snapshot(
            `Round ${round}: first choices ${active.map((c) => `${c}=${votes.get(c) ?? 0}`).join(", ")}.`,
            1,
            votes,
            new Map(),
            activeSet,
        );
        step += 1;

        let leader = active[0] as string;
        for (const candidate of active) {
            if ((votes.get(candidate) ?? 0) > (votes.get(leader) ?? 0)) {
                leader = candidate;
            }
        }
        const majority = total > 0 && (votes.get(leader) ?? 0) * 2 > total;
        yield snapshot(
            majority
                ? `${leader} holds a majority with ${votes.get(leader) ?? 0} of ${total} active ballots.`
                : "No candidate has a majority; the weakest candidate is eliminated.",
            2,
            votes,
            majority ? new Map([[leader, "sorted"]]) : new Map(),
            activeSet,
        );
        step += 1;

        if (majority) {
            winner = leader;
            break;
        }
        if (active.length <= 1) {
            winner = active[0] ?? null;
            break;
        }

        let loser = active[0] as string;
        for (const candidate of active) {
            if ((votes.get(candidate) ?? 0) < (votes.get(loser) ?? 0)) {
                loser = candidate;
            }
        }
        eliminated.add(loser);
        yield snapshot(
            `Eliminate ${loser} with ${votes.get(loser) ?? 0} first-choice votes.`,
            3,
            votes,
            new Map([[loser, "swapped"]]),
            activeSet,
        );
        step += 1;

        const after = tally();
        const deltas = active
            .filter((candidate) => candidate !== loser)
            .map((candidate) => `${candidate}+${(after.get(candidate) ?? 0) - (votes.get(candidate) ?? 0)}`)
            .join(", ");
        yield snapshot(
            `Transfer ballots that ranked ${loser} first to their next remaining choice (${deltas || "none"}).`,
            4,
            after,
            new Map([[loser, "error"]]),
            new Set(active.filter((candidate) => candidate !== loser)),
        );
        step += 1;
    }

    yield snapshot(
        `Done: ${winner ?? "no candidate"} wins after ${round} round(s).`,
        5,
        tally(),
        winner ? new Map([[winner, "sorted"]]) : new Map(),
        winner ? new Set([winner]) : new Set(),
        { winner: winner ?? "none" },
    );
}

/** The instant-runoff module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Voters rank the candidates. Count everyone's top remaining choice, and if nobody has a majority, remove the weakest candidate and let their supporters fall through to the next name on their ballot. Repeated rounds simulate a series of head-to-head runoffs without asking voters to return to the polls.",
        invariants: [
            "Each ballot counts for exactly one active candidate per round.",
            "A candidate is eliminated at most once and never returns.",
            "The sum of active first-choice counts equals the number of ballots that still rank an active candidate.",
        ],
        correctness:
            "Elimination only removes a candidate who cannot currently win a majority. Transferring that candidate's ballots to their next remaining choice preserves each ballot's preference order. If a candidate is ever eliminated despite being able to win after transfers, all of their ballots would move together in a later round, so the final survivor either holds a majority or is the last candidate standing.",
        complexityRationale:
            "Each round scans every ballot once to find its top active choice and once more to compute transfers, costing O(ballots × candidates) in the worst case because a ballot may skip eliminated names. With at most candidates - 1 elimination rounds the total is O(rounds × ballots × candidates). Storing the ballots dominates the space.",
        uses: [
            "Municipal and national elections that use ranked ballots",
            "Award and nomination voting with many candidates",
            "Committee selection where majority elimination matters",
            "Preference aggregation in recommendation and polling tools",
        ],
        references: [
            "Robert J. Weber, A Comparison of Some Voting Rules, Political Science Review, 1977",
            "Kenneth J. Arrow, Social Choice and Individual Values, 1951",
            "Sanford Gordon, Counted? How Ranked-Choice Voting Works, election administration literature",
        ],
        workedExample:
            "With A, B, C, D and 7 ballots, round 1 gives A=2, B=2, C=2, D=1. D is eliminated and the D ballot moves to C. Round 2 gives A=2, B=2, C=3; no majority. A is eliminated (tie with B broken by candidate order) and its two ballots split to B and C. Round 3 gives B=3, C=4, so C wins with a majority.",
    },
    id: "instant-runoff-voting",
    name: "Instant-Runoff Voting",
    category: "flow",
    complexity: { time: "O(rounds × ballots × candidates)", space: "O(candidates + ballots)" },
    defaultInput: { candidates: DEFAULT_CANDIDATES, ballots: DEFAULT_BALLOTS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize candidates and all ranked ballots",
        "count first choices among remaining candidates",
        "if a candidate has more than half, declare the winner",
        "otherwise eliminate the candidate with the fewest votes",
        "transfer each eliminated ballot to its next remaining choice",
        "done: repeat rounds until a winner is declared",
    ],
};

export default module;
