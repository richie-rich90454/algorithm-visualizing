/**
 * wang-landau-density-of-states.ts - Wang-Landau Density of States
 *
 * Wang-Landau sampling estimates how many configurations exist at each energy
 * without knowing the density in advance. It performs a random walk that is
 * biased toward under-sampled energies by the current estimate of the density
 * of states, multiplying the estimate at every visited energy by a
 * modification factor. Once the visit histogram is flat the factor shrinks and
 * the estimate refines. The demo walks a one-dimensional Ising chain, whose
 * exact density of states is a binomial count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Number of domain walls in an open spin chain, the energy index. */
function domainWalls(spins: number[]): number {
    let walls = 0;
    for (let i = 0; i + 1 < spins.length; i += 1) {
        if (spins[i] !== spins[i + 1]) {
            walls += 1;
        }
    }
    return walls;
}

/** Build one bar per energy bin showing the log density estimate. */
function makeBars(lnG: number[], hist: number[], current: number): VisualEntity[] {
    return lnG.map((value, index) => {
        let state: EntityState = "idle";
        if (index === current) {
            state = "active";
        } else if ((hist[index] ?? 0) > 0) {
            state = "visited";
        }
        return {
            id: `bin-${index}`,
            type: "bar",
            label: `${index}:${value.toFixed(2)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { bin: index, lnG: Number(value.toFixed(6)), hist: hist[index] ?? 0 },
        };
    });
}

/** The Wang-Landau generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            spins?: number;
            seed?: number;
            rounds?: number;
            flatness?: number;
            stride?: number;
        } | null) ?? {};
    const n = Math.max(4, Math.min(16, Math.floor(task.spins ?? 9)));
    const seed = Math.floor(task.seed ?? 5) || 5;
    const maxRounds = Math.max(1, Math.floor(task.rounds ?? 4));
    const flatness = Math.min(0.99, Math.max(0.5, task.flatness ?? 0.8));
    const stride = Math.max(1, Math.floor(task.stride ?? 40));
    const bins = n;
    const rng = makeRng(seed);

    const spins: number[] = [];
    for (let i = 0; i < n; i += 1) {
        spins.push(rng() < 0.5 ? -1 : 1);
    }
    let current = domainWalls(spins);
    const lnG = new Array<number>(bins).fill(0);
    let hist = new Array<number>(bins).fill(0);
    let lnF = 1;
    let sweeps = 0;
    let accepted = 0;
    const maxSweeps = 4000;

    const mean = (): number => hist.reduce((sum, value) => sum + value, 0) / bins;
    const isFlat = (): boolean => {
        const m = mean();
        return m > 0 && hist.every((value) => value >= flatness * m);
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(lnG, hist, current),
        edges: [],
        description: `Initialize ${bins} energy bins with log density 0 from a seeded spin configuration with ${current} domain walls.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, bins, round: 0, lnF, sweeps, accepted, current, lnG: [...lnG], hist: [...hist] },
    };
    step += 1;

    for (let round = 1; round <= maxRounds; round += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(lnG, hist, current),
            edges: [],
            description: `Round ${round} begins with modification factor exp(${lnF.toFixed(4)}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                n,
                bins,
                round,
                lnF,
                sweeps,
                accepted,
                current,
                lnG: [...lnG],
                hist: [...hist],
            },
        };
        step += 1;

        let firstProposal = true;
        let roundSweeps = 0;
        while (roundSweeps < maxSweeps) {
            for (let move = 0; move < n; move += 1) {
                const position = Math.min(n - 1, Math.floor(rng() * n));
                spins[position] = -(spins[position] ?? 1);
                const proposed = domainWalls(spins);
                if (firstProposal) {
                    yield {
                        stepNumber: step,
                        entities: makeBars(lnG, hist, current),
                        edges: [],
                        description: `Proposed flipping spin ${position}, which would change the energy index from ${current} to ${proposed}.`,
                        codeLineNumber: 2,
                        layout: "array",
                        meta: {
                            n,
                            bins,
                            round,
                            lnF,
                            sweeps,
                            accepted,
                            current,
                            proposed,
                            position,
                            lnG: [...lnG],
                            hist: [...hist],
                        },
                    };
                    step += 1;
                }
                const accept = Math.log(rng()) < (lnG[current] ?? 0) - (lnG[proposed] ?? 0);
                if (firstProposal) {
                    yield {
                        stepNumber: step,
                        entities: makeBars(lnG, hist, current),
                        edges: [],
                        description: `The move to energy index ${proposed} is ${accept ? "accepted" : "rejected"} with probability min(1, g(${current}) / g(${proposed})).`,
                        codeLineNumber: 2,
                        layout: "array",
                        meta: {
                            n,
                            bins,
                            round,
                            lnF,
                            sweeps,
                            accepted,
                            current,
                            proposed,
                            position,
                            accept,
                            lnG: [...lnG],
                            hist: [...hist],
                        },
                    };
                    step += 1;
                }
                if (accept) {
                    current = proposed;
                    accepted += 1;
                } else {
                    spins[position] = -(spins[position] ?? 1);
                }
                lnG[current] = (lnG[current] ?? 0) + lnF;
                hist[current] = (hist[current] ?? 0) + 1;
                if (firstProposal) {
                    yield {
                        stepNumber: step,
                        entities: makeBars(lnG, hist, current),
                        edges: [],
                        description: `Updated bin ${current}: log density ${(lnG[current] ?? 0).toFixed(4)}, visit count ${hist[current]}.`,
                        codeLineNumber: 3,
                        layout: "array",
                        meta: {
                            n,
                            bins,
                            round,
                            lnF,
                            sweeps,
                            accepted,
                            current,
                            proposed,
                            position,
                            accept,
                            lnG: [...lnG],
                            hist: [...hist],
                        },
                    };
                    step += 1;
                }
                firstProposal = false;
            }
            roundSweeps += 1;
            sweeps += 1;
            if (sweeps % stride === 0) {
                yield {
                    stepNumber: step,
                    entities: makeBars(lnG, hist, current),
                    edges: [],
                    description: `After ${sweeps} sweeps: ${accepted} accepted moves, log factor ${lnF.toFixed(4)}.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: {
                        n,
                        bins,
                        round,
                        lnF,
                        sweeps,
                        accepted,
                        current,
                        lnG: [...lnG],
                        hist: [...hist],
                    },
                };
                step += 1;
            }
            if (isFlat()) {
                yield {
                    stepNumber: step,
                    entities: makeBars(lnG, hist, current),
                    edges: [],
                    description: `Histogram is flat after ${roundSweeps} sweeps in round ${round}; resetting it and halving the log factor.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: {
                        n,
                        bins,
                        round,
                        lnF,
                        sweeps,
                        accepted,
                        current,
                        lnG: [...lnG],
                        hist: [...hist],
                    },
                };
                step += 1;
                hist = new Array<number>(bins).fill(0);
                lnF /= 2;
                break;
            }
        }
        if (lnF < 0.01) {
            break;
        }
    }

    const weights = lnG.map((value) => Math.exp(value));
    const total = weights.reduce((sum, value) => sum + value, 0);
    const normalized = weights.map((value) => value / total);
    yield {
        stepNumber: step,
        entities: makeBars(lnG, hist, current),
        edges: [],
        description: `Finished with log factor ${lnF.toFixed(4)}; normalized density of states [${normalized.map((p) => p.toFixed(3)).join(", ")}].`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            n,
            bins,
            round: maxRounds,
            lnF,
            sweeps,
            accepted,
            current,
            lnG: [...lnG],
            hist: [...hist],
            normalized,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A plain random walk visits common energies far more often than rare ones, which tells you little about how many states each energy has. Wang-Landau flattens that walk: whenever an energy is visited, its estimated weight grows, so the walk is pushed toward the energies it has seen least. When every energy has been visited about equally often, the accumulated weights are proportional to the density of states.",
        invariants: [
            "The log density of every visited energy increases by the current modification factor on each visit.",
            "The acceptance probability uses the ratio of the current density estimates, so moves toward over-visited energies are discouraged.",
            "The modification factor only decreases, and the visit histogram restarts at zero after each flatness check.",
        ],
        correctness:
            "The random walk has transition probabilities proportional to one over the density estimate, so its stationary distribution over energy is uniform whenever the estimate equals the true density. Multiplicative updates drive the estimate toward that fixed point, and halving the modification factor reduces the error introduced by the finite step size. In the limit of many rounds the normalized estimate converges to the true density of states up to a constant.",
        complexityRationale:
            "Each proposal flips one spin and recounting domain walls costs O(n), so a sweep of n proposals costs O(n^2). With W sweeps over R rounds the time is O(R * W * n^2), and the bins, histogram, and spin chain use O(n) space.",
        uses: [
            "Estimating partition functions and free energies of physical models",
            "Sampling rare events and metastable states",
            "Computing entropy landscapes in statistical mechanics",
        ],
        references: [
            "Wang and Landau, Efficient, Multiple-Range Random Walk Algorithm to Calculate the Density of States, 2001",
            "Landau, Tsai, and Exler, A New Approach to Monte Carlo Simulations in Statistical Physics, 2004",
        ],
        workedExample:
            "For an open chain of n spins the energy index is the number of domain walls k, and exactly 2 * C(n-1, k) configurations have k walls. With n = 9 the true counts are 2, 16, 56, 112, 140, 112, 56, 16, 2, which the estimated weights approximate after a few rounds of flattening.",
    },
    id: "wang-landau-density-of-states",
    name: "Wang-Landau Density of States",
    category: "statistics-probability",
    complexity: { time: "O(R * W * n^2)", space: "O(n)" },
    defaultInput: { spins: 9, seed: 5, rounds: 8, flatness: 0.8, stride: 40 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the density of states to one and the histogram to zero",
        "set the modification factor to e and start from a seeded spin configuration",
        "accept the move with probability min of one and g(old) over g(new)",
        "multiply the density of the visited energy by the factor and count the visit",
        "if the histogram is flat, reset it and take the square root of the factor",
        "done: report the normalized density of states",
    ],
};

export default module;
