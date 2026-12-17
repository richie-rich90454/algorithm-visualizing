/**
 * gillespie-algorithm.ts - Gillespie Stochastic Simulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gillespie algorithm, also called the stochastic simulation algorithm,
 * draws exact trajectories of a well-mixed chemical or population system.
 * From the current state it computes each reaction's propensity, draws an
 * exponential waiting time with the total propensity as rate, and picks the
 * reaction that fires in proportion to its propensity. Repeating this gives
 * one sample path of the underlying continuous-time Markov chain, with no
 * time-discretization error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * reactions)
 *   Space: O(species + reactions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per species shows its current count.
 *   - The species changed by the event are yellow; others are green.
 *   - The final frame reports the elapsed time and final counts.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface Reaction {
    name: string;
    rate: number;
    reactants: number[];
    change: number[];
}

export interface GillespieInput {
    initial?: number[];
    reactions?: Reaction[];
    steps?: number;
    seed?: number;
}

export interface EventDraw {
    propensities: number[];
    total: number;
    tau: number;
    index: number;
}

function makeUniform(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
}

/** Propensity of every reaction: rate times the product of reactant counts. */
export function propensities(state: number[], reactions: Reaction[]): number[] {
    return reactions.map((reaction) => {
        let product = reaction.rate;
        for (const species of reaction.reactants) {
            product *= Math.max(0, state[species] ?? 0);
        }
        return Math.max(0, product);
    });
}

/** Draw one waiting time and one reaction from two uniform variates. */
export function sampleEvent(
    state: number[],
    reactions: Reaction[],
    u1: number,
    u2: number,
): EventDraw {
    const a = propensities(state, reactions);
    const total = a.reduce((sum, value) => sum + value, 0);
    if (total <= 0) {
        return { propensities: a, total: 0, tau: Infinity, index: -1 };
    }
    const tau = -Math.log(Math.min(1 - 1e-12, Math.max(1e-12, u1))) / total;
    const target = Math.min(1 - 1e-12, Math.max(0, u2)) * total;
    let cumulative = 0;
    let index = a.findIndex((value) => value > 0);
    for (let j = 0; j < a.length; j += 1) {
        cumulative += a[j] ?? 0;
        if (target <= cumulative && (a[j] ?? 0) > 0) {
            index = j;
            break;
        }
    }
    return { propensities: a, total, tau, index };
}

function makeBars(state: number[], changed: number[], done: boolean): VisualEntity[] {
    return state.map((value, index) => {
        let stateLabel: EntityState = "sorted";
        if (changed.includes(index)) stateLabel = "comparing";
        if (done) stateLabel = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `s${index}: ${value}`,
            value,
            state: stateLabel,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, count: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GillespieInput | null) ?? {};
    const initial: number[] =
        Array.isArray(task.initial) && task.initial.length > 0 ? [...task.initial] : [95, 5, 0];
    const reactions: Reaction[] =
        Array.isArray(task.reactions) && task.reactions.length > 0
            ? task.reactions
            : [
                  { name: "infect", rate: 0.05, reactants: [0, 1], change: [-1, 1, 0] },
                  { name: "recover", rate: 0.2, reactants: [1], change: [0, -1, 1] },
              ];
    const steps = Math.max(1, Math.min(200, Math.floor(task.steps ?? 20)));
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : 12345;
    const uniform = makeUniform(seed);
    let state = [...initial];
    let time = 0;

    let step = 0;
    const emit = (
        changed: number[],
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | number[] | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(state, changed, codeLineNumber === 7),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            time,
            state: [...state],
            species: state.length,
            ...extra,
        },
    });

    yield emit(
        [],
        `Gillespie simulation with ${reactions.length} reactions over ${state.length} species.`,
        0,
        { reaction: -1, reactionName: "none" },
    );

    for (let s = 0; s < steps; s += 1) {
        const a = propensities(state, reactions);
        yield emit([], `Step ${s}: propensities [${a.map((v) => v.toFixed(4)).join(", ")}].`, 1, {
            reaction: -1,
            reactionName: "none",
            propensities: a,
        });
        const total = a.reduce((sum, value) => sum + value, 0);
        yield emit([], `Total propensity ${total.toFixed(4)}.`, 1, {
            reaction: -1,
            reactionName: "none",
            propensities: a,
            total,
        });
        if (total <= 0) {
            break;
        }
        const u1 = uniform();
        const tau = -Math.log(u1) / total;
        yield emit([], `Draw u1 = ${u1.toFixed(5)}: waiting time ${tau.toFixed(5)}.`, 2, {
            reaction: -1,
            reactionName: "none",
            propensities: a,
            total,
            tau,
        });
        const u2 = uniform();
        const target = u2 * total;
        let cumulative = 0;
        let index = reactions.findIndex((_, j) => (a[j] ?? 0) > 0);
        for (let j = 0; j < a.length; j += 1) {
            cumulative += a[j] ?? 0;
            if (target <= cumulative && (a[j] ?? 0) > 0) {
                index = j;
                break;
            }
        }
        yield emit(
            [],
            `Draw u2 = ${u2.toFixed(5)}: target ${target.toFixed(4)} selects ${reactions[index]?.name ?? "none"}.`,
            2,
            {
                reaction: index,
                reactionName: reactions[index]?.name ?? "none",
                propensities: a,
                total,
                tau,
            },
        );
        const change = reactions[index]?.change ?? [];
        time += tau;
        state = state.map((value, i) => Math.max(0, value + (change[i] ?? 0)));
        const changed = change.reduce<number[]>(
            (acc, value, i) => (value !== 0 ? [...acc, i] : acc),
            [],
        );
        yield emit(
            changed,
            `Apply ${reactions[index]?.name ?? "none"} at time ${time.toFixed(4)}: [${state.join(", ")}].`,
            3,
            {
                reaction: index,
                reactionName: reactions[index]?.name ?? "none",
                propensities: a,
                total,
                tau,
            },
        );
        yield emit(changed, `Record event ${s} at time ${time.toFixed(4)}.`, 3, {
            reaction: index,
            reactionName: reactions[index]?.name ?? "none",
            propensities: a,
            total,
            tau,
        });
    }

    yield emit(
        [],
        `Done: ${state.reduce((sum, value) => sum + value, 0)} individuals after time ${time.toFixed(4)}.`,
        4,
        { reaction: -1, reactionName: "none", done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Molecules collide at random, so a chemical system is a jump process, not a smooth differential equation. Gillespie's insight is that the next event is fully determined by the current counts: each reaction has a rate proportional to how many reactant combinations exist, the wait is exponential with the total rate, and the winning reaction is chosen in proportion to its share. Simulating those two draws exactly samples the true process.",
        invariants: [
            "The waiting time is exponential with rate equal to the total propensity.",
            "The probability that reaction j fires is its propensity divided by the total.",
            "The state changes only by the chosen reaction's stoichiometry.",
            "Counts never become negative because a reaction needs its reactants present.",
        ],
        correctness:
            "For a Markov jump process the probability of firing reaction j in a short interval dt is a_j dt plus smaller terms, and of no event is one minus a0 dt. The exponential waiting time has exactly that survival probability, and the categorical draw has exactly those jump probabilities. Combining them reproduces the master equation's transition rates, so each simulated path is distributed as the true process. Inverse transform sampling of the exponential uses minus log of a uniform, which is exact for a uniform on the open unit interval.",
        complexityRationale:
            "Every event recomputes all reaction propensities, each a short product over its reactants, and performs a linear scan to select the reaction. With R reactions and S events the cost is O(SR). The state vector and reaction table are the only storage.",
        uses: [
            "Chemical kinetics and systems biology",
            "Epidemic simulation such as SIR models",
            "Population genetics and queueing networks",
        ],
        references: [
            "Gillespie, A general method for numerically simulating the stochastic time evolution of coupled chemical reactions, Journal of Computational Physics 1976",
            "Wilkinson, Stochastic modeling for Systems Biology, Chapter 5",
        ],
        workedExample:
            "With state (10, 5), an infection propensity of 0.05 times 10 times 5 equals 2.5 and a recovery propensity of 0.2 times 5 equals 1, for a total of 3.5. A uniform 0.5 gives a waiting time of minus log 0.5 divided by 3.5, about 0.198, and a second uniform 0.8 targets 2.8, which selects recovery because the infection cumulative is only 2.5.",
    },
    id: "gillespie-algorithm",
    name: "Gillespie Algorithm",
    category: "statistics-probability",
    complexity: { time: "O(steps * reactions)", space: "O(species + reactions)" },
    defaultInput: {
        initial: [95, 5, 0],
        reactions: [
            { name: "infect", rate: 0.05, reactants: [0, 1], change: [-1, 1, 0] },
            { name: "recover", rate: 0.2, reactants: [1], change: [0, -1, 1] },
        ],
        steps: 20,
        seed: 12345,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the initial counts, reaction table, step limit, and seed",
        "for each step: compute each reaction propensity and sum them into the total rate",
        "draw two uniforms; set the waiting time from the first and select the reaction from the second",
        "advance the clock, apply the stoichiometry, and record the time, state, and reaction",
        "done: report the elapsed time and final counts",
    ],
};

export default module;
