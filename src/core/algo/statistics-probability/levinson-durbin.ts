/**
 * levinson-durbin.ts - Levinson-Durbin Recursion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given autocovariances r0 through rp, the Levinson-Durbin recursion solves
 * the Yule-Walker equations for autoregressive coefficients in O(p^2) instead
 * of the O(p^3) a general linear solver needs, by exploiting the Toeplitz
 * structure. At each order it computes a reflection coefficient, updates the
 * existing coefficients, and shrinks the prediction error by one minus the
 * squared reflection. The reflection coefficients also decide stability: a
 * valid autocovariance sequence keeps every one inside the unit interval.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p^2)
 *   Space: O(p)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per coefficient slot shows the current AR coefficients.
 *   - Newly updated coefficients are yellow; settled slots are green.
 *   - The final frame reports the coefficients and the prediction error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface LevinsonInput {
    autocovariance?: number[];
}

export interface LevinsonResult {
    coefficients: number[];
    reflections: number[];
    errors: number[];
}

/** Run the Levinson-Durbin recursion on an autocovariance sequence. */
export function levinsonDurbin(r: number[]): LevinsonResult {
    const p = Math.max(0, r.length - 1);
    let a = [1];
    let error = r[0] ?? 0;
    const coefficients = [1];
    const reflections: number[] = [];
    const errors = [error];
    for (let m = 1; m <= p; m += 1) {
        let acc = r[m] ?? 0;
        for (let j = 1; j < m; j += 1) {
            acc -= (a[j] ?? 0) * (r[m - j] ?? 0);
        }
        const k = Math.abs(error) < 1e-15 ? 0 : acc / error;
        const next = new Array<number>(m + 1).fill(0);
        next[0] = 1;
        for (let j = 1; j < m; j += 1) {
            next[j] = (a[j] ?? 0) - k * (a[m - j] ?? 0);
        }
        next[m] = k;
        a = next;
        error *= 1 - k * k;
        reflections.push(k);
        errors.push(error);
    }
    for (let j = 1; j < a.length; j += 1) {
        coefficients.push(a[j] as number);
    }
    return { coefficients, reflections, errors };
}

function makeBars(coefficients: number[], order: number): VisualEntity[] {
    return coefficients.map((value, index) => {
        let state: EntityState = "idle";
        if (index <= order) {
            state = index === order ? "comparing" : "sorted";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: index === 0 ? "a0 1" : `a${index} ${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, coefficient: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LevinsonInput | null) ?? {};
    const r: number[] = Array.isArray(task.autocovariance) && task.autocovariance.length > 1
        ? task.autocovariance
        : [4, 2, 1, 0.5];
    const p = r.length - 1;
    let a = [1];
    let error = r[0] ?? 0;
    const reflections: number[] = [];

    let step = 0;
    const emit = (order: number, description: string, codeLineNumber: number, extra: Record<string, number | number[]>): VisualFrame => {
        const display = new Array<number>(p + 1).fill(0);
        for (let j = 0; j <= p; j += 1) {
            display[j] = j < a.length ? (a[j] as number) : 0;
        }
        return {
            stepNumber: step++,
            entities: makeBars(display, order),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                order: p,
                coefficients: display,
                reflection: reflections.at(-1) ?? 0,
                error,
                reflections: [...reflections],
                ...extra,
            },
        };
    };

    yield emit(0, `Levinson-Durbin for order ${p} from ${r.length} autocovariances.`, 0, {});
    yield emit(0, `Initialize coefficients a0 = 1 and prediction error E0 = r0 = ${error.toFixed(4)}.`, 1, {});

    for (let m = 1; m <= p; m += 1) {
        yield emit(m - 1, `Order ${m}: update from the previous order ${m - 1}.`, 2, { m });
        let acc = r[m] ?? 0;
        for (let j = 1; j < m; j += 1) {
            acc -= (a[j] ?? 0) * (r[m - j] ?? 0);
        }
        const k = Math.abs(error) < 1e-15 ? 0 : acc / error;
        yield emit(m - 1, `Accumulator ${acc.toFixed(5)} over error ${error.toFixed(5)} gives reflection ${k.toFixed(5)}.`, 3, { m, accumulator: acc });
        const next = new Array<number>(m + 1).fill(0);
        next[0] = 1;
        for (let j = 1; j < m; j += 1) {
            next[j] = (a[j] ?? 0) - k * (a[m - j] ?? 0);
        }
        next[m] = k;
        a = next;
        reflections.push(k);
        yield emit(m, `Set a${m} = ${k.toFixed(5)} and update earlier coefficients to [${a.map((v) => v.toFixed(4)).join(", ")}].`, 4, { m });
        error *= 1 - k * k;
        yield emit(m, `Prediction error shrinks by 1 - k^2 to ${error.toFixed(6)}.`, 5, { m });
        yield emit(m, `Record order ${m}: reflection ${k.toFixed(5)}, error ${error.toFixed(6)}.`, 6, { m });
    }

    yield emit(p, `Done: AR coefficients [${a.map((v) => v.toFixed(4)).join(", ")}] with final error ${error.toFixed(6)}.`, 7, {});
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Yule-Walker equations are a Toeplitz system: every diagonal is constant. Levinson-Durbin solves them by growing the order one at a time. Each new order needs only one dot product against the autocovariances and a simple update of the old coefficients, so the work grows quadratically rather than cubically.",
        invariants: [
            "The coefficient vector starts with a0 equal to one.",
            "The prediction error is positive for a valid autocovariance sequence.",
            "Each reflection coefficient has magnitude below one in the positive-definite case.",
            "The order-m error equals the order-(m-1) error times one minus k_m squared.",
        ],
        correctness:
            "At order m the recursion enforces the last Yule-Walker equation by choosing k_m as the residual autocovariance divided by the previous error. The update a_j minus k_m a_{m-j} is the Schur complement step that keeps all earlier equations satisfied, a fact that follows from the symmetry of the Toeplitz matrix. The error identity follows from multiplying the new system by the new coefficient vector. By induction the final vector solves all p equations, and the final error is the variance left unexplained.",
        complexityRationale:
            "Order m touches m earlier coefficients, and summing over m from one to p gives p times p plus one over two operations, hence O(p^2). Only the coefficient vector and a few scalars are stored, so space is O(p).",
        uses: [
            "Linear prediction and speech coding",
            "Fitting autoregressive models in time-series analysis",
            "Fast solution of Toeplitz systems",
        ],
        references: [
            "Levinson, The Wiener RMS error criterion in filter design and prediction, 1947",
            "Durbin, The fitting of time-series models, Revue de l'Institut International de Statistique 1960",
        ],
        workedExample:
            "For r = (1, 0.5), the reflection coefficient is 0.5, so the AR(1) coefficient is 0.5 and the error drops from 1 to 0.75. The Yule-Walker equation phi times r0 equals r1 gives the same value.",
    },
    id: "levinson-durbin",
    name: "Levinson-Durbin Recursion",
    category: "statistics-probability",
    complexity: { time: "O(p^2)", space: "O(p)" },
    defaultInput: { autocovariance: [4, 2, 1, 0.5] },
    visualType: "array",
    run,
    pseudocode: [
        "read the autocovariances r0 through rp",
        "initialize the coefficients to a0 = 1 and the prediction error to r0",
        "for each order m from 1 to p update from order m-1",
        "compute the accumulator r_m minus the dot product of current coefficients with lagged autocovariances, then divide by the error to get reflection k_m",
        "set a_m to k_m and update each earlier a_j to a_j minus k_m times a_{m-j}",
        "shrink the prediction error to the old error times 1 minus k_m squared",
        "record the coefficients, reflection coefficient, and error at this order",
        "done: report the final AR coefficients and prediction error",
    ],
};

export default module;
