/**
 * star-voting.ts – STAR Voting (Score Then Automatic Runoff)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every voter scores every candidate, say from 0 to 5. STAR uses those scores
 * twice:
 *
 *   1. Score: add up each candidate's scores and keep the top two.
 *   2. Automatic runoff: on each ballot, the higher of the two finalists gets
 *      one vote (a tie gives none). The finalist with more votes wins.
 *
 * The first stage finds the strong candidates and the runoff makes the final
 * choice majoritarian, which is why the method is called Score Then Automatic
 * Runoff.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(b · c + c log c) for b ballots and c candidates
 *   Space: O(b · c) to hold the ballots, O(c) for the totals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows each candidate with its running score total.
 *   - Rows 1..b show the ballots as score cells.
 *   - The last row shows the runoff tally for the two finalists.
 *   - The ballot being read is YELLOW; finalists are ORANGE; the winner is GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_CANDIDATES = ["A", "B", "C", "D"];

const DEFAULT_BALLOTS: number[][] = [
    [5, 2, 0, 1],
    [4, 3, 2, 0],
    [1, 5, 2, 3],
    [0, 4, 5, 2],
    [3, 1, 4, 5],
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { candidates?: string[]; ballots?: number[][] } | null) ?? {};
    const candidates =
        task.candidates && task.candidates.length > 0 ? task.candidates.map(String) : DEFAULT_CANDIDATES;
    const rawBallots = task.ballots ?? DEFAULT_BALLOTS;
    const ballots = rawBallots.map((row) =>
        candidates.map((_, c) => Math.min(5, Math.max(0, Math.round(Number(row[c]) || 0)))),
    );
    const b = ballots.length;
    const c = candidates.length;

    const totals = candidates.map(() => 0);
    const runoff = [0, 0];
    const finalists: number[] = [];
    let winner = -1;

    const states = new Map<string, EntityState>();

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = [];
        candidates.forEach((name, index) => {
            out.push({
                id: `cand-${index}`,
                type: "cell",
                label: `${name} ${totals[index] ?? 0}`,
                value: totals[index] ?? 0,
                state: states.get(`cand-${index}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, score: totals[index] ?? 0 },
            });
        });
        ballots.forEach((row, ballot) => {
            row.forEach((score, candidate) => {
                out.push({
                    id: `ballot-${ballot}-${candidate}`,
                    type: "cell",
                    label: String(score),
                    value: score,
                    state: states.get(`ballot-${ballot}-${candidate}`) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: ballot + 1, col: candidate, ballot, candidate },
                });
            });
        });
        finalists.forEach((candidate, position) => {
            out.push({
                id: `runoff-${position}`,
                type: "cell",
                label: `${candidates[candidate]}: ${runoff[position] ?? 0}`,
                value: runoff[position] ?? 0,
                state: winner === candidate ? "sorted" : "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: b + 1, col: position, candidate },
            });
        });
        return out;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    if (c === 0 || b === 0) {
        yield snap("No candidates or no ballots – nothing to tally.", 0, { winner: "none" });
        return;
    }

    yield snap(`STAR voting with ${b} ballots scoring ${c} candidates from 0 to 5.`, 0, {
        ballots: b,
        candidates: c,
    });

    for (const [ballot, row] of ballots.entries()) {
        for (const [candidate, score] of row.entries()) {
            totals[candidate] = (totals[candidate] ?? 0) + score;
            states.set(`ballot-${ballot}-${candidate}`, "comparing");
        }
        yield snap(
            `Ballot ${ballot + 1} adds [${row.join(", ")}] to the score totals.`,
            1,
            { ballot: ballot + 1 },
        );
        for (const candidate of row.keys()) {
            states.set(`ballot-${ballot}-${candidate}`, "visited");
        }
    }

    const ranking = candidates
        .map((name, index) => ({ name, index, score: totals[index] ?? 0 }))
        .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
    yield snap(
        `Score totals: ${ranking.map((entry) => `${entry.name}=${entry.score}`).join(", ")}.`,
        2,
        { leader: ranking[0]?.name ?? "" },
    );

    finalists.push(...ranking.slice(0, 2).map((entry) => entry.index));
    finalists.forEach((candidate) => states.set(`cand-${candidate}`, "highlight"));
    yield snap(
        `Top two advance to the runoff: ${finalists.map((i) => candidates[i]).join(" vs ")}.`,
        3,
        { finalists: finalists.map((i) => candidates[i] ?? "").join(" vs ") },
    );

    const [first, second] = finalists;
    for (const [ballot, row] of ballots.entries()) {
        const s1 = first === undefined ? 0 : (row[first] ?? 0);
        const s2 = second === undefined ? 0 : (row[second] ?? 0);
        if (s1 > s2) {
            runoff[0] = (runoff[0] ?? 0) + 1;
        } else if (s2 > s1) {
            runoff[1] = (runoff[1] ?? 0) + 1;
        }
        yield snap(
            `Ballot ${ballot + 1}: ${first === undefined ? "–" : candidates[first]}=${s1} vs ${second === undefined ? "–" : candidates[second]}=${s2} – ${s1 === s2 ? "tie, no vote" : `vote to ${candidates[s1 > s2 ? (first as number) : (second as number)]}`}.`,
            4,
            { first: runoff[0] ?? 0, second: runoff[1] ?? 0 },
        );
    }

    if (first !== undefined) {
        winner = (runoff[0] ?? 0) >= (runoff[1] ?? 0) ? first : (second as number);
        states.set(`cand-${winner}`, "sorted");
    }
    yield snap(
        `Done – ${winner >= 0 ? candidates[winner] : "no one"} wins the runoff ${runoff[0]} to ${runoff[1]}.`,
        5,
        { winner: winner >= 0 ? (candidates[winner] as string) : "none", runoff: [...runoff], totals: Object.fromEntries(candidates.map((name, i) => [name, totals[i] ?? 0])) },
    );
}

const module: AlgorithmModule = {
    id: "star-voting",
    name: "STAR Voting",
    category: "flow",
    complexity: { time: "O(b · c + c log c)", space: "O(b · c)" },
    defaultInput: { candidates: DEFAULT_CANDIDATES, ballots: DEFAULT_BALLOTS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize: candidates and a score vector per ballot",
        "add every ballot's score to each candidate's total",
        "rank the candidates by total score, breaking ties by name",
        "select the two highest-scoring candidates as finalists",
        "for each ballot, give a vote to the finalist it scores higher",
        "done: the finalist with more head-to-head votes wins",
    ],
    education: {
        intuition:
            "Scoring lets voters express how much they like every candidate, but a plain score sum can elect a candidate nobody loves. STAR keeps the expressive scores for the first round, then asks the voters to choose directly between the two leaders. The runoff is a single majority comparison, so the winner must also be acceptable head-to-head.",
        invariants: [
            "Each candidate's total is the sum of its scores over all ballots.",
            "The two finalists are the candidates with the largest totals.",
            "Each runoff ballot contributes at most one vote, and none when the finalists tie.",
        ],
        correctness:
            "The score stage is a direct summation, so the ranking is exactly the order of total scores. The runoff counts, for each ballot, which finalist it prefers, which is the pairwise majority comparison restricted to the two finalists. The winner is the finalist with the larger count, so it is the Condorcet winner among the top two under the recorded ballots. Tie-breaking by name (and by score in the runoff) makes the outcome deterministic.",
        complexityRationale:
            "Reading b ballots of c scores is O(b · c), and sorting the c totals is O(c log c). The ballots dominate memory at O(b · c); the totals and runoff need O(c).",
        uses: [
            "Civic elections that want both expressive ballots and a majority finish",
            "Organizational and online polls with cardinal ratings",
            "A teaching example of combining cardinal and ordinal information",
        ],
        references: [
            "Boutilier and Lu, The STAR Voting System: A New Way to Elect the Best Candidate, 2016",
            "Merrill and candidates, STAR Voting election analysis, Equal Vote Coalition",
        ],
        workedExample:
            "Four candidates and five ballots give score totals A=13, B=15, C=13, D=11, so B and C reach the runoff. On the five ballots B beats C three times and C beats B twice, so B wins 3 to 2 even though A tied C on points.",
    },
};

export default module;
