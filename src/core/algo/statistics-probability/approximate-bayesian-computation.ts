/**
 * approximate-bayesian-computation.ts - Approximate Bayesian Computation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When the likelihood is intractable but the model can be simulated, ABC
 * replaces the likelihood with a comparison of summary statistics. A parameter
 * is drawn from the prior, a data set is simulated from that parameter, and a
 * summary of the simulated data is compared with the summary of the observed
 * data. If they are close enough, the parameter is kept. The kept draws form an
 * approximation of the posterior whose accuracy improves as the tolerance
 * shrinks and as more candidates are tried. Here the prior is uniform on the
 * unit interval and the summary is the number of successes in a fixed number
 * of Bernoulli trials, so the exact posterior is a Beta distribution.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(candidates * trials + accepted log accepted) per run
 *   Space: O(accepted) for the retained parameters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Two rows: the current candidate and the running posterior summary.
 *   - Columns hold the candidate index, theta, simulated summary, acceptance,
 *     accepted count, mean, and interval bounds.
 *   - Accepted frames are highlighted; the final frame marks the summary row.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AbcInput {
    trials?: number;
    successes?: number;
    epsilon?: number;
    candidates?: number;
    seed?: number;
}

const DEFAULTS = { trials: 10, successes: 7, epsilon: 0, candidates: 400, seed: 12345 };

/** Seeded 32-bit generator so the accepted set is reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function quantile(sorted: number[], probability: number): number {
    if (sorted.length === 0) {
        return 0;
    }
    const position = probability * (sorted.length - 1);
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    const weight = position - lower;
    return (sorted[lower] ?? 0) * (1 - weight) + (sorted[upper] ?? 0) * weight;
}

function makeCells(
    candidate: number,
    theta: number,
    simulated: number,
    accepted: boolean,
    acceptedCount: number,
    acceptedMean: number,
    lower: number,
    upper: number,
    done: boolean,
): VisualEntity[] {
    const rows: { label: string; values: (number | string)[]; columns: string[] }[] = [
        {
            label: "sample",
            values: [candidate, theta, simulated, accepted ? 1 : 0, acceptedCount],
            columns: ["candidate", "theta", "summary", "accepted", "count"],
        },
        {
            label: "posterior",
            values: [acceptedCount, acceptedMean, lower, upper, candidate + 1],
            columns: ["accepted", "mean", "lower", "upper", "tried"],
        },
    ];
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.values.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === 0 && accepted) {
                state = "highlight";
            } else if (r === 0) {
                state = "active";
            }
            const shown = typeof value === "number" ? value.toFixed(6) : value;
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${row.label}:${row.columns[c] ?? "value"}=${shown}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: row.columns[c] ?? "value" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AbcInput | null) ?? {};
    const trials = Math.min(
        50,
        Math.max(
            1,
            Number.isFinite(Number(task.trials))
                ? Math.floor(Number(task.trials))
                : DEFAULTS.trials,
        ),
    );
    const observed = Math.min(
        trials,
        Math.max(0, Math.floor(task.successes ?? DEFAULTS.successes)),
    );
    const epsilon = Math.max(0, Number(task.epsilon ?? DEFAULTS.epsilon));
    const candidates = Math.min(
        2000,
        Math.max(1, Math.floor(task.candidates ?? DEFAULTS.candidates)),
    );
    const seed = Math.floor(task.seed ?? DEFAULTS.seed);
    const random = mulberry32(seed);

    const acceptedSamples: number[] = [];
    let acceptedCount = 0;
    let acceptedSum = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        candidate: number,
        theta: number,
        simulated: number,
        accepted: boolean,
    ): VisualFrame => {
        const sorted = acceptedSamples.slice().sort((a, b) => a - b);
        const mean = acceptedCount > 0 ? acceptedSum / acceptedCount : 0;
        const lower = quantile(sorted, 0.025);
        const upper = quantile(sorted, 0.975);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(
                candidate,
                theta,
                simulated,
                accepted,
                acceptedCount,
                mean,
                lower,
                upper,
                line === 6,
            ),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                observed,
                trials,
                epsilon,
                seed,
                candidate,
                theta,
                simulated,
                accepted,
                acceptedCount,
                acceptedMean: mean,
                lower,
                upper,
                done: line === 6,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Observed summary is ${observed} successes in ${trials} trials; tolerance ${epsilon}.`,
        -1,
        0,
        observed,
        false,
    );

    for (let candidate = 0; candidate < candidates; candidate += 1) {
        const theta = random();
        const simulated = Array.from({ length: trials }, () =>
            random() < theta ? 1 : 0,
        ).reduce<number>((sum, value) => sum + value, 0);
        const accepted = Math.abs(simulated - observed) <= epsilon;

        yield emit(
            candidate === 0 ? 1 : 2,
            `Candidate ${candidate}: theta ${theta.toFixed(6)} simulated summary ${simulated}.`,
            candidate,
            theta,
            simulated,
            accepted,
        );
        if (accepted) {
            acceptedSamples.push(theta);
            acceptedCount += 1;
            acceptedSum += theta;
            yield emit(
                4,
                `Accepted theta ${theta.toFixed(6)}; accepted count is ${acceptedCount}.`,
                candidate,
                theta,
                simulated,
                true,
            );
        } else {
            yield emit(
                3,
                `Rejected theta ${theta.toFixed(6)}: summary differs by ${Math.abs(simulated - observed)}.`,
                candidate,
                theta,
                simulated,
                false,
            );
        }
    }

    const sorted = acceptedSamples.slice().sort((a, b) => a - b);
    const mean = acceptedCount > 0 ? acceptedSum / acceptedCount : 0;
    yield emit(
        5,
        `Accepted ${acceptedCount} of ${candidates} candidates; posterior mean ${mean.toFixed(6)}.`,
        candidates - 1,
        0,
        observed,
        false,
    );
    yield emit(
        6,
        `Done: approximate posterior mean ${mean.toFixed(6)} with interval [${quantile(sorted, 0.025).toFixed(6)}, ${quantile(sorted, 0.975).toFixed(6)}].`,
        candidates - 1,
        0,
        observed,
        false,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Classical Bayesian inference multiplies a prior by a likelihood. When the likelihood is impossible to write down but the model can be simulated, ABC flips the workflow: propose a parameter, simulate data, and keep the parameter if the simulated data resemble the observed data. Parameters that usually produce the right summary survive, so the kept draws concentrate near the posterior. A tighter tolerance keeps fewer draws but each one is more trustworthy.",
        invariants: [
            "Every candidate theta is drawn from the prior and lies in its support.",
            "A candidate is retained only when the distance between summaries is at most the tolerance.",
            "The accepted mean always equals the sum of retained thetas divided by their count.",
        ],
        correctness:
            "As the tolerance goes to zero and the number of candidates grows, the retained distribution converges to the exact posterior conditioned on the summary statistic. With a sufficient summary the target is the true posterior. For the Bernoulli model the summary counts successes, which is sufficient, so with zero tolerance the retained draws are exact posterior draws and the analytic answer is the Beta distribution with parameters successes plus one and failures plus one.",
        complexityRationale:
            "Each candidate costs O(trials) to simulate. Sorting the retained draws for the interval costs O(a log a) where a is the accepted count, which is at most the number of candidates. Memory is proportional to the accepted draws, and the table drawn per frame is constant size.",
        uses: [
            "Inference for epidemic, population-genetic, and queueing models with no closed-form likelihood",
            "Calibration of simulator-based scientific models",
            "Teaching the link between prior sampling, simulation, and posterior approximation",
        ],
        references: [
            "Pritchard, Seielstad, Perez-Lezaun, and Feldman, Population Growth of Human Y Chromosomes: A Study of Y Chromosome Microsatellites, Molecular Biology and Evolution 1999",
            "Marin, Pudlo, Robert, and Ryder, Approximate Bayesian Computational Methods, Statistics and Computing 2012",
        ],
        workedExample:
            "Suppose seven of ten trials succeeded and the tolerance is zero. A candidate theta of 0.8 might simulate eight successes and is rejected, while theta of 0.65 might simulate exactly seven and is kept. After many candidates the kept values cluster around two thirds, which is the mean of the Beta posterior with parameters eight and four.",
    },
    id: "approximate-bayesian-computation",
    name: "Approximate Bayesian Computation",
    category: "statistics-probability",
    complexity: { time: "O(candidates * trials + accepted log accepted)", space: "O(accepted)" },
    defaultInput: {
        trials: DEFAULTS.trials,
        successes: DEFAULTS.successes,
        epsilon: DEFAULTS.epsilon,
        candidates: DEFAULTS.candidates,
        seed: DEFAULTS.seed,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "record the observed summary s_obs",
        "for each candidate sample from the prior",
        "draw theta and simulate a data set, then compute its summary s",
        "if |s - s_obs| <= epsilon",
        "accept theta and update the count and running mean",
        "summarize the accepted samples as a posterior interval",
        "done: report the approximate posterior",
    ],
};

export default module;
