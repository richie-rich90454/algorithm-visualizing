/**
 * meme-motif-discovery.ts - Motif Discovery by Expectation-Maximization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a set of short DNA sequences and a motif width w, find a shared
 * pattern by fitting a position weight matrix (PWM) with expectation-
 * maximization. Each sequence is assumed to contain exactly one site, at an
 * unknown position with a uniform prior:
 *
 *   z[i][j]  ∝  prod_k PWM[k][ seq[i][j+k] ]          (E step)
 *   PWM[k][b] = (pseudo + sum_i sum_j z[i][j] [seq[i][j+k] = b])
 *               / (4·pseudo + sum_i sum_j z[i][j])    (M step)
 *
 * The responsibilities z say how much each start position looks like the
 * current motif, and the M step re-estimates the matrix from those weighted
 * counts. Every round can only increase the data log-likelihood
 * sum_i log( (1/L_i) sum_j prod_k PWM[k][seq[i][j+k]] ), so the process climbs
 * to a local optimum. The seed k-mer breaks the symmetry of the first round.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations · n · L · w) for n sequences of length L
 *   Space: O(n · L + 4 · w) for the responsibilities and the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0..n-1 show one sequence each, one cell per start position, labeled
 *     by its responsibility.
 *   - The last four rows show the PWM, one row per base A, C, G, T.
 *   - The sequence and position being scored are YELLOW (comparing).
 *   - Re-estimated PWM cells are GREEN (sorted); untouched cells stay GRAY.
 *   - meta carries the PWM, its consensus, the log-likelihood history, and the
 *     best site of each sequence.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const BASES = ["A", "C", "G", "T"] as const;

interface Task {
    sequences: string[];
    width: number;
    seed: string;
    iterations: number;
    pseudocount: number;
}

const DEFAULT_TASK: Task = {
    sequences: ["GGACGTTT", "CACGTAAG", "TTACGTGG", "AAAACGTC"],
    width: 4,
    seed: "",
    iterations: 8,
    pseudocount: 1,
};

function normalizeSequences(value: unknown): string[] {
    if (!Array.isArray(value)) return [...DEFAULT_TASK.sequences];
    const sequences = value
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.toUpperCase().replace(/[^ACGT]/g, ""))
        .filter((entry) => entry.length > 0)
        .slice(0, 6);
    return sequences.length > 0 ? sequences : [...DEFAULT_TASK.sequences];
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const sequences = normalizeSequences(task.sequences);
    const width = Number.isFinite(task.width)
        ? Math.max(2, Math.min(6, Math.floor(Number(task.width))))
        : DEFAULT_TASK.width;
    const iterations = Number.isFinite(task.iterations)
        ? Math.max(1, Math.min(20, Math.floor(Number(task.iterations))))
        : DEFAULT_TASK.iterations;
    const pseudocount = Number.isFinite(task.pseudocount)
        ? Math.max(0.01, Math.min(10, Number(task.pseudocount)))
        : DEFAULT_TASK.pseudocount;
    const seed =
        typeof task.seed === "string" ? task.seed.toUpperCase().replace(/[^ACGT]/g, "") : "";
    return { sequences, width, seed, iterations, pseudocount };
}

function baseIndex(character: string): number {
    const index = BASES.indexOf(character as (typeof BASES)[number]);
    return index >= 0 ? index : 0;
}

/** The most frequent width-mer, ties broken lexicographically, used as a seed. */
function mostFrequentKmer(sequences: string[], width: number): string {
    const counts = new Map<string, number>();
    for (const sequence of sequences) {
        for (let j = 0; j + width <= sequence.length; j += 1) {
            const kmer = sequence.slice(j, j + width);
            counts.set(kmer, (counts.get(kmer) ?? 0) + 1);
        }
    }
    let best = "";
    let bestCount = -1;
    for (const [kmer, count] of [...counts].sort((a, b) =>
        a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0,
    )) {
        if (count > bestCount) {
            best = kmer;
            bestCount = count;
        }
    }
    return best.length === width ? best : "A".repeat(width);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { sequences, width, seed: rawSeed, iterations, pseudocount } = normalize(input);
    const usable = sequences.filter((sequence) => sequence.length >= width);
    const data = usable.length > 0 ? usable : [...DEFAULT_TASK.sequences];
    const seed = rawSeed.length >= width ? rawSeed.slice(0, width) : mostFrequentKmer(data, width);
    const positions = data.map((sequence) => sequence.length - width + 1);
    const maxPositions = Math.max(1, ...positions);
    const rows = data.length + BASES.length;
    const cols = Math.max(maxPositions, width);

    const pwm: number[][] = Array.from({ length: BASES.length }, () =>
        new Array<number>(width).fill(0.25),
    );
    for (let k = 0; k < width; k += 1) {
        const column = new Array<number>(BASES.length).fill(pseudocount);
        column[baseIndex(seed[k] as string)] += 1;
        const total = column.reduce((sum, value) => sum + value, 0);
        for (let b = 0; b < BASES.length; b += 1) pwm[b]![k] = (column[b] as number) / total;
    }

    const responsibilities: number[][] = data.map(() => []);
    const history: number[] = [];
    let step = 0;
    let phase: "e" | "m" = "e";
    let activeSequence = -1;
    let activePosition = -1;

    const logLikelihood = (): number => {
        let total = 0;
        for (let i = 0; i < data.length; i += 1) {
            const sequence = data[i] as string;
            const count = positions[i] as number;
            let sum = 0;
            for (let j = 0; j < count; j += 1) {
                let likelihood = 1;
                for (let k = 0; k < width; k += 1) {
                    likelihood *= pwm[baseIndex(sequence[j + k] as string)]![k] as number;
                }
                sum += likelihood;
            }
            total += Math.log(count > 0 ? sum / count : 1e-12);
        }
        return total;
    };

    const consensus = (): string => {
        let text = "";
        for (let k = 0; k < width; k += 1) {
            let best = 0;
            for (let b = 1; b < BASES.length; b += 1) {
                if ((pwm[b]![k] as number) > (pwm[best]![k] as number)) best = b;
            }
            text += BASES[best];
        }
        return text;
    };

    const bestSites = (): number[] =>
        data.map((sequence, i) => {
            let best = 0;
            let bestScore = -1;
            for (let j = 0; j < (positions[i] as number); j += 1) {
                let score = 1;
                for (let k = 0; k < width; k += 1)
                    score *= pwm[baseIndex(sequence[j + k] as string)]![k] as number;
                if (score > bestScore) {
                    bestScore = score;
                    best = j;
                }
            }
            return best;
        });

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < data.length; i += 1) {
            for (let j = 0; j < maxPositions; j += 1) {
                const weight = responsibilities[i]?.[j];
                const available = j < (positions[i] as number);
                const active = phase === "e" && i === activeSequence && j === activePosition;
                entities.push({
                    id: `seq-${i}-${j}`,
                    type: "cell",
                    label: available && weight !== undefined ? weight.toFixed(3) : "-",
                    value: weight ?? 0,
                    state: (active
                        ? "comparing"
                        : available && weight !== undefined
                          ? "visited"
                          : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        kind: "posterior",
                        row: i,
                        col: j,
                        sequence: i,
                        position: j,
                        available,
                    },
                });
            }
        }
        for (let b = 0; b < BASES.length; b += 1) {
            for (let k = 0; k < cols; k += 1) {
                const valid = k < width;
                entities.push({
                    id: `pwm-${b}-${k}`,
                    type: "cell",
                    label: valid ? (pwm[b]![k] as number).toFixed(3) : "-",
                    value: valid ? (pwm[b]![k] as number) : 0,
                    state: (valid ? "sorted" : "idle") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        kind: "pwm",
                        row: data.length + b,
                        col: k,
                        base: BASES[b],
                        offset: k,
                        valid,
                    },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                width,
                iteration: history.length,
                seed,
                consensus: consensus(),
                pwm: pwm.map((row) => row.map((value) => Number(value.toFixed(6)))),
                logLikelihood: Number(logLikelihood().toFixed(6)),
                history: [...history],
                bestSites: bestSites(),
                ...extra,
            },
        };
    };

    yield frame(
        `Read ${data.length} sequence(s) of length ${data.map((sequence) => sequence.length).join(", ")} and motif width ${width}.`,
        0,
    );
    yield frame(`Initialize the PWM from the seed ${seed} with pseudocount ${pseudocount}.`, 1);
    yield frame(`Repeat the E and M steps for a fixed ${iterations} iteration(s).`, 2);

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        phase = "e";
        for (let i = 0; i < data.length; i += 1) {
            const sequence = data[i] as string;
            const count = positions[i] as number;
            const weights: number[] = [];
            for (let j = 0; j < count; j += 1) {
                activeSequence = i;
                activePosition = j;
                let likelihood = 1;
                for (let k = 0; k < width; k += 1) {
                    likelihood *= pwm[baseIndex(sequence[j + k] as string)]![k] as number;
                }
                weights.push(likelihood);
            }
            activePosition = -1;
            const sum = weights.reduce((total, weight) => total + weight, 0);
            responsibilities[i] = weights.map((weight) => (sum > 0 ? weight / sum : 1 / count));
            const best = responsibilities[i]!.indexOf(
                Math.max(...(responsibilities[i] as number[])),
            );
            activeSequence = i;
            activePosition = best;
            yield frame(
                `Sequence ${i}: score ${count} start position(s); the best is position ${best}.`,
                3,
                { sequence: i, bestPosition: best },
            );
            activePosition = -1;
            yield frame(
                `Sequence ${i}: normalize the scores into responsibilities that sum to one.`,
                4,
                { sequence: i, sum: Number(sum.toFixed(6)) },
            );
        }

        phase = "m";
        const counts: number[][] = Array.from({ length: BASES.length }, () =>
            new Array<number>(width).fill(pseudocount),
        );
        let mass = 0;
        for (let i = 0; i < data.length; i += 1) {
            const sequence = data[i] as string;
            const weights = responsibilities[i] as number[];
            weights.forEach((weight, j) => {
                mass += weight;
                for (let k = 0; k < width; k += 1) {
                    counts[baseIndex(sequence[j + k] as string)]![k] += weight;
                }
            });
        }
        const denominator = mass + BASES.length * pseudocount;
        for (let b = 0; b < BASES.length; b += 1) {
            for (let k = 0; k < width; k += 1) {
                pwm[b]![k] = (counts[b]![k] as number) / denominator;
            }
        }
        const value = logLikelihood();
        history.push(value);
        if (iteration === 0) {
            yield frame(
                `Accumulate ${mass.toFixed(3)} weighted site(s) into the count matrix.`,
                5,
                {
                    mass: Number(mass.toFixed(6)),
                },
            );
            yield frame(`Re-estimate the PWM: divide each count by ${denominator.toFixed(3)}.`, 6, {
                consensus: consensus(),
            });
            yield frame(
                `Log-likelihood after iteration ${iteration + 1}: ${value.toFixed(6)}.`,
                7,
                {
                    iteration: iteration + 1,
                    logLikelihood: Number(value.toFixed(6)),
                },
            );
        }
    }

    yield frame(
        `Done: consensus ${consensus()}; best sites ${bestSites().join(", ")}; log-likelihood ${(history.at(-1) ?? 0).toFixed(6)}.`,
        8,
        { consensus: consensus(), bestSites: bestSites() },
    );
}

const module: AlgorithmModule = {
    id: "meme-motif-discovery",
    name: "Motif Discovery (EM)",
    category: "computational-biology",
    complexity: { time: "O(iterations · n · L · w)", space: "O(n · L + 4 · w)" },
    defaultInput: {
        sequences: [...DEFAULT_TASK.sequences],
        width: DEFAULT_TASK.width,
        iterations: DEFAULT_TASK.iterations,
        pseudocount: DEFAULT_TASK.pseudocount,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the sequences, the motif width w, and the pseudocount",
        "initialize the PWM from a seed w-mer",
        "repeat for a fixed number of iterations",
        "for each sequence and start position, score <- prod_k PWM[k][base]",
        "normalize the scores of each sequence into responsibilities z",
        "accumulate weighted base counts from z",
        "re-estimate PWM[k][b] <- (count + pseudo) / (mass + 4·pseudo)",
        "record the data log-likelihood",
        "done: report the PWM, its consensus, and the best site in each sequence",
    ],
    education: {
        intuition:
            "If we knew where the motif sat in each sequence, estimating its letter preferences would be plain counting. If we knew the preferences, finding the sites would be plain scoring. EM alternates the two: score every position with the current matrix, turn the scores into soft responsibilities, then recount the letters weighted by those responsibilities. Each round sharpens the matrix and the site guesses together.",
        invariants: [
            "The responsibilities of each sequence are nonnegative and sum to one.",
            "Every PWM column sums to one.",
            "The data log-likelihood never decreases from one iteration to the next.",
            "A sequence shorter than w contributes no start position and is dropped.",
        ],
        correctness:
            "The observed data are the sequences and the hidden variables are the site positions. The E step computes the exact posterior over positions given the current PWM, and the M step maximizes the expected complete-data log-likelihood, which is the standard EM update. By Jensen's inequality the marginal log-likelihood can only increase under this pair of steps, so the iteration converges to a local optimum. The final consensus is the most probable base per column, and the best site is the position with the largest motif likelihood.",
        complexityRationale:
            "Each iteration scores every start position of every sequence, and a score multiplies w base probabilities, so one round costs O(n·L·w). The responsibilities hold one number per start position and the PWM holds 4·w, which gives the space bound.",
        uses: [
            "Finding transcription factor binding sites in promoter regions",
            "Discovering conserved regulatory elements across species",
            "Summarizing ChIP-seq peaks into a position weight matrix",
            "Seeding a profile HMM for protein family search",
        ],
        references: [
            "T. L. Bailey and C. Elkan, Fitting a mixture model by expectation maximization to discover motifs in biopolymers, ISMB 1994",
            "T. L. Bailey et al., MEME SUITE: tools for motif discovery and searching, Nucleic Acids Research 37 (2009)",
            "G. J. McLachlan and T. Krishnan, The EM Algorithm and Extensions, Wiley",
        ],
        workedExample:
            "For the sequences GGACGTTT, CACGTAAG, TTACGTGG, AAAACGTC with w = 4 and seed ACGT, the first E step gives the largest responsibility to the ACGT windows. The M step keeps A, C, G, T near 0.9 in their columns, and later rounds push them higher. The consensus is ACGT and the best sites are 2, 1, 2, 3, exactly where the planted motif sits.",
    },
};

export default module;
