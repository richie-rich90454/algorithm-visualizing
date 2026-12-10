/**
 * rock-paper-scissors-best-response.ts - Rock-Paper-Scissors Best Response
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players repeatedly play the move that beats the opponent's last move.
 * Greedy countering feels optimal every round, yet the play never settles: the
 * state cycles with period six and the empirical frequencies keep drifting.
 * The only equilibrium of rock-paper-scissors is the mixed strategy that plays
 * each move one third of the time, and best-response dynamics never converge
 * to it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds) rounds, each constant work
 *   Space: O(rounds) for the history plus O(1) counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Six bars show cumulative counts: three for player A, three for B.
 *   - The move just played is YELLOW (comparing).
 *   - At the end every bar is GREEN (sorted), showing the uneven split.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MOVES = ["rock", "paper", "scissors"] as const;

/** The move that beats m: paper beats rock, scissors beats paper, rock beats scissors. */
function counter(move: number): number {
    return (move + 1) % 3;
}

/** 1 when a beats b, -1 when b beats a, 0 on a tie. */
function outcome(a: number, b: number): number {
    const difference = (a - b + 3) % 3;
    return difference === 0 ? 0 : difference === 1 ? 1 : -1;
}

function makeBars(
    countA: number[],
    countB: number[],
    activeA: number,
    activeB: number,
    done: boolean,
): VisualEntity[] {
    const bars: VisualEntity[] = [];
    for (let move = 0; move < 3; move += 1) {
        const stateA: EntityState = done ? "sorted" : move === activeA ? "comparing" : "idle";
        bars.push({
            id: `a-${move}`,
            type: "bar",
            label: `A ${MOVES[move]}: ${countA[move] ?? 0}`,
            value: countA[move] ?? 0,
            state: stateA,
            x: move,
            y: 0,
            width: 0,
            height: 0,
            metadata: { player: "A", move, count: countA[move] ?? 0 },
        });
    }
    for (let move = 0; move < 3; move += 1) {
        const stateB: EntityState = done ? "sorted" : move === activeB ? "comparing" : "idle";
        bars.push({
            id: `b-${move}`,
            type: "bar",
            label: `B ${MOVES[move]}: ${countB[move] ?? 0}`,
            value: countB[move] ?? 0,
            state: stateB,
            x: 3 + move,
            y: 0,
            width: 0,
            height: 0,
            metadata: { player: "B", move, count: countB[move] ?? 0 },
        });
    }
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number; startA?: string; startB?: string } | null) ?? {};
    const rounds = Math.max(1, Math.min(20, Math.trunc(task.rounds ?? 11)));
    const parse = (name: string | undefined, fallback: number): number => {
        const index = MOVES.indexOf((name ?? "") as (typeof MOVES)[number]);
        return index >= 0 ? index : fallback;
    };
    let a = parse(task.startA, 0);
    let b = parse(task.startB, 1);

    const countA = [0, 0, 0];
    const countB = [0, 0, 0];
    const states: string[] = [`${a},${b}`];
    let period = 0;

    let step = 0;
    const snap = (
        line: number,
        description: string,
        activeA: number,
        activeB: number,
        meta: Record<string, number | string | boolean> = {},
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(countA, countB, activeA, activeB, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array" as const,
        meta: {
            rounds,
            period,
            countA: [...countA],
            countB: [...countB],
            ...meta,
        },
    });

    yield snap(0, "Encode rock, paper, scissors so that (m + 1) mod 3 beats m.", a, b);
    step += 1;

    yield snap(1, `Both players start on their initial moves: A ${MOVES[a]}, B ${MOVES[b]}.`, a, b);
    step += 1;

    for (let round = 1; round <= rounds; round += 1) {
        const previousA = a;
        const previousB = b;
        a = counter(previousB);
        b = counter(previousA);
        countA[a] = (countA[a] ?? 0) + 1;
        countB[b] = (countB[b] ?? 0) + 1;
        const stateKey = `${a},${b}`;
        if (period === 0 && states.includes(stateKey)) {
            period = states.length - states.indexOf(stateKey);
        }
        states.push(stateKey);

        yield snap(
            2,
            `Round ${round}: A plays ${MOVES[a]} to beat ${MOVES[previousB]}, B plays ${MOVES[b]} to beat ${MOVES[previousA]}.`,
            a,
            b,
            {
                round,
                aMove: MOVES[a] as string,
                bMove: MOVES[b] as string,
            },
        );
        step += 1;

        const result = outcome(a, b);
        yield snap(
            3,
            result === 0
                ? `Round ${round} is a tie.`
                : result === 1
                  ? `Round ${round}: A wins.`
                  : `Round ${round}: B wins.`,
            a,
            b,
            {
                round,
                result,
            },
        );
        step += 1;

        yield snap(
            4,
            `Empirical counts now A ${countA.join("/")} and B ${countB.join("/")}.`,
            a,
            b,
            {
                round,
                drift:
                    Math.abs((countA[0] ?? 0) - (countA[1] ?? 0)) +
                    Math.abs((countB[0] ?? 0) - (countB[1] ?? 0)),
            },
        );
        step += 1;
    }

    yield snap(
        5,
        `Repeat for a fixed number of rounds: ${rounds} completed, cycle period ${period || "not yet repeated"}.`,
        a,
        b,
    );
    step += 1;

    const deviation = countA.reduce((sum, count, i) => sum + Math.abs(count / rounds - 1 / 3), 0);
    yield snap(
        6,
        `Done: the best-response cycle never settles; A's frequencies deviate from one third by ${deviation.toFixed(3)} in total.`,
        a,
        b,
        { done: true, deviation },
        true,
    );
}

const module: AlgorithmModule = {
    id: "rock-paper-scissors-best-response",
    name: "Rock-Paper-Scissors Best Response",
    category: "game",
    complexity: { time: "O(rounds)", space: "O(rounds)" },
    defaultInput: { rounds: 11, startA: "rock", startB: "paper" },
    visualType: "array",
    run,
    pseudocode: [
        "encode rock, paper, scissors so that (m + 1) mod 3 beats m",
        "start both players on their initial moves",
        "each player plays the move that beats the opponent's last move",
        "score the round: win, lose, or tie",
        "update each player's empirical frequency",
        "repeat for a fixed number of rounds",
        "done: play keeps cycling; frequencies need not settle at one third",
    ],
    education: {
        intuition:
            "Always countering the last move is locally perfect and globally useless. If the opponent played rock, you play paper, so the opponent now plays scissors, so you play rock, and the three moves chase each other forever. A mixed strategy would randomize one third each, which is the only way to be unexploitable.",
        invariants: [
            "Both players always play a legal move and each round is scored exactly once.",
            "The pair of last moves repeats with period six on the default input.",
            "The empirical frequencies are counts divided by rounds, so they sum to one per player.",
        ],
        correctness:
            "Rock-paper-scissors has a unique Nash equilibrium in mixed strategies: each move with probability one third, giving expected payoff zero against anything. Pure best response to the opponent's last action is deterministic, so the joint state follows a deterministic map on nine states. That map has a cycle rather than a fixed point at the equilibrium, which is why the counts keep moving. The module computes the exact cycle length by recording states until one repeats.",
        complexityRationale:
            "Each round does constant work: two counters, one outcome, and three tally updates, for O(rounds) time. The history and state list are O(rounds) space. The cycle is found by linear scan over recorded states, still O(rounds) because the state space has at most nine distinct pairs.",
        uses: [
            "Teaching why greedy best response can cycle",
            "Motivating mixed strategies and regret minimization",
            "A tiny example of non-convergent game dynamics",
        ],
        references: [
            "von Neumann and Morgenstern, Theory of Games and Economic Behavior",
            "Fudenberg and Levine, The Theory of Learning in Games",
            "Nash, Equilibrium Points in N-Person Games, 1950",
        ],
        workedExample:
            "Starting from A rock and B paper: scissors/paper, scissors/rock, paper/rock, paper/scissors, rock/scissors, rock/paper, which repeats the start. The cycle has period six, and after eleven rounds A's counts are rock 3, paper 4, scissors 4 while B's are rock 4, paper 4, scissors 3.",
    },
};

export default module;
