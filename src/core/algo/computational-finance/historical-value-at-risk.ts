/**
 * historical-value-at-risk.ts - Historical Value at Risk
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Estimates the loss on a portfolio from a sample of historical returns. The
 * returns are sorted from worst to best; the loss at the chosen confidence is
 * read at the tail index, and the expected shortfall averages the losses at or
 * beyond that index. Because the method makes no distributional assumption, it
 * captures fat tails and skew exactly as they appear in the sample.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with the insertion sort shown (O(n log n) with a fast sort)
 *   Space: O(n) for the sorted copy and bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each return is a bar; the element being inserted is YELLOW.
 *   - The tail bars that drive VaR and the shortfall are RED at the end.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    returns?: number[];
    portfolio?: number;
    confidence?: number;
}

/** Bars for the working array; the tail is highlighted once the sort is done. */
function makeBars(
    values: number[],
    current: number,
    done: boolean,
    cutIndex: number,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState;
        if (done) state = index <= cutIndex ? "error" : "sorted";
        else if (index === current) state = "comparing";
        else state = "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${(value * 100).toFixed(2)}%`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, ret: value },
        };
    });
}

/** The historical VaR generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const sample =
        Array.isArray(task.returns) && task.returns.length > 0
            ? task.returns.map((r) => Number(r))
            : [
                  -0.021, 0.012, -0.008, 0.004, -0.035, 0.019, -0.012, 0.007, -0.005, 0.015, -0.017,
                  0.003, -0.026, 0.011, -0.002, 0.009, -0.009, 0.001, -0.014, 0.006,
              ];
    const portfolio = Number.isFinite(task.portfolio)
        ? Math.max(1, Number(task.portfolio))
        : 1_000_000;
    const confidence = Number.isFinite(task.confidence)
        ? Math.min(0.999, Math.max(0.5, Number(task.confidence)))
        : 0.95;
    const values = [...sample];
    const n = values.length;
    const tailCount = Math.max(0, Math.floor((1 - confidence) * n));
    const cutIndex = Math.min(tailCount, n - 1);
    let step = 0;

    const frame = (
        current: number,
        done: boolean,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, current, done, cutIndex),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            n,
            portfolio,
            confidence,
            tailCount,
            cutIndex,
            sorted: [...values],
            varValue: 0,
            expectedShortfall: 0,
            ...extra,
        },
    });

    yield frame(
        -1,
        false,
        `Historical sample of ${n} returns; portfolio ${portfolio} at confidence ${confidence}.`,
        0,
    );
    step += 1;
    yield frame(-1, false, "Copy the returns and sort them from worst to best.", 1);
    step += 1;

    for (let i = 1; i < n; i += 1) {
        const key = values[i] ?? 0;
        let j = i - 1;
        while (j >= 0 && (values[j] ?? 0) > key) {
            (values as number[])[j + 1] = values[j] ?? 0;
            j -= 1;
        }
        (values as number[])[j + 1] = key;
        yield frame(
            i,
            false,
            `Insert ${(key * 100).toFixed(2)}% into the sorted prefix; worst so far ${((values[0] ?? 0) * 100).toFixed(2)}%.`,
            2,
        );
        step += 1;
    }

    yield frame(n, true, `Tail count = floor((1 - ${confidence}) x ${n}) = ${tailCount}.`, 3);
    step += 1;
    yield frame(n, true, `Cut index = ${cutIndex}, the ${cutIndex + 1} worst return(s).`, 4);
    step += 1;

    const varValue = -(values[cutIndex] ?? 0) * portfolio;
    yield frame(
        n,
        true,
        `VaR = -(${((values[cutIndex] ?? 0) * 100).toFixed(2)}%) x ${portfolio} = ${varValue.toFixed(2)}.`,
        5,
        { varValue },
    );
    step += 1;

    const tail = values.slice(0, cutIndex + 1);
    const tailMean = tail.reduce((s, x) => s + x, 0) / tail.length;
    const expectedShortfall = -tailMean * portfolio;
    yield frame(
        n,
        true,
        `Expected shortfall = -mean of the worst ${tail.length} returns x ${portfolio} = ${expectedShortfall.toFixed(2)}.`,
        6,
        { varValue, expectedShortfall },
    );
    step += 1;

    yield frame(
        n,
        true,
        `Final: VaR ${varValue.toFixed(2)}, expected shortfall ${expectedShortfall.toFixed(2)}.`,
        7,
        { varValue, expectedShortfall },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Value at risk asks a simple question: over the worst few percent of days, how much could the portfolio lose? If you line up every historical return from worst to best, the answer is the return at the matching percentile. Expected shortfall goes one step further and asks how bad the losses are on average once you are already past that line, which is why it is preferred when the tail is fat.",
        invariants: [
            "The working array is a permutation of the input sample.",
            "After each insertion the processed prefix is sorted.",
            "The expected shortfall is never below the value at risk.",
        ],
        correctness:
            "Insertion sort maintains a sorted prefix and inserts the next element in its place, so after n-1 passes the whole array is sorted and the k-th element is the k-th smallest return. The empirical loss quantile at confidence c is minus that return times the portfolio, and the expected shortfall is minus the average of returns at or below it times the portfolio. Both are direct sample estimators of the corresponding tail quantities.",
        complexityRationale:
            "Insertion sort scans and shifts within the sorted prefix for each element, which is quadratic in the worst case. The bars and the sorted copy each hold n values. A library sort would reduce the time to O(n log n) without changing the space.",
        uses: [
            "Daily risk reporting for a trading book",
            "Backtesting tail-loss models against realized returns",
            "Regulatory capital estimates that require an expected shortfall",
        ],
        references: [
            "Morgan, RiskMetrics Technical Document, historical simulation section",
            "Jorion, Value at Risk: The New Benchmark for Managing Financial Risk",
            "Rockafellar and Uryasev, Optimization of Conditional Value-at-Risk, Journal of Risk, 2000",
        ],
        workedExample:
            "With 20 returns and 95 percent confidence, the tail count is floor(0.05 x 20) = 1, so the cut index is 1 and two worst returns are averaged. If the worst returns are -3.5 percent and -2.6 percent, VaR on a million-dollar portfolio is 35,000 and the expected shortfall is 30,500.",
    },
    id: "historical-value-at-risk",
    name: "Historical Value at Risk",
    category: "computational-finance",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        returns: [
            -0.021, 0.012, -0.008, 0.004, -0.035, 0.019, -0.012, 0.007, -0.005, 0.015, -0.017,
            0.003, -0.026, 0.011, -0.002, 0.009, -0.009, 0.001, -0.014, 0.006,
        ],
        portfolio: 1_000_000,
        confidence: 0.95,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the return sample, portfolio value, and confidence level",
        "copy the returns and sort them from worst to best",
        "for each position i, insert returns[i] into the sorted prefix",
        "set the tail count to floor((1 - confidence) times n)",
        "set the cut index to the tail count, capped at the last position",
        "set VaR to minus the return at the cut index times the portfolio value",
        "set expected shortfall to minus the mean of returns 0 through the cut index, times the portfolio value",
        "done: report VaR and expected shortfall",
    ],
};

export default module;
