/**
 * gilbert-elliott-channel.ts - Gilbert-Elliott Burst-Error Channel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A real radio link does not lose bits independently: a fade knocks out a run
 * of them and then the link recovers. The Gilbert-Elliott model captures this
 * with a two-state Markov chain. In the good state bits pass with error
 * probability 0; in the bad state each bit is lost with probability h. The
 * channel leaves good with probability p and leaves bad with probability r.
 * The stationary share of bad time is p / (p + r), so the long-run error rate
 * is h * p / (p + r), and errors arrive in bursts whose lengths follow from r
 * and h. A fixed-seed generator makes the simulated stream reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N transmitted bits
 *   Space: O(N) for the recorded states, bits, and errors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid column per transmitted bit.
 *   - Row 0 is the bit, row 1 the channel state (G or B), row 2 the error flag.
 *   - The bit being processed is YELLOW (comparing); earlier bits are GREEN.
 *   - Bad-state columns are RED (error) and lost bits are marked with "!".
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - An error can occur only while the channel is in the bad state.
 *   - The bad-state share converges to p / (p + r) as N grows.
 *   - The same seed always produces the same stream.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    goodToBad: number;
    badToGood: number;
    badErrorRate: number;
    length: number;
    seed: number;
}

const DEFAULT_TASK: Task = {
    goodToBad: 0.05,
    badToGood: 0.4,
    badErrorRate: 0.7,
    length: 48,
    seed: 12345,
};

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const probability = (value: unknown, fallback: number): number =>
        Number.isFinite(value) ? Math.min(1, Math.max(0, Number(value))) : fallback;
    return {
        goodToBad: probability(task.goodToBad, DEFAULT_TASK.goodToBad),
        badToGood: probability(task.badToGood, DEFAULT_TASK.badToGood),
        badErrorRate: probability(task.badErrorRate, DEFAULT_TASK.badErrorRate),
        length: Number.isFinite(task.length)
            ? Math.max(8, Math.min(256, Math.floor(Number(task.length))))
            : DEFAULT_TASK.length,
        seed: Number.isFinite(task.seed) ? Math.floor(Number(task.seed)) >>> 0 : DEFAULT_TASK.seed,
    };
}

/** Numerical Recipes linear congruential generator, kept in 32 bits. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { goodToBad, badToGood, badErrorRate, length, seed } = normalize(input);
    const random = makeRandom(seed);
    const bits: number[] = [];
    const states: boolean[] = [];
    const errors: boolean[] = [];
    let bad = false;
    let step = 0;

    const frame = (description: string, line: number, active: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let index = 0; index < length; index += 1) {
            const recorded = index < bits.length;
            const state: EntityState = !recorded
                ? "idle"
                : index === active
                  ? "comparing"
                  : states[index]
                    ? "error"
                    : "sorted";
            entities.push({
                id: `bit-${index}`,
                type: "cell" as const,
                label: recorded ? String(bits[index]) : "·",
                value: recorded ? (bits[index] as number) : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
            entities.push({
                id: `state-${index}`,
                type: "cell" as const,
                label: recorded ? (states[index] ? "B" : "G") : "·",
                value: recorded ? (states[index] ? 1 : 0) : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
            entities.push({
                id: `error-${index}`,
                type: "cell" as const,
                label: recorded ? (errors[index] ? "!" : ".") : "·",
                value: recorded ? (errors[index] ? 1 : 0) : 0,
                state: recorded && errors[index] ? (index === active ? "comparing" : "error") : recorded ? "sorted" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index },
            });
        }
        const errorCount = errors.filter(Boolean).length;
        const badCount = states.filter(Boolean).length;
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: 3,
                cols: length,
                length,
                seed,
                goodToBad,
                badToGood,
                badErrorRate,
                bits: bits.join(""),
                states: states.map((value) => (value ? "B" : "G")).join(""),
                errors: errors.map((value) => (value ? 1 : 0)).join(""),
                errorCount,
                badCount,
                observedBadShare: states.length > 0 ? Number((badCount / states.length).toFixed(6)) : 0,
                observedErrorRate: bits.length > 0 ? Number((errorCount / bits.length).toFixed(6)) : 0,
                stationaryBad: goodToBad + badToGood > 0 ? Number((goodToBad / (goodToBad + badToGood)).toFixed(6)) : 0,
                predictedErrorRate: Number(((goodToBad / Math.max(1e-12, goodToBad + badToGood)) * badErrorRate).toFixed(6)),
                ...extra,
            },
        };
    };

    yield frame(
        `Transmit ${length} bits through a Gilbert-Elliott channel: p = ${goodToBad}, r = ${badToGood}, h = ${badErrorRate}, seed = ${seed}.`,
        0,
        -1,
    );
    yield frame("Start in the good state and seed the generator.", 1, -1, { state: "G" });

    for (let index = 0; index < length; index += 1) {
        yield frame(`Bit ${index}: process the next symbol.`, 2, index, { index });
        const switchProbability = bad ? badToGood : goodToBad;
        const u = random();
        const switches = u < switchProbability;
        const from = bad ? "B" : "G";
        if (switches) bad = !bad;
        yield frame(
            `Bit ${index}: draw ${u.toFixed(4)} against ${switchProbability}; ${switches ? `switch from ${from}` : `stay in ${from}`}.`,
            3,
            index,
            { index, draw: Number(u.toFixed(6)), switched: switches },
        );

        const e = random();
        const error = bad && e < badErrorRate;
        yield frame(
            bad
                ? `In the bad state: draw ${e.toFixed(4)} against h = ${badErrorRate}; ${error ? "the bit is lost" : "the bit survives"}.`
                : `In the good state the error probability is 0; the bit survives.`,
            4,
            index,
            { index, errorDraw: Number(e.toFixed(6)), error },
        );

        bits.push(error ? 1 : 0);
        states.push(bad);
        errors.push(error);
        yield frame(
            `Record bit ${index}: value ${bits[index]}, state ${bad ? "B" : "G"}, error ${error ? "yes" : "no"}.`,
            5,
            index,
            { index },
        );
    }

    const badShare = goodToBad / Math.max(1e-12, goodToBad + badToGood);
    yield frame(`Stationary bad-state share = p / (p + r) = ${badShare.toFixed(4)}.`, 6, -1, {
        stationaryBad: Number(badShare.toFixed(6)),
    });
    const predicted = badShare * badErrorRate;
    yield frame(`Predicted error rate = ${badShare.toFixed(4)} * ${badErrorRate} = ${predicted.toFixed(4)}.`, 7, -1, {
        predictedErrorRate: Number(predicted.toFixed(6)),
    });

    const bursts: number[] = [];
    let run = 0;
    for (const error of errors) {
        if (error) run += 1;
        else if (run > 0) {
            bursts.push(run);
            run = 0;
        }
    }
    if (run > 0) bursts.push(run);
    const meanBurst = bursts.length > 0 ? bursts.reduce((sum, value) => sum + value, 0) / bursts.length : 0;
    const observedErrorRate = errors.filter(Boolean).length / length;
    const observedBadShare = states.filter(Boolean).length / length;
    yield frame(
        `Done: observed error rate ${observedErrorRate.toFixed(4)} versus the prediction ${predicted.toFixed(4)}; ${bursts.length} burst(s), mean length ${meanBurst.toFixed(2)}.`,
        8,
        -1,
        {
            bursts,
            meanBurst: Number(meanBurst.toFixed(6)),
            observedErrorRate: Number(observedErrorRate.toFixed(6)),
            observedBadShare: Number(observedBadShare.toFixed(6)),
        },
    );
}

const module: AlgorithmModule = {
    id: "gilbert-elliott-channel",
    name: "Gilbert-Elliott Burst-Error Channel",
    category: "information-theory",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: DEFAULT_TASK,
    visualType: "grid",
    run,
    pseudocode: [
        "take the transition probabilities, the bad-state error rate, the length, and the seed",
        "start the channel in the good state and seed the generator",
        "for each bit in the stream",
        "draw the next state from the current state's transition probability",
        "draw the error flag from the state's error rate",
        "record the state, the bit, and the error",
        "compute the stationary bad-state share p / (p + r)",
        "predict the error rate as the bad share times h",
        "return the error pattern, the burst lengths, and both rates",
    ],
    education: {
        intuition:
            "Independent bit errors would make long error-free stretches very unlikely, yet real links show exactly that, followed by dense clusters. The two-state chain explains the clusters: a fade switches the channel into a bad mode where errors are frequent, and recovery switches it back. The memory lives entirely in the hidden state, so the whole model is four numbers, and the long-run behavior is governed by the fraction of time spent in each state.",
        invariants: [
            "The recorded state is bad at every position where an error is recorded.",
            "The observed bad-state share converges to p / (p + r).",
            "The sum of the burst lengths equals the number of errors.",
            "The same seed and parameters always reproduce the same stream.",
        ],
        correctness:
            "Each bit performs one Bernoulli transition with the probability attached to the current state and one Bernoulli error draw with the bad-state rate, so the simulated chain follows the defined Markov law. The stationary distribution of a two-state chain solves pi_B (1 - r) + (1 - pi_B) p = pi_B, giving pi_B = p / (p + r), and the expected error rate is h times that share because errors occur only in the bad state. The burst decomposition groups maximal runs of errors, so their total length is exactly the error count.",
        complexityRationale:
            "Each transmitted bit costs two uniform draws and a constant number of updates, so the simulation is linear in the stream length. Storing the bit, state, and error arrays, plus the frames that snapshot them, is linear in the same length.",
        uses: [
            "Modeling wireless and satellite links with correlated losses",
            "Evaluating forward error correction against bursty channels",
            "Teaching hidden Markov models and their stationary analysis",
        ],
        references: [
            "Gilbert, E. N., 'Capacity of a Burst-Noise Channel', Bell System Technical Journal, 1960",
            "Elliott, E. O., 'Estimates of Error Rates for Codes on Burst-Noise Channels', Bell System Technical Journal, 1963",
            "Cover, T. M. and Thomas, J. A., Elements of Information Theory, Wiley",
        ],
        workedExample:
            "With p = 0.05, r = 0.4, and h = 0.7 the bad share is 0.05 / 0.45 = 0.111, so the predicted error rate is 0.078. A simulated 48-bit stream spends about five or six bits in the bad state and loses roughly four of them, arriving in one or two bursts rather than scattered singletons.",
    },
};

export default module;
