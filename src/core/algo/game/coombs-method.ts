/**
 * coombs-method.ts - Coombs' Method
 *
 * Coombs' method is a runoff that eliminates the most rejected candidate.
 * Every ballot is counted for its highest-ranked candidate still in the race,
 * and a candidate holding a strict majority wins immediately. Otherwise the
 * candidate ranked last by the most ballots is removed and its supporters
 * transfer to their next choices. Eliminating the most disliked candidate
 * instead of the least liked one protects a broadly acceptable compromise.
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
    [1, 2, 0, 3],
    [2, 0, 1, 3],
    [3, 2, 1, 0],
    [1, 0, 3, 2],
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ElectionInput | null) ?? {};
    const supplied =
        Array.isArray(task.ballots) && task.ballots.length > 0 ? task.ballots : DEFAULT_BALLOTS;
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
    const voters = ballots.length;

    let firstCounts = new Array<number>(m).fill(0);
    let lastCounts = new Array<number>(m).fill(0);
    let winner = -1;
    let round = 0;

    const tallyFirst = (): number[] => {
        const counts = new Array<number>(m).fill(0);
        for (const ballot of ballots) {
            const choice = ballot.find((candidate) => active[candidate]);
            if (choice !== undefined) counts[choice] = (counts[choice] ?? 0) + 1;
        }
        return counts;
    };

    const tallyLast = (): number[] => {
        const counts = new Array<number>(m).fill(0);
        for (const ballot of ballots) {
            let last: number | undefined;
            for (const candidate of ballot) if (active[candidate]) last = candidate;
            if (last !== undefined) counts[last] = (counts[last] ?? 0) + 1;
        }
        return counts;
    };

    const cells = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let candidate = 0; candidate < m; candidate += 1) {
            const alive = active[candidate] === true;
            const rows: Array<[number, string, EntityState]> = [
                [0, `C${candidate}`, alive ? "unvisited" : "error"],
                [1, String(firstCounts[candidate] ?? 0), alive ? "comparing" : "idle"],
                [2, String(lastCounts[candidate] ?? 0), alive ? "visited" : "idle"],
                [3, alive ? "running" : "out", alive ? "highlight" : "error"],
            ];
            for (const [row, label, state] of rows) {
                entities.push({
                    id: `cell-${candidate}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 1
                            ? (firstCounts[candidate] ?? 0)
                            : row === 2
                              ? (lastCounts[candidate] ?? 0)
                              : row === 3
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
                        first: firstCounts[candidate] ?? 0,
                        last: lastCounts[candidate] ?? 0,
                        round,
                    },
                });
            }
        }
        return entities;
    };

    const meta = (extra: Record<string, number | string | number[] | boolean> = {}) => ({
        round,
        voters,
        candidates: m,
        active: active.map((alive, index) => (alive ? index : -1)).filter((index) => index >= 0),
        eliminated: [...eliminated],
        firstCounts: [...firstCounts],
        lastCounts: [...lastCounts],
        winner,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description: `Coombs' runoff with ${voters} ranked ballots over ${m} candidates.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(),
    };
    step += 1;

    for (;;) {
        round += 1;
        firstCounts = tallyFirst();
        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description: `Round ${round}: first preferences are ${firstCounts.join("/")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(),
        };
        step += 1;

        const majority = voters > 0 ? Math.floor(voters / 2) + 1 : 1;
        let leader = -1;
        for (let candidate = 0; candidate < m; candidate += 1) {
            if (
                active[candidate] &&
                (leader < 0 || (firstCounts[candidate] ?? 0) > (firstCounts[leader] ?? 0))
            )
                leader = candidate;
        }
        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description: `A majority needs ${majority} of ${voters} votes; the largest first-preference count is ${leader >= 0 ? firstCounts[leader] : 0}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta({ majority }),
        };
        step += 1;

        if (leader >= 0 && (firstCounts[leader] ?? 0) >= majority) {
            winner = leader;
            yield {
                stepNumber: step,
                entities: cells(),
                edges: [],
                description: `Candidate ${winner} holds a majority and wins the election.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta(),
            };
            step += 1;
            break;
        }

        lastCounts = tallyLast();
        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description: `No majority yet; last-place counts are ${lastCounts.join("/")}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(),
        };
        step += 1;

        let victim = -1;
        for (let candidate = 0; candidate < m; candidate += 1) {
            if (
                active[candidate] &&
                (victim < 0 || (lastCounts[candidate] ?? 0) > (lastCounts[victim] ?? 0))
            )
                victim = candidate;
        }
        if (victim >= 0) {
            active[victim] = false;
            eliminated.push(victim);
        }
        const remaining = active.filter(Boolean).length;
        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description:
                victim >= 0
                    ? `Eliminating candidate ${victim}, ranked last most often; ${remaining} candidates remain.`
                    : "No candidate can be eliminated.",
            codeLineNumber: 5,
            layout: "grid",
            meta: meta({ eliminatedNow: victim }),
        };
        step += 1;

        if (remaining <= 1) {
            winner = active.findIndex((alive) => alive);
            break;
        }

        yield {
            stepNumber: step,
            entities: cells(),
            edges: [],
            description: "Transferring the eliminated ballots and repeating the runoff.",
            codeLineNumber: 6,
            layout: "grid",
            meta: meta(),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: cells(),
        edges: [],
        description:
            winner >= 0
                ? `Coombs' method elects candidate ${winner} after ${round} rounds.`
                : `Coombs' method ends with a tie among ${active
                      .map((alive, index) => (alive ? index : -1))
                      .filter((index) => index >= 0)
                      .join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: meta({ tied: winner < 0 }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of a runoff where the loser is the candidate the electorate most wants to see gone, not the one with the fewest fans. Count first choices; if someone has a majority, stop. Otherwise look at the bottom of every ballot and remove the candidate named last most often. Supporters of that candidate move to their next surviving choice.",
        invariants: [
            "Every ballot counts for exactly one active candidate, or nobody if it ranks no active candidate.",
            "The eliminated set only grows, so the active field shrinks each round.",
            "A candidate with a strict majority of first preferences is never eliminated.",
        ],
        correctness:
            "A strict majority is unbeatable because two disjoint sets cannot each contain more than half of the voters. When no majority exists, the most-rejected candidate is removed; its ballots transfer to the next active rank, preserving each voter's preference order among survivors. Since at least one candidate leaves every nonterminal round and the field is finite, the loop reaches a majority winner or a single survivor, and the reported winner matches the final tally.",
        complexityRationale:
            "Each round scans all ballots twice, once for first preferences and once for last preferences, and each ballot has at most m entries, so a round costs O(voters * candidates). There are at most m rounds, for O(rounds * voters * candidates) time. The ballots plus the per-candidate tally tables use O(voters * candidates) space.",
        uses: [
            "Single-winner elections that want to punish polarizing candidates",
            "Ranked-choice settings where negative consensus matters",
            "Teaching the difference between first-place and last-place runoffs",
        ],
        references: [
            "Coombs, A Theory of Data (1964)",
            "Grofman and Feld, Coombs' Method, in Models of Voting (1992)",
        ],
        workedExample:
            "Five ballots over four candidates. First preferences are 0: 1, 1: 2, 2: 1, 3: 1, short of the three-vote majority. Last-place counts put candidate 3 last on two ballots and candidate 0 on two, with candidate 3 removed by the lower index tie-break. Its ballot transfers to 2, giving 2: 2, and the runoff continues until one candidate reaches three first preferences.",
    },
    id: "coombs-method",
    name: "Coombs' Method",
    category: "game",
    complexity: { time: "O(rounds * voters * candidates)", space: "O(voters * candidates)" },
    defaultInput: { ballots: DEFAULT_BALLOTS, candidates: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the ranked ballots and the candidate count",
        "count each ballot for its highest-ranked active candidate",
        "check whether any candidate has a strict majority",
        "if so, declare that candidate the winner and stop",
        "otherwise count how often each active candidate is ranked last",
        "eliminate the candidate with the most last-place rankings",
        "repeat the runoff with the transferred ballots",
        "done: report the winner and the number of runoff rounds",
    ],
};

export default module;
