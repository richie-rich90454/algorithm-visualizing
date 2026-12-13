/**
 * discrete-cosine-transform.ts - The DCT-II of a real signal, computed directly.
 *
 * The DCT-II expresses a length-N signal as a sum of cosine waves:
 *
 *   X[k] = sum over n of x[n] * cos(pi * (n + 0.5) * k / N)
 *
 * The half-sample offset keeps every basis vector even around the boundary,
 * which is why the transform compresses smooth signals so well. The direct
 * double sum is O(N^2); fast implementations reuse FFT symmetries, but the
 * definition is the clearest thing to visualize.
 *
 *   Time:  O(N^2)
 *   Space: O(N)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { signal?: number[] } | null) ?? {};
    const raw = Array.isArray(task.signal) ? task.signal : [4, 1, 3, 2, 0, 5, 2, 1];
    const signal = raw
        .filter((value) => typeof value === "number" && Number.isFinite(value))
        .map((value) => Math.trunc(value));
    const samples = signal.length > 0 ? signal : [0];
    const n = samples.length;
    const coefficients: number[] = [];
    let step = 0;

    const round = (value: number): number => Math.round(value * 1000) / 1000;

    const frame = (
        description: string,
        codeLineNumber: number,
        activeK: number,
        activeN: number,
        basis: number[],
        sum: number,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        samples.forEach((value, index) => {
            entities.push({
                id: `signal-${index}`,
                type: "cell",
                label: String(value),
                value,
                state: (index === activeN ? "comparing" : "sorted") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
        });
        basis.forEach((value, index) => {
            entities.push({
                id: `basis-${index}`,
                type: "cell",
                label: round(value).toFixed(2),
                value: round(value),
                state: (index === activeN ? "highlight" : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index },
            });
        });
        for (let k = 0; k < n; k += 1) {
            const ready = k < coefficients.length;
            entities.push({
                id: `coef-${k}`,
                type: "cell",
                label: ready ? round(coefficients[k] ?? 0).toFixed(2) : " ",
                value: ready ? round(coefficients[k] ?? 0) : 0,
                state: (k === activeK ? "active" : ready ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: k },
            });
        }
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { k: activeK, n: activeN, sum, coefficients: [...coefficients] },
        };
    };

    yield frame(`Take the signal [${samples.join(", ")}] of length N = ${n}.`, 0, -1, -1, [], 0);
    step += 1;

    for (let k = 0; k < n; k += 1) {
        yield frame(`Compute coefficient k = ${k}.`, 1, k, -1, [], 0);
        step += 1;
        yield frame(`Reset the accumulator for k = ${k}.`, 2, k, -1, [], 0);
        step += 1;

        let sum = 0;
        const basis: number[] = [];
        for (let j = 0; j < n; j += 1) {
            const wave = Math.cos((Math.PI * (j + 0.5) * k) / n);
            basis.push(wave);
            yield frame(`Sample n = ${j}: basis cos(pi * (${j} + 0.5) * ${k} / ${n}) = ${round(wave)}.`, 3, k, j, [...basis], sum);
            step += 1;
            const sample = samples[j] ?? 0;
            sum += sample * wave;
            yield frame(`Add ${sample} * ${round(wave)} to the accumulator: ${round(sum)}.`, 4, k, j, [...basis], sum);
            step += 1;
        }

        coefficients.push(sum);
        yield frame(`Store X[${k}] = ${round(sum)}.`, 5, k, -1, basis, sum);
        step += 1;
        yield frame(k === n - 1 ? "Every coefficient is stored." : `Move to coefficient ${k + 1}.`, 6, k, -1, basis, sum);
        step += 1;
    }

    yield frame(`DCT-II complete: [${coefficients.map(round).join(", ")}].`, 7, -1, -1, [], 0);
}

const module: AlgorithmModule = {
    id: "discrete-cosine-transform",
    name: "Discrete Cosine Transform",
    category: "math",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: { signal: [4, 1, 3, 2, 0, 5, 2, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "take the signal x of length N",
        "for each output index k = 0 to N - 1",
        "set the accumulator S to 0",
        "for each sample index n = 0 to N - 1",
        "S = S + x[n] * cos(pi * (n + 0.5) * k / N)",
        "store S as coefficient X[k]",
        "repeat for the next k",
        "done: X is the DCT-II of x",
    ],
    education: {
        intuition:
            "The DCT asks how much of each cosine wave is present in a signal. Coefficient k measures the alignment between the signal and a cosine that completes k half-cycles across the window. Low frequencies capture the overall shape and high frequencies capture fine detail, which is why dropping small high-frequency coefficients compresses images and audio with little visible loss.",
        invariants: [
            "Coefficient 0 equals the plain sum of the samples, because every cosine factor is 1.",
            "Each coefficient depends only on its own k and the fixed signal, never on earlier coefficients.",
            "The basis vectors are orthogonal, so the transform is invertible.",
        ],
        correctness:
            "The code evaluates the defining sum of the DCT-II literally: for each k it accumulates x[n] times the k-th cosine basis value at n. Since no approximation is made beyond floating-point rounding, the stored coefficients equal the mathematical transform. The inverse transform uses the same cosines with normalization, so reconstructing the signal from the coefficients returns the input up to rounding.",
        complexityRationale:
            "There are N coefficients and each one sums over N samples, giving N^2 cosine evaluations and multiplications, so time is O(N^2). The coefficient array and the current basis vector need O(N) space.",
        uses: [
            "JPEG image compression",
            "Audio compression such as MP3 and AAC",
            "Spectral analysis of short signals",
        ],
        references: [
            "Ahmed, Natarajan, and Rao, Discrete Cosine Transform, IEEE Transactions on Computers (1974)",
            "Rao and Yip, Discrete Cosine Transform: Algorithms, Advantages, Applications",
        ],
        workedExample:
            "For the constant signal [3, 3, 3, 3], X[0] = 12 and every other coefficient cancels because the cosine basis sums to zero over a full period, so the transform reports only the DC component.",
    },
};

export default module;
