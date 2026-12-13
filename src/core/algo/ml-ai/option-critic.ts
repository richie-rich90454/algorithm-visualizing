/**
 * option-critic.ts - Option-Critic Hierarchical Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The option-critic architecture learns temporal abstractions called options.
 * Each option owns an intra-option policy over primitive actions and a
 * termination function that decides when to stop it. At a state the critic
 * evaluates each option under its policy, mixes those values by the option
 * probabilities, and uses the resulting advantages to improve the policies.
 * Termination rises for options worth less than the state value and falls for
 * options worth more.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(O * A) per state for O options and A actions
 *   Space: O(S * O * A) for the Q-table, policies, and terminations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid holds each option's Q row and policy row plus its termination.
 *   - The last row shows the mixed state value.
 *   - Cells highlight as values, advantages, policies, and terminations update.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface OptionCriticInput {
    q?: number[][][];
    policy?: number[][][];
    beta?: number[][];
    optionProb?: number[][];
    state?: number;
    alpha?: number;
    alphaBeta?: number;
}

function clip01(value: number): number {
    return Math.min(1, Math.max(0, value));
}

interface Snapshot {
    q: number[][];
    policy: number[][];
    beta: number[];
    updatedPolicy: number[][];
    updatedBeta: number[];
    optionValue: number[];
    stateValue: number;
    advantage: number[][];
    revealValue: number;
    showStateValue: boolean;
    revealAdvantage: number;
    revealPolicy: number;
    revealNorm: number;
    revealTermination: number;
    revealClip: number;
}

function makeCells(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const options = snapshot.q.length;
    const actions = snapshot.q[0]?.length ?? 0;
    const cell = (row: number, col: number, label: string, value: number, state: EntityState, metadata: Record<string, number | string>): void => {
        entities.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, ...metadata },
        });
    };

    for (let option = 0; option < options; option += 1) {
        const qRow = option * 2;
        const policyRow = qRow + 1;
        for (let action = 0; action < actions; action += 1) {
            const qValue = snapshot.q[option]?.[action] ?? 0;
            const qState: EntityState = option < snapshot.revealValue ? "sorted" : "idle";
            cell(qRow, action, `Q${option}${action}=${qValue.toFixed(2)}`, qValue, qState, { kind: "q", option, action });

            const advantageIndex = option * actions + action;
            const advState: EntityState = advantageIndex < snapshot.revealAdvantage ? "comparing" : "idle";
            const adv = snapshot.advantage[option]?.[action] ?? 0;
            cell(qRow, action + 3, `A=${adv.toFixed(2)}`, adv, advState, { kind: "advantage", option, action });

            const normalized = option < snapshot.revealNorm;
            const pi = normalized ? (snapshot.updatedPolicy[option]?.[action] ?? 0) : (snapshot.policy[option]?.[action] ?? 0);
            const piState: EntityState = normalized ? "sorted" : option < snapshot.revealPolicy ? "active" : "idle";
            cell(policyRow, action, `pi=${pi.toFixed(3)}`, pi, piState, { kind: "policy", option, action });
        }

        const beta = option < snapshot.revealClip ? (snapshot.updatedBeta[option] ?? 0) : (snapshot.beta[option] ?? 0);
        const betaState: EntityState = option < snapshot.revealClip ? "sorted" : option < snapshot.revealTermination ? "highlight" : "idle";
        cell(qRow, 2, `beta=${beta.toFixed(3)}`, beta, betaState, { kind: "beta", option });

        const optionValue = snapshot.optionValue[option] ?? 0;
        cell(policyRow, 2, `V${option}=${optionValue.toFixed(3)}`, optionValue, option < snapshot.revealValue ? "visited" : "idle", { kind: "optionValue", option });
    }

    cell(options * 2, 0, `V=${snapshot.stateValue.toFixed(3)}`, snapshot.stateValue, snapshot.showStateValue ? "sorted" : "idle", { kind: "stateValue" });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OptionCriticInput | null) ?? {};
    const q: number[][][] = task.q ?? [
        [
            [1, 0.6],
            [0.5, 1.2],
        ],
        [
            [2, 0.5],
            [0.8, 1.6],
        ],
        [
            [1.5, 0.9],
            [1.1, 0.7],
        ],
    ];
    const policy: number[][][] = task.policy ?? [
        [
            [0.5, 0.5],
            [0.8, 0.2],
        ],
        [
            [0.7, 0.3],
            [0.4, 0.6],
        ],
        [
            [0.6, 0.4],
            [0.3, 0.7],
        ],
    ];
    const beta: number[][] = task.beta ?? [
        [0.1, 0.3],
        [0.2, 0.5],
        [0.4, 0.2],
    ];
    const optionProb: number[][] = task.optionProb ?? [
        [0.5, 0.5],
        [0.6, 0.4],
        [0.3, 0.7],
    ];
    const state = Math.min(q.length - 1, Math.max(0, Math.floor(typeof task.state === "number" ? task.state : 1)));
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.5;
    const alphaBeta = typeof task.alphaBeta === "number" ? task.alphaBeta : 0.2;

    const qState = q[state] ?? [];
    const policyState = policy[state] ?? [];
    const betaState = beta[state] ?? [];
    const optionCount = qState.length;

    const optionValue = qState.map((row, option) =>
        row.reduce((sum, value, action) => sum + value * (policyState[option]?.[action] ?? 0), 0),
    );
    const probSum = (optionProb[state] ?? []).reduce((sum, value) => sum + value, 0) || 1;
    const optionWeights = (optionProb[state] ?? []).map((value) => value / probSum);
    const stateValue = optionValue.reduce((sum, value, option) => sum + value * (optionWeights[option] ?? 0), 0);
    const advantage = qState.map((row, option) => row.map((value) => value - (optionValue[option] ?? 0)));
    const updatedPolicy = policyState.map((row, option) => {
        const raw = row.map((value, action) => value * Math.exp(alpha * (advantage[option]?.[action] ?? 0)));
        const total = raw.reduce((sum, value) => sum + value, 0) || 1;
        return raw.map((value) => value / total);
    });
    const terminationDelta = optionValue.map((value) => value - stateValue);
    const updatedBeta = betaState.map((value, option) =>
        clip01(value - alphaBeta * (terminationDelta[option] ?? 0) * (1 - value)),
    );

    let step = 0;
    let revealValue = 0;
    let showStateValue = false;
    let revealAdvantage = 0;
    let revealPolicy = 0;
    let revealNorm = 0;
    let revealTermination = 0;
    let revealClip = 0;

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        state,
        alpha,
        alphaBeta,
        optionWeights,
        optionValue,
        stateValue,
        advantage,
        terminationDelta,
        updatedPolicy,
        updatedBeta,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const snapshot: Snapshot = {
            q: qState,
            policy: policyState,
            beta: betaState,
            updatedPolicy,
            updatedBeta,
            optionValue,
            stateValue,
            advantage,
            revealValue,
            showStateValue,
            revealAdvantage,
            revealPolicy,
            revealNorm,
            revealTermination,
            revealClip,
        };
        return {
            stepNumber: step,
            entities: makeCells(snapshot),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(extra),
        };
    };

    yield frame(`Initialize ${optionCount} options at state ${state} with policies, terminations, and Q-values.`, 0);
    step += 1;

    for (let option = 0; option < optionCount; option += 1) {
        revealValue = option + 1;
        yield frame(`Option ${option} is worth ${(optionValue[option] ?? 0).toFixed(3)} under its current policy.`, 1);
        step += 1;
    }

    showStateValue = true;
    yield frame(`Mix the option values by their probabilities to get state value ${stateValue.toFixed(3)}.`, 2);
    step += 1;

    for (let option = 0; option < optionCount; option += 1) {
        for (let action = 0; action < (qState[option]?.length ?? 0); action += 1) {
            revealAdvantage += 1;
            yield frame(`Advantage of action ${action} inside option ${option} is ${(advantage[option]?.[action] ?? 0).toFixed(3)}.`, 3);
            step += 1;
        }
    }

    for (let option = 0; option < optionCount; option += 1) {
        for (let action = 0; action < (policyState[option]?.length ?? 0); action += 1) {
            revealPolicy += 1;
            yield frame(`Scale policy ${option} for action ${action} by exp of alpha times its advantage.`, 4);
            step += 1;
        }
    }

    for (let option = 0; option < optionCount; option += 1) {
        revealNorm = option + 1;
        yield frame(`Renormalize option ${option}'s policy to [${(updatedPolicy[option] ?? []).map((v) => v.toFixed(3)).join(", ")}].`, 5);
        step += 1;
    }

    for (let option = 0; option < optionCount; option += 1) {
        revealTermination = option + 1;
        yield frame(`Option ${option} differs from the state value by ${(terminationDelta[option] ?? 0).toFixed(3)}; move its termination.`, 6);
        step += 1;
    }

    for (let option = 0; option < optionCount; option += 1) {
        revealClip = option + 1;
        yield frame(`Clip option ${option}'s termination to ${(updatedBeta[option] ?? 0).toFixed(3)} in [0, 1].`, 7);
        step += 1;
    }

    yield frame(`Done: policies, terminations, and option values are all updated for one step.`, 8);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of choosing one primitive action at a time, an agent can commit to an option: a policy that runs for several steps and then decides whether to stop. The critic scores each option and the termination function learns to quit options that are worth less than the state and to keep options that are worth more. The intra-option policy then shifts probability toward actions with positive advantage.",
        invariants: [
            "Every option policy remains a probability distribution after normalization.",
            "Each termination probability stays inside the unit interval.",
            "The state value is the option-probability-weighted average of option values.",
        ],
        correctness:
            "For a fixed option, the policy-gradient direction is the advantage of an action over the option value, so the exponentiated update increases the probability of above-average actions before renormalization. The termination gradient is the option value minus the state value: when it is negative the option is worth less than continuing, so termination increases; when positive, termination decreases. Clipping preserves the valid range of a termination probability.",
        complexityRationale:
            "Evaluating O options with A actions each costs O(O A). The tables for S states, O options, and A actions occupy O(S O A) space.",
        uses: [
            "Hierarchical reinforcement learning with learned temporal abstractions",
            "Robot navigation with reusable skills",
            "Long-horizon control where primitive actions are too fine-grained",
        ],
        references: [
            "Bacon, Harb and Precup, The Option-Critic Architecture, AAAI 2017",
            "Sutton, Precup and Singh, Between MDPs and Semi-MDPs, 1999",
        ],
        workedExample:
            "With option values 1.55 and 1.28 and option probabilities 0.6 and 0.4, the state value is 1.442. The first option is better than the state, so its termination drops from 0.2 to about 0.183; the second option is worse, so its termination rises from 0.5 to about 0.516.",
    },
    id: "option-critic",
    name: "Option-Critic",
    category: "ml-ai",
    complexity: { time: "O(O * A)", space: "O(S * O * A)" },
    defaultInput: {
        q: [
            [
                [1, 0.6],
                [0.5, 1.2],
            ],
            [
                [2, 0.5],
                [0.8, 1.6],
            ],
            [
                [1.5, 0.9],
                [1.1, 0.7],
            ],
        ],
        policy: [
            [
                [0.5, 0.5],
                [0.8, 0.2],
            ],
            [
                [0.7, 0.3],
                [0.4, 0.6],
            ],
            [
                [0.6, 0.4],
                [0.3, 0.7],
            ],
        ],
        beta: [
            [0.1, 0.3],
            [0.2, 0.5],
            [0.4, 0.2],
        ],
        optionProb: [
            [0.5, 0.5],
            [0.6, 0.4],
            [0.3, 0.7],
        ],
        state: 1,
        alpha: 0.5,
        alphaBeta: 0.2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the option policies, terminations, and option values",
        "evaluate each option under its own policy",
        "mix the option values into the state value",
        "compute the advantage of each action inside its option",
        "increase the probability of actions with positive advantage",
        "renormalize each intra-option policy",
        "move termination where an option is worth less than the state",
        "clip the termination probabilities to the unit interval",
        "done: report updated policies, terminations, and option values",
    ],
};

export default module;
