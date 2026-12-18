/**
 * minority-game.ts - The Minority Game (El Farol)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A population of agents repeatedly chooses between two sides, and the agents
 * on the smaller side win. Each agent owns a few strategies, each a lookup
 * table from the recent history of outcomes to a choice. Every round an agent
 * plays the action of its currently best-scoring strategy, the attendance is
 * counted, and every strategy is rewarded if it predicted the minority and
 * penalized otherwise. This simple adaptive system is a standard model of
 * congestion, market fluctuations, and resource competition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * agents * strategies)
 *   Space: O(agents * strategies * 2^memory) for the tables and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per round shows the attendance, revealed as rounds progress.
 *   - The current round is highlighted and unbalanced rounds are marked.
 *   - The final frame reports the average attendance and volatility.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface MinorityRound {
    round: number;
    history: number;
    chosen: number[];
    actions: number[];
    attendance: number;
    minority: number;
}

export interface MinorityResult {
    strategies: number[][][];
    scores: number[][];
    rounds: MinorityRound[];
    volatility: number;
    meanAttendance: number;
}

/** Deterministic linear congruential generator used to seed the strategies. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state >>> 31;
    };
}

/** Run the minority game and return the strategy tables, scores, and round log. */
export function simulateMinorityGame(
    agents: number,
    strategiesPerAgent: number,
    memory: number,
    rounds: number,
    seed: number,
): MinorityResult {
    const agentCount = Math.max(3, Math.floor(agents));
    const strategyCount = Math.max(1, Math.floor(strategiesPerAgent));
    const memoryBits = Math.max(1, Math.floor(memory));
    const historySize = 2 ** memoryBits;
    const random = makeRandom(seed);

    const strategies: number[][][] = Array.from({ length: agentCount }, () =>
        Array.from({ length: strategyCount }, () =>
            Array.from({ length: historySize }, () => random()),
        ),
    );
    const scores: number[][] = Array.from({ length: agentCount }, () =>
        new Array<number>(strategyCount).fill(0),
    );

    let history = 0;
    const roundLog: MinorityRound[] = [];
    const attendances: number[] = [];

    for (let round = 0; round < Math.max(1, Math.floor(rounds)); round += 1) {
        const chosen: number[] = [];
        const actions: number[] = [];
        for (let agent = 0; agent < agentCount; agent += 1) {
            let best = 0;
            for (let strategy = 1; strategy < strategyCount; strategy += 1) {
                if ((scores[agent]?.[strategy] ?? 0) > (scores[agent]?.[best] ?? 0))
                    best = strategy;
            }
            chosen.push(best);
            actions.push(strategies[agent]?.[best]?.[history] ?? 0);
        }
        const attendance = actions.reduce((total, action) => total + action, 0);
        const minority = attendance * 2 <= agentCount ? 1 : 0;
        for (let agent = 0; agent < agentCount; agent += 1) {
            for (let strategy = 0; strategy < strategyCount; strategy += 1) {
                const predicted = strategies[agent]?.[strategy]?.[history] ?? 0;
                scores[agent]![strategy] =
                    (scores[agent]?.[strategy] ?? 0) + (predicted === minority ? 1 : -1);
            }
        }
        roundLog.push({ round, history, chosen, actions, attendance, minority });
        attendances.push(attendance);
        history = ((history << 1) | minority) & (historySize - 1);
    }

    const meanAttendance = attendances.reduce((a, b) => a + b, 0) / attendances.length;
    const variance =
        attendances.reduce((total, value) => total + (value - meanAttendance) ** 2, 0) /
        attendances.length;

    return {
        strategies,
        scores,
        rounds: roundLog,
        volatility: Math.sqrt(variance),
        meanAttendance,
    };
}

function makeBars(result: MinorityResult, revealed: number): VisualEntity[] {
    const half = result.rounds.length > 0 ? Number(result.rounds[0]?.actions.length ?? 0) / 2 : 0;
    return result.rounds.map((entry, index) => {
        const shown = index <= revealed;
        const state: EntityState = !shown
            ? "idle"
            : index === revealed
              ? "active"
              : Math.abs(entry.attendance - half) > half / 2
                ? "error"
                : "visited";
        return {
            id: `round-${index}`,
            type: "bar" as const,
            label: shown ? `${entry.attendance}` : "-",
            value: shown ? entry.attendance : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { round: index, minority: entry.minority },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            agents?: number;
            strategies?: number;
            memory?: number;
            rounds?: number;
            seed?: number;
        } | null) ?? {};
    const agents = Math.min(31, Math.max(3, Math.floor(Number(task.agents ?? 9)) || 9));
    const strategiesPerAgent = Math.min(
        6,
        Math.max(1, Math.floor(Number(task.strategies ?? 2)) || 2),
    );
    const memory = Math.min(6, Math.max(1, Math.floor(Number(task.memory ?? 3)) || 3));
    const rounds = Math.min(40, Math.max(1, Math.floor(Number(task.rounds ?? 12)) || 12));
    const seed = Math.floor(Number(task.seed ?? 12345)) || 12345;
    const result = simulateMinorityGame(agents, strategiesPerAgent, memory, rounds, seed);
    const base = {
        agents,
        strategies: strategiesPerAgent,
        memory,
        rounds,
        seed,
        volatility: result.volatility,
        meanAttendance: result.meanAttendance,
    };

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(result, -1),
        edges: [],
        description: `Create ${agents} agents with ${strategiesPerAgent} strategies each over ${2 ** memory} histories.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, round: -1, stage: "population" },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result, -1),
        edges: [],
        description:
            "Every strategy score starts at zero and the shared history starts at all zeros.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, round: -1, stage: "initialize", history: 0 },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(result, -1),
        edges: [],
        description: `Play ${result.rounds.length} round(s), one history-driven step each.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, round: 0, stage: "round" },
    };
    for (const entry of result.rounds) {
        const partial = {
            ...base,
            round: entry.round,
            attendance: entry.attendance,
            minority: entry.minority,
            history: entry.history,
            actions: entry.actions,
            chosen: entry.chosen,
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.round),
            edges: [],
            description: `Round ${entry.round} begins with history ${entry.history}; agents play their best strategies: ${entry.actions.filter((a) => a === 1).length} choose one and ${entry.actions.filter((a) => a === 0).length} choose zero.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...partial, stage: "actions" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.round),
            edges: [],
            description: `Attendance is ${entry.attendance}; the minority side is ${entry.minority}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...partial, stage: "attendance" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.round),
            edges: [],
            description: `Reward every strategy that predicted ${entry.minority} and penalize the others.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...partial, stage: "scores" },
        };
        yield {
            stepNumber: step++,
            entities: makeBars(result, entry.round),
            edges: [],
            description: `Shift outcome ${entry.minority} into the history.`,
            codeLineNumber: 6,
            layout: "array",
            meta: { ...partial, stage: "history" },
        };
    }

    yield {
        stepNumber: step,
        entities: makeBars(result, rounds - 1),
        edges: [],
        description: `Done: mean attendance ${result.meanAttendance.toFixed(3)} and volatility ${result.volatility.toFixed(3)} over ${rounds} rounds.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, round: rounds, stage: "done", done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Everyone wants the quiet bar, the uncrowded road, or the winning trade, so a crowd that all follows the same signal cancels itself out. Agents hedge by keeping several rules and trusting the ones that have been right lately. The population oscillates around the balanced point rather than settling, and the size of those swings is the volatility that the model is famous for.",
        invariants: [
            "Every strategy's score equals its wins minus its losses over the rounds it has seen.",
            "Attendance is the number of agents that chose side one in a round.",
            "The minority side is the one with at most half of the agents.",
            "History is the last memory outcomes packed into a binary number.",
        ],
        correctness:
            "Scores are updated by adding one when a strategy's prediction equals the minority and subtracting one otherwise, so after t rounds a score is exactly the count of correct predictions minus incorrect ones. The best strategy per agent is the argmax of those scores with ties broken toward the lower index, and attendance is the sum of the played actions. The tests replay the recorded history and minority sequence independently and recompute every final score by brute force.",
        complexityRationale:
            "Each round every agent scans its strategies to pick the best and then updates all of them, so one round costs O(agents times strategies). The strategy tables occupy agents times strategies times 2^memory entries, and the round log adds O(rounds times agents).",
        uses: [
            "Modeling congestion and resource competition",
            "Agent-based models of financial markets",
            "Studying emergence and volatility in adaptive populations",
        ],
        references: [
            "Challet and Zhang, Emergence of Cooperation and Organization in an Evolutionary Game, 1997",
            "Arthur, Inductive Reasoning and Bounded Rationality (the El Farol problem), 1994",
        ],
        workedExample:
            "With nine agents and a history of 000, suppose five choose side one. The minority is side zero, so strategies that predicted zero gain a point and strategies that predicted one lose a point. The history then shifts in the minority bit for the next round.",
    },
    id: "minority-game",
    name: "Minority Game",
    category: "game",
    complexity: {
        time: "O(rounds * agents * strategies)",
        space: "O(agents * strategies * 2^memory)",
    },
    defaultInput: { agents: 9, strategies: 2, memory: 3, rounds: 12, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "create N agents and give each S random strategies over M-bit histories",
        "set every strategy score to zero and the history to all zeros",
        "for each round",
        "each agent plays the action of its highest-scoring strategy",
        "count attendance and determine the minority action",
        "reward strategies that chose the minority and penalize the rest",
        "shift the new outcome into the history",
        "done: report attendance statistics and final scores",
    ],
};

export default module;
