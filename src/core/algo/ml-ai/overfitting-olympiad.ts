/**
 * overfitting-olympiad.ts - Overfitting Olympiad
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A one-nearest-neighbor classifier memorizes its training set: every training
 * point is its own nearest neighbor, so the training score is a perfect 100%.
 * On held-out points it copies whichever noisy label happens to be closest and
 * scores far worse. The "olympiad" is the training set, and winning it proves
 * nothing about the exam that matters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m) for n queries against m training points
 *   Space: O(n + m) for the stored points and the displayed table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the training examples, row 1 the held-out examples.
 *   - Each cell reads x, the true label y, and the prediction y-hat.
 *   - Correct predictions are GREEN (sorted), wrong ones RED (error), and the
 *     example being classified is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    x: number;
    y: number;
}

/** Nearest training point by absolute distance, breaking ties by lower index. */
function nearest(x: number, train: Example[]): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < train.length; i += 1) {
        const point = train[i] as Example;
        const distance = Math.abs(point.x - x);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
        }
    }
    return best;
}

function makeCells(
    train: Example[],
    test: Example[],
    trainPred: number[],
    testPred: number[],
    activeRow: number,
    activeCol: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    train.forEach((point, i) => {
        const pred = trainPred[i] ?? 0;
        const state: EntityState =
            activeRow === 0 && activeCol === i
                ? "comparing"
                : pred === point.y
                  ? "sorted"
                  : "error";
        cells.push({
            id: `train-${i}`,
            type: "cell",
            label: `${point.x}: ${point.y}/${pred}`,
            value: point.y,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, x: point.x, y: point.y, prediction: pred },
        });
    });
    test.forEach((point, i) => {
        const pred = testPred[i] ?? 0;
        const state: EntityState =
            activeRow === 1 && activeCol === i
                ? "comparing"
                : pred === point.y
                  ? "sorted"
                  : "error";
        cells.push({
            id: `test-${i}`,
            type: "cell",
            label: `${point.x}: ${point.y}/${pred}`,
            value: point.y,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, x: point.x, y: point.y, prediction: pred },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            trainX?: number[];
            trainY?: number[];
            testX?: number[];
            testY?: number[];
        } | null) ?? {};
    const trainX = Array.isArray(task.trainX) ? task.trainX : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const trainY = Array.isArray(task.trainY) ? task.trainY : [0, 0, 0, 0, 1, 0, 1, 1, 0, 1];
    const testX = Array.isArray(task.testX) ? task.testX : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const testY = Array.isArray(task.testY) ? task.testY : [0, 0, 0, 0, 0, 1, 1, 1, 1, 1];
    const train: Example[] = trainX.map((x, i) => ({ x, y: trainY[i] ?? 0 }));
    const test: Example[] = testX.map((x, i) => ({ x, y: testY[i] ?? 0 }));

    const trueRule = (x: number): number => (x <= 5 ? 0 : 1);
    const trainPred = train.map((point) => (train[nearest(point.x, train)] as Example).y);
    const testPred = test.map((point) => (train[nearest(point.x, train)] as Example).y);
    const trainAccuracy =
        train.length === 0
            ? 0
            : trainPred.filter((pred, i) => pred === (train[i] as Example).y).length / train.length;
    const testAccuracy =
        test.length === 0
            ? 0
            : testPred.filter((pred, i) => pred === (test[i] as Example).y).length / test.length;
    const trueRuleAccuracy =
        test.length === 0
            ? 0
            : test.filter((point) => trueRule(point.x) === point.y).length / test.length;

    let step = 0;
    const snap = (
        line: number,
        description: string,
        activeRow: number,
        activeCol: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(train, test, trainPred, testPred, activeRow, activeCol),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid" as const,
        meta: {
            trainSize: train.length,
            testSize: test.length,
            trainAccuracy,
            testAccuracy,
            trueRuleAccuracy,
            ...meta,
        },
    });

    yield snap(0, `Training set of ${train.length} points; some labels are noise.`, -1, -1);
    step += 1;

    for (let i = 0; i < train.length; i += 1) {
        const point = train[i] as Example;
        const neighbor = nearest(point.x, train);
        yield snap(1, `Training point x=${point.x}: find its nearest neighbor.`, 0, i, {
            query: point.x,
            neighbor: neighbor,
        });
        step += 1;
        yield snap(
            2,
            `Nearest neighbor is itself (distance zero), so predict y=${trainPred[i]}.`,
            0,
            i,
            {
                query: point.x,
                prediction: trainPred[i] ?? 0,
            },
        );
        step += 1;
    }

    yield snap(
        3,
        `Training accuracy is ${(trainAccuracy * 100).toFixed(0)}%: a perfect score, guaranteed by memorization.`,
        -1,
        -1,
    );
    step += 1;

    for (let i = 0; i < test.length; i += 1) {
        const point = test[i] as Example;
        const neighbor = nearest(point.x, train);
        yield snap(
            4,
            `Held-out x=${point.x}: nearest training point is x=${(train[neighbor] as Example).x}, predict ${testPred[i]} (true ${point.y}).`,
            1,
            i,
            {
                query: point.x,
                neighbor: (train[neighbor] as Example).x,
                prediction: testPred[i] ?? 0,
            },
        );
        step += 1;
    }

    yield snap(
        5,
        `Done: train ${(trainAccuracy * 100).toFixed(0)}% versus test ${(testAccuracy * 100).toFixed(0)}%; the true rule scores ${(trueRuleAccuracy * 100).toFixed(0)}%.`,
        -1,
        -1,
        { done: true },
    );
}

const module: AlgorithmModule = {
    id: "overfitting-olympiad",
    name: "Overfitting Olympiad",
    category: "ml-ai",
    complexity: { time: "O(n * m)", space: "O(n + m)" },
    defaultInput: {
        trainX: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        trainY: [0, 0, 0, 0, 1, 0, 1, 1, 0, 1],
        testX: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        testY: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "collect a training set with labels, some of them noisy",
        "for each training point, predict the label of its nearest neighbor",
        "the nearest neighbor is the point itself, so every training prediction is exact",
        "report training accuracy: perfect",
        "for each held-out point, predict the label of its nearest training neighbor",
        "done: compare training accuracy with test accuracy and the true rule",
    ],
    education: {
        intuition:
            "Memorizing the answer key makes you look brilliant on the practice test. One-nearest-neighbor does exactly that: it stores every training point and echoes the closest stored label. Because a point is closest to itself, training error is zero by construction. Only fresh points reveal whether anything general was learned.",
        invariants: [
            "Every training point is predicted as itself, so training accuracy is always one with at least one point.",
            "The nearest neighbor is deterministic: ties go to the lowest index.",
            "Test accuracy depends only on the stored points, never on the training score.",
        ],
        correctness:
            "For a query x, the prediction is the label of the training point minimizing absolute distance to x. On the training set the query equals a stored point, whose distance is zero, the minimum possible, so the prediction equals its own label. On a held-out point the same rule applies honestly, and its accuracy is an unbiased estimate of how the memorizer generalizes. The true-rule column shows the accuracy a learner of the actual boundary would reach.",
        complexityRationale:
            "Each query scans all m training points once, so n queries cost O(n * m) time. Storing the points and the table takes O(n + m) space. Training is free in the sense that no parameters are fit, which is exactly why the model cannot smooth away label noise.",
        uses: [
            "Explaining the difference between training and generalization error",
            "Choosing models with a held-out or cross-validated score",
            "A baseline classifier on low-dimensional problems",
        ],
        references: [
            "Cover and Hart, Nearest Neighbor Pattern Classification, 1967",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, Chapter 2",
        ],
        workedExample:
            "Training labels are 0, 0, 0, 0, 1, 0, 1, 1, 0, 1 for x = 1 through 10. The held-out point x = 5 has true label 0 but its nearest training point is x = 5 with the noisy label 1, so it is misclassified. The training score is 10 out of 10 while the test score is 7 out of 10.",
    },
};

export default module;
