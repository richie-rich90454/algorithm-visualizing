/**
 * parrondos-paradox.ts - Parrondo's Paradox
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two losing games can become a winning game when mixed. Game A is a
 * biased coin flip. Game B switches its win probability depending on whether
 * the capital is a multiple of three, which creates a ratchet: when capital is
 * low the odds are bad, but the residue pattern after a win pushes the player
 * back into the favorable residue. Alternating A and B shuffles the residues
 * enough that the favorable state dominates, so the combination drifts upward
 * even though each game alone drifts down.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds)
 *   Space: O(1) for the three capitals
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Three bars show the capital of game A, game B, and the mixture.
 *   - Bar height is the absolute capital and the label carries the sign.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface ParrondoInput {
    rounds?: number;
    epsilon?: number;
    block?: number;
    seed?: number;
}

function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function residue(capital: number): number {
    return ((capital % 3) + 3) % 3;
}

function makeBars(a: number, b: number, ab: number): VisualEntity[] {
    const entries = [
        { id: "A", value: a, state: "idle" as const },
        { id: "B", value: b, state: "idle" as const },
        { id: "AB", value: ab, state: "sorted" as const },
    ];
    return entries.map((entry, index) => ({
        id: `bar-${entry.id}`,
        type: "bar",
        label: `${entry.id}: ${entry.value}`,
        value: entry.value,
        state: entry.value >= 0 ? entry.state : "error",
        x: index * 1.5,
        y: 0,
        width: 1,
        height: Math.abs(entry.value),
        metadata: { capital: entry.value, strategy: entry.id, sign: entry.value >= 0 ? 1 : -1 },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ParrondoInput | null) ?? {};
    const rounds = Math.max(100, Math.min(200000, Math.floor(Number(task.rounds ?? 60000)) || 60000));
    const epsilon = Math.max(0, Math.min(0.05, Number(task.epsilon ?? 0.005) || 0.005));
    const block = Math.max(10, Math.min(rounds, Math.floor(Number(task.block ?? 6000)) || 6000));
    const rng = { s: Math.max(1, Math.floor(Number(task.seed ?? 2024)) || 2024) >>> 0 };
    const pA = 0.5 - epsilon;
    const p1 = 0.1 - epsilon;
    const p2 = 0.75 - epsilon;
    let capA = 0;
    let capB = 0;
    let capAB = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(capA, capB, capAB),
        edges: [],
        description: `Set pA = ${pA.toFixed(3)}, p1 = ${p1.toFixed(3)} for residue zero, and p2 = ${p2.toFixed(3)} otherwise; all three capitals start at zero.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { round: 0, pA, p1, p2, capitalA: 0, capitalB: 0, capitalAB: 0, driftA: 0, driftB: 0, driftAB: 0 },
    };
    step += 1;

    let round = 0;
    let lastDraws = [0, 0, 0];
    while (round < rounds) {
        const before = { a: capA, b: capB, ab: capAB };
        const showBlock = Math.floor(round / block) < 3;
        if (showBlock) {
            yield {
                stepNumber: step,
                entities: makeBars(before.a, before.b, before.ab),
                edges: [],
                description: `Round ${round + 1}: before the block the capitals are A ${before.a}, B ${before.b}, AB ${before.ab}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { round, capitalA: before.a, capitalB: before.b, capitalAB: before.ab, driftA: before.a / Math.max(1, round), driftB: before.b / Math.max(1, round), driftAB: before.ab / Math.max(1, round) },
            };
            step += 1;
        }
        const end = Math.min(rounds, round + block);
        for (; round < end; round += 1) {
            const drawA = nextUniform(rng);
            const drawB = nextUniform(rng);
            const drawMix = nextUniform(rng);
            const drawAB = nextUniform(rng);
            lastDraws = [drawA, drawB, drawMix, drawAB];
            capA += drawA < pA ? 1 : -1;
            capB += drawB < (residue(capB) === 0 ? p1 : p2) ? 1 : -1;
            const mixed = drawMix < 0.5 ? pA : residue(capAB) === 0 ? p1 : p2;
            capAB += drawAB < mixed ? 1 : -1;
        }
        if (showBlock) {
            yield {
                stepNumber: step,
                entities: makeBars(capA, capB, capAB),
                edges: [],
                description: `Last draws: ${lastDraws.map((d) => d.toFixed(3)).join(", ")}; one uniform per strategy decides each round.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { round, draws: [...lastDraws], capitalA: capA, capitalB: capB, capitalAB: capAB },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeBars(capA, capB, capAB),
                edges: [],
                description: `After ${round} rounds: A ${capA}, B ${capB}, AB ${capAB}; each win moves a capital up by one and each loss moves it down by one.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { round, capitalA: capA, capitalB: capB, capitalAB: capAB, driftA: capA / round, driftB: capB / round, driftAB: capAB / round },
            };
            step += 1;
        }
        yield {
            stepNumber: step,
            entities: makeBars(capA, capB, capAB),
            edges: [],
            description: `Record at round ${round}: A ${capA}, B ${capB}, AB ${capAB}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { round, capitalA: capA, capitalB: capB, capitalAB: capAB, driftA: capA / round, driftB: capB / round, driftAB: capAB / round },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(capA, capB, capAB),
        edges: [],
        description: `Done after ${rounds} rounds: drift A ${(capA / rounds).toFixed(4)}, B ${(capB / rounds).toFixed(4)}, AB ${(capAB / rounds).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            round: rounds,
            capitalA: capA,
            capitalB: capB,
            capitalAB: capAB,
            driftA: capA / rounds,
            driftB: capB / rounds,
            driftAB: capAB / rounds,
            pA,
            p1,
            p2,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine two coins that each lose money on average. Mixing them can still win because the second coin's odds depend on the residue of your capital modulo three, and the first coin shifts that residue. The mixture acts like a ratchet: losses leave you in a residue where the next game is favorable, so the mixed process spends more time in the good state than either game alone does.",
        invariants: [
            "Each round changes a capital by exactly plus one or minus one.",
            "Game B's win probability depends only on the capital modulo three.",
            "The mixed strategy chooses A or B with a fair coin on every round, so the residue chain is a single three-state Markov chain.",
        ],
        correctness:
            "For a finite-state Markov chain the long-run average drift equals the expected one-step drift under the stationary distribution. Game B's residue chain has three states, and the mixed strategy's residue chain is the average of the A and B transition matrices, so it also has three states. Solving the stationary equations gives the exact drift for each strategy, and the simulation is a Monte Carlo estimate of exactly those averages. When epsilon is small the mixed chain's stationary mass sits more heavily on the favorable residues than the B chain's does, which is the paradox.",
        complexityRationale:
            "Every round performs a constant number of draws and updates for the three strategies, so the simulation is O(rounds) time with O(1) state. Recording a fixed number of frames does not change that.",
        uses: [
            "A counterexample to the intuition that combining losing strategies loses",
            "Models of molecular motors and flashing ratchets in physics",
            "Teaching Markov chains and stationary distributions",
        ],
        references: [
            "Parrondo, Harmer, and Abbott, New Paradoxical Games Based on Brownian Ratchets, Physical Review Letters 2000",
            "Harmer and Abbott, Parrondo's Paradox, Statistical Science 1999",
            "Norris, Markov Chains, Cambridge University Press 1997",
        ],
        workedExample:
            "With epsilon = 0.005, game A wins with probability 0.495 and game B wins with 0.095 in residue zero and 0.745 otherwise. Solving the three-state chains gives a B drift of about -0.0087 per round and an A drift of -0.0100, while the random mixture drifts about +0.0157 per round. The mixture wins because A keeps moving the capital into residues where B is strong.",
    },
    id: "parrondos-paradox",
    name: "Parrondo's Paradox",
    category: "statistics-probability",
    complexity: { time: "O(rounds)", space: "O(1)" },
    defaultInput: { rounds: 60000, epsilon: 0.005, block: 6000, seed: 2024 },
    visualType: "array",
    run,
    pseudocode: [
        "set the win probabilities for games A and B",
        "play one round of A, one of B, and one mixed round",
        "draw a uniform for each game",
        "move each capital up on a win and down on a loss",
        "record the three capitals after each block",
        "done: report the average drift of each strategy",
    ],
};

export default module;
