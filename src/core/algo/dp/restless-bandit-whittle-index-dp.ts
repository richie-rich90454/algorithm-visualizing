/**
 * restless-bandit-whittle-index-dp.ts - Whittle indices for a two-state
 * restless bandit arm.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a restless bandit every arm keeps changing even when it is not played.
 * Whittle's idea is to charge a subsidy lambda for leaving an arm passive and
 * ask when the arm is indifferent between being active and passive:
 *
 *   gain(s, active,  lambda) = max average reward over policies with s active
 *   gain(s, passive, lambda) = max average reward over policies with s passive
 *   index(s) = the lambda where the two gains are equal
 *
 * The average reward of a fixed policy comes from its stationary distribution
 * mu and per-state rewards r:
 *
 *   mu P = mu,  sum(mu) = 1,  rho = sum(mu[s] * r[s])
 *
 * A larger index means the state deserves to be played sooner. The indices
 * order the states: play the arm whose current state has the larger index.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states * iterations) policy evaluations, each O(states)
 *   Space: O(iterations) for the search history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Columns 1..12 track the search for state 0, columns 13..24 for state 1.
 *   - Rows are the iteration, lambda, active gain, passive gain, advantage,
 *     lower bound, and upper bound.
 *   - The tested lambda is YELLOW (comparing), the final bracket is GREEN
 *     (sorted), and a discarded half turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For an indexable arm the advantage decreases with lambda because a
 *     larger subsidy favors the passive action.
 *   - Indexability holds when the passive set grows monotonically with lambda;
 *     the test checks this on a grid for the default arm.
 *   - Ties between policies are broken by the lower action index, so the
 *     output is deterministic.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Model {
    active: number[][];
    passive: number[][];
}

const DEFAULT_MODEL: Model = {
    active: [
        [0.2, 0.8],
        [0.6, 0.4],
    ],
    passive: [
        [0.8, 0.2],
        [0.3, 0.7],
    ],
};

const ITERATIONS = 12;
const LOW = -5;
const HIGH = 5;

function normalizeModel(raw: unknown): Model {
    const record = (raw as { active?: unknown; passive?: unknown } | null) ?? {};
    const read = (value: unknown, fallback: number[][]): number[][] =>
        [0, 1].map((s) => {
            const source = Array.isArray(value) && Array.isArray(value[s]) ? (value[s] as unknown[]) : fallback[s]!;
            const first = Math.max(0, Math.min(1, Number(source[0]) || 0));
            const second = Math.max(0, Math.min(1, Number(source[1]) || 0));
            const total = first + second;
            return total > 0 ? [first / total, second / total] : [0.5, 0.5];
        });
    return { active: read(record.active, DEFAULT_MODEL.active), passive: read(record.passive, DEFAULT_MODEL.passive) };
}

/** Stationary distribution of a two-state chain with positive transitions. */
function stationary(transition: number[][]): [number, number] {
    const up = transition[0]?.[1] ?? 0;
    const down = transition[1]?.[0] ?? 0;
    const total = up + down;
    if (total <= 0) return [0.5, 0.5];
    return [down / total, up / total];
}

/** Average reward of a fixed action in each state. */
function averageReward(model: Model, lambda: number, actions: [number, number]): number {
    const transition: number[][] = [0, 1].map((s) =>
        (actions[s] === 1 ? model.active[s] : model.passive[s]) ?? [0.5, 0.5],
    );
    const reward = [0, 1].map((s) => (actions[s] === 1 ? s : 0) + (actions[s] === 0 ? lambda : 0));
    const [mu0, mu1] = stationary(transition);
    return mu0 * (reward[0] ?? 0) + mu1 * (reward[1] ?? 0);
}

/** Best average reward when state s is forced to the given action. */
function bestGain(model: Model, lambda: number, s: number, action: number): number {
    let best = Number.NEGATIVE_INFINITY;
    for (let other = 0; other <= 1; other += 1) {
        const actions: [number, number] = [0, 0];
        actions[s] = action;
        actions[1 - s] = other;
        best = Math.max(best, averageReward(model, lambda, actions));
    }
    return best;
}

function advantage(model: Model, lambda: number, s: number): number {
    return bestGain(model, lambda, s, 1) - bestGain(model, lambda, s, 0);
}

function makeCells(rows: Array<Array<string>>, states: Map<string, EntityState>): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value,
                value,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The Whittle index generator.
 *
 * @param input `{ active, passive }` - two-state transition tables.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const model = normalizeModel(input);
    const columns = ITERATIONS * 2;
    const rows: Array<Array<string>> = [
        Array.from({ length: columns }, (_v, k) => (k < ITERATIONS ? `0.${k + 1}` : `1.${k - ITERATIONS + 1}`)),
        new Array<string>(columns).fill("·"),
        new Array<string>(columns).fill("·"),
        new Array<string>(columns).fill("·"),
        new Array<string>(columns).fill("·"),
        new Array<string>(columns).fill("·"),
        new Array<string>(columns).fill("·"),
    ];
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { active: model.active, passive: model.passive, ...meta },
    });

    yield frame(
        0,
        new Map(),
        `Two-state restless arm: active rows ${JSON.stringify(model.active)} and passive rows ${JSON.stringify(model.passive)}.`,
    );

    const indices: number[] = [];
    for (let s = 0; s < 2; s += 1) {
        let low = LOW;
        let high = HIGH;
        for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
            const column = s * ITERATIONS + iteration;
            const lambda = (low + high) / 2;
            const activeGain = bestGain(model, lambda, s, 1);
            const passiveGain = bestGain(model, lambda, s, 0);
            const delta = activeGain - passiveGain;

            rows[1]![column] = lambda.toFixed(3);
            yield frame(
                4,
                new Map([[`1,${column}`, "comparing"]]),
                `State ${s}, iteration ${iteration + 1}: test the midpoint lambda = ${lambda.toFixed(3)}.`,
                { state: s, iteration: iteration + 1, lambda },
            );

            rows[2]![column] = activeGain.toFixed(3);
            yield frame(
                1,
                new Map([[`2,${column}`, "comparing"]]),
                `Best policy with state ${s} active earns ${activeGain.toFixed(3)} per step.`,
                { state: s, lambda, activeGain },
            );

            rows[3]![column] = passiveGain.toFixed(3);
            yield frame(
                2,
                new Map([[`3,${column}`, "comparing"]]),
                `Best policy with state ${s} passive earns ${passiveGain.toFixed(3)} per step.`,
                { state: s, lambda, passiveGain },
            );

            rows[4]![column] = delta.toFixed(3);
            yield frame(
                3,
                new Map([[`4,${column}`, Math.abs(delta) < 1e-6 ? "sorted" : "comparing"]]),
                `Advantage of active over passive in state ${s}: ${delta.toFixed(3)}.`,
                { state: s, lambda, advantage: delta },
            );

            if (delta > 0) low = lambda;
            else high = lambda;
            rows[5]![column] = low.toFixed(3);
            rows[6]![column] = high.toFixed(3);
            yield frame(
                5,
                new Map([
                    [`5,${column}`, "sorted"],
                    [`6,${column}`, "sorted"],
                    [`4,${column}`, delta > 0 ? "error" : "highlight"],
                ]),
                delta > 0
                    ? `Advantage is positive, so the index is above ${lambda.toFixed(3)}; raise the lower bound.`
                    : `Advantage is not positive, so the index is at most ${lambda.toFixed(3)}; lower the upper bound.`,
                { state: s, low, high },
            );
        }
        indices[s] = (low + high) / 2;
        yield frame(
            6,
            new Map(Array.from({ length: ITERATIONS }, (_v, k) => [`1,${s * ITERATIONS + k}`, "sorted"] as [string, EntityState])),
            `State ${s} index settles in [${low.toFixed(3)}, ${high.toFixed(3)}], midpoint ${indices[s]!.toFixed(3)}.`,
            { state: s, index: indices[s] ?? 0 },
        );
    }

    yield frame(
        7,
        new Map(ROWS_FINAL.map((r) => [`${r},${0}`, "sorted"] as [string, EntityState])),
        `Done: index(0) = ${indices[0]!.toFixed(3)} and index(1) = ${indices[1]!.toFixed(3)}; play state ${indices[1]! >= indices[0]! ? 1 : 0} first.`,
        { indices: [...indices], order: indices[1]! >= indices[0]! ? [1, 0] : [0, 1] },
    );
}

const ROWS_FINAL = [1, 2, 3, 4, 5, 6];

/** The restless bandit module, registered with the engine. */
const module: AlgorithmModule = {
    id: "restless-bandit-whittle-index-dp",
    name: "Whittle Index (Restless Bandit)",
    category: "dynamic-programming",
    complexity: { time: "O(states² · iterations)", space: "O(iterations)" },
    defaultInput: DEFAULT_MODEL,
    visualType: "grid",
    run,
    pseudocode: [
        "set up the two-state arm: active and passive transition tables",
        "for a subsidy lambda, enumerate the four policies and keep the largest average reward with s active",
        "do the same with s passive; the average reward is mu . r for the stationary mu",
        "advantage(s) <- best gain with s active - best gain with s passive",
        "binary search lambda for each state while the advantage changes sign",
        "if advantage is positive, raise the lower bound; otherwise lower the upper bound",
        "index(s) <- midpoint of the final bracket",
        "done: report both indices; a larger index means that state should be played sooner",
    ],
    education: {
        intuition:
            "Restless arms keep moving when left alone, so the Gittins index no longer applies. Whittle instead imagines paying a subsidy for resting an arm and asks, for each state, at what subsidy the arm is equally happy to be played or rested. That break-even subsidy is the state's index, and a scheduler plays the arm whose current state has the largest index.",
        invariants: [
            "The advantage of active over passive decreases as the passive subsidy grows.",
            "At lambda below the index, active is at least as good; above it, passive is.",
            "The stationary distribution sums to one and is independent of the starting state.",
        ],
        correctness:
            "For a fixed lambda the subsidy problem is a finite average-reward MDP, and comparing the best policy with state s active against the best with state s passive decides which action is better. The crossing of those two gain functions is exactly the subsidy at which the decision maker is indifferent. Because the gap is monotone in lambda, bisection converges to the crossing, and indexability guarantees that the passive set is a threshold in the index.",
        complexityRationale:
            "Each policy evaluation solves a two-state balance equation in constant time, and four policies are compared. With a fixed number of bisection steps the running time is constant per state, which the module reports as O(states^2 * iterations). The history table is O(iterations).",
        uses: [
            "Scheduling jobs whose state changes whether or not they run",
            "Channel selection when idle channels still change quality",
            "Crawler or sensor target selection with state-dependent freshness",
        ],
        references: [
            "Whittle, P., 'Restless bandits: activity allocation in a changing world', Journal of Applied Probability, 1988",
            "Gittins, J., Glazebrook, K., and Weber, R., Multi-armed Bandit Allocation Indices, Wiley, 2011",
            "Liu, K. and Zhao, Q., 'Indexability of restless bandit problems and optimality of Whittle index for dynamic multichannel access', IEEE Transactions on Information Theory, 2010",
        ],
        workedExample:
            "Suppose state 1 pays 1 when played while state 0 pays 0, and resting pays a subsidy lambda. At a very negative subsidy nobody rests, so both policies play. As lambda rises, state 0 becomes worth resting first because playing it earns nothing; state 1 keeps being played until the subsidy exceeds its larger payoff from staying good. The two crossings are the two indices.",
    },
};

export default module;
