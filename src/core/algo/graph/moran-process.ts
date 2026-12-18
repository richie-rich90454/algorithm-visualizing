/**
 * moran-process.ts - Moran Birth-Death Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A finite population of N individuals carries two types: mutants with
 * relative fitness r and residents with fitness 1. Each step chooses a parent
 * with probability proportional to fitness, chooses an individual to die
 * uniformly, and lets the dying slot copy the parent. The mutant count is a
 * birth-death chain on 0..N that absorbs at all-resident or all-mutant. For a
 * well-mixed population the fixation probability starting from i mutants is
 * (1 - r^-i) / (1 - r^-N), which reduces to i/N when r = 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * N) for T simulated steps over N individuals
 *   Space: O(N) for the type array and selection weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Mutants are BLUE (active), residents are gray (unvisited).
 *   - The reproducing parent is YELLOW (comparing) and the dying individual
 *     is PURPLE (pivot).
 *   - meta reports the mutant count, the outcome, and the exact fixation
 *     probability.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface MoranInput {
    population?: number;
    fitness?: number;
    mutants?: number;
    seed?: number;
    maxSteps?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function fixationProbability(mutants: number, population: number, fitness: number): number {
    if (mutants <= 0) return 0;
    if (mutants >= population) return 1;
    if (Math.abs(fitness - 1) < 1e-12) return mutants / population;
    return (1 - fitness ** -mutants) / (1 - fitness ** -population);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MoranInput | null) ?? {};
    const population = Math.max(3, Math.min(12, Math.floor(Number(task.population ?? 6)) || 6));
    const fitness = Math.max(0.05, Math.min(10, Number(task.fitness ?? 2) || 2));
    const initial = Math.max(
        1,
        Math.min(population - 1, Math.floor(Number(task.mutants ?? 1)) || 1),
    );
    const seed = Math.floor(Number(task.seed ?? 5)) || 5;
    const maxSteps = Math.max(1, Math.min(400, Math.floor(Number(task.maxSteps ?? 150)) || 150));
    const rng = makeRng(seed);
    const labels = Array.from({ length: population }, (_, i) => String.fromCharCode(65 + i));
    const nodes = makeGraphNodes(labels);
    const isMutant = Array.from({ length: population }, (_, i) => i < initial);
    const exact = fixationProbability(initial, population, fitness);

    let mutants = initial;
    let step = 0;
    const frame = (
        description: string,
        line: number,
        parent: number | null,
        dying: number | null,
    ): VisualFrame => {
        const entities = nodes.map((node, i) => {
            let state: EntityState = isMutant[i] ? "active" : "unvisited";
            if (parent === i) state = "comparing";
            else if (dying === i) state = "pivot";
            else if (line === 5) state = isMutant[i] ? "sorted" : "idle";
            return { ...node, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                mutants,
                residents: population - mutants,
                fixationProbability: exact,
                absorbed: mutants === 0 || mutants === population,
                outcome:
                    mutants === population ? "mutant" : mutants === 0 ? "resident" : "unfinished",
            },
        };
    };

    yield frame(
        `Start with ${initial} mutant(s) of fitness ${fitness} and ${population - initial} resident(s) of fitness 1.`,
        0,
        null,
        null,
    );
    step += 1;

    yield frame(
        `Repeat birth-death steps until fixation or extinction (at most ${maxSteps}).`,
        1,
        null,
        null,
    );
    step += 1;

    let taken = 0;
    while (mutants > 0 && mutants < population && taken < maxSteps) {
        taken += 1;
        const weights = isMutant.map((mutant) => (mutant ? fitness : 1));
        const total = weights.reduce((sum, weight) => sum + weight, 0);
        let draw = rng() * total;
        let parent = population - 1;
        for (let i = 0; i < population; i += 1) {
            draw -= weights[i] as number;
            if (draw <= 0) {
                parent = i;
                break;
            }
        }
        const dying = Math.floor(rng() * population);
        yield frame(
            `Choose parent ${labels[parent]} with probability ${((weights[parent] as number) / total).toFixed(3)}.`,
            2,
            parent,
            null,
        );
        step += 1;

        yield frame(`Choose ${labels[dying]} to die uniformly at random.`, 3, parent, dying);
        step += 1;

        const before = mutants;
        if (isMutant[parent] && !isMutant[dying]) {
            isMutant[dying] = true;
            mutants += 1;
        } else if (!isMutant[parent] && isMutant[dying]) {
            isMutant[dying] = false;
            mutants -= 1;
        }
        yield frame(
            parent === dying
                ? `${labels[dying]} copies itself, so the counts do not change.`
                : `${labels[dying]} copies ${labels[parent]}: mutants ${before} -> ${mutants}.`,
            4,
            parent,
            dying,
        );
        step += 1;
    }

    yield frame(
        mutants === population
            ? `Done: mutants fixed after ${taken} step(s); exact fixation probability ${exact.toFixed(6)}.`
            : mutants === 0
              ? `Done: mutants went extinct after ${taken} step(s); exact fixation probability was ${exact.toFixed(6)}.`
              : `Stopped after ${taken} step(s) with ${mutants} mutant(s); exact fixation probability ${exact.toFixed(6)}.`,
        5,
        null,
        null,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Reproduction and death happen one individual at a time, so the mutant count moves by at most one per step. Fitness tilts the parent lottery toward mutants, while death ignores type. A single mutant has a real chance of taking over even when it is fitter, and a large mutant advantage makes that chance approach one minus a small exponential correction.",
        invariants: [
            "The mutant count changes by at most one per step.",
            "The population size N is constant.",
            "The process stops only at 0 or N mutants, unless the step cap is reached.",
        ],
        correctness:
            "The transition probabilities are p_i = [i r / (i r + N - i)] * (N - i)/N and q_i = [(N - i) / (i r + N - i)] * i/N. The ratio q_i / p_i equals 1/r at every interior state, so the standard birth-death formula gives h_i = (1 - r^-i) / (1 - r^-N). Both boundaries are absorbing, and since p_i and q_i are positive for every interior i, absorption happens with probability one in the uncapped process.",
        complexityRationale:
            "Each step scans the N individuals to build selection weights and draws two random numbers, so T steps cost O(T * N). The type array, weight array, and node entities each use O(N) space.",
        uses: [
            "Modeling invasion and fixation of beneficial traits",
            "Studying how population structure changes the fate of cooperators",
            "Teaching absorbing Markov chains and martingale arguments",
        ],
        references: [
            "Moran, Random processes in genetics, 1958",
            "Nowak, Evolutionary Dynamics, 2006",
            "Ewens, Mathematical Population Genetics, 2004",
        ],
        workedExample:
            "With N = 6, r = 2, and one mutant, the exact fixation probability is (1 - 2^-1) / (1 - 2^-6) = 0.5 / 0.984375 about 0.508. Neutral mutants with r = 1 would fix with probability 1/6 about 0.167, so the twofold advantage nearly doubles the chance from a single seed to a coin flip.",
    },
    id: "moran-process",
    name: "Moran Process",
    category: "graph",
    complexity: { time: "O(T * N)", space: "O(N)" },
    defaultInput: { population: 6, fitness: 2, mutants: 1, seed: 5, maxSteps: 150 },
    visualType: "graph",
    run,
    pseudocode: [
        "start with i mutants and N - i residents",
        "repeat until the population is all mutant or all resident",
        "choose a parent with probability proportional to fitness",
        "choose an individual to die uniformly at random",
        "the dying individual copies the parent's type",
        "done: report the fixation outcome and the exact fixation probability",
    ],
};

export default module;
