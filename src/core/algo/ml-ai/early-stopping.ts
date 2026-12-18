/**
 * early-stopping.ts - Early Stopping with Patience
 *
 * A two-parameter least-squares line is trained by gradient descent while a
 * held-out validation set is monitored. Whenever the validation loss improves,
 * the current weights are saved and the patience counter resets; otherwise the
 * counter grows and training stops once it reaches the limit. The final model
 * is the best one seen, not the last one.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function losses(points: Point[], w: number, b: number): number {
    let total = 0;
    for (const [x, y] of points) {
        const error = w * x + b - y;
        total += error * error;
    }
    return total / Math.max(1, points.length);
}

function makeBars(
    history: number[],
    bestEpoch: number,
    current: number,
    done: boolean,
): VisualEntity[] {
    return history.map((value, index) => {
        let state: EntityState = "idle";
        if (done && index === bestEpoch) {
            state = "pivot";
        } else if (!done && index === current) {
            state = "active";
        } else if (index === bestEpoch) {
            state = "sorted";
        }
        return {
            id: `epoch-${index}`,
            type: "bar" as const,
            label: value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { epoch: index, loss: value, best: index === bestEpoch },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            train?: Point[];
            validation?: Point[];
            learningRate?: number;
            patience?: number;
            maxEpochs?: number;
        } | null) ?? {};
    const train: Point[] = task.train ?? [
        [0, 1],
        [1, 3],
        [2, 5],
        [3, 7],
    ];
    const validation: Point[] = task.validation ?? [
        [0.5, 2],
        [1.5, 4],
        [2.5, 6],
    ];
    const learningRate =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.05;
    const patience = Math.max(1, Math.floor(typeof task.patience === "number" ? task.patience : 3));
    const maxEpochs = Math.min(
        1000,
        Math.max(1, Math.floor(typeof task.maxEpochs === "number" ? task.maxEpochs : 30)),
    );
    const tolerance = 1e-9;

    let w = 0;
    let b = 0;
    const history: number[] = [losses(validation, w, b)];
    let bestVal = history[0] ?? 0;
    let bestEpoch = 0;
    let bestW = w;
    let bestB = b;
    let wait = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(history, bestEpoch, 0, false),
        edges: [],
        description: `Start with zero weights; initial validation loss is ${(history[0] ?? 0).toFixed(4)} and patience is ${patience}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            epoch: 0,
            w,
            b,
            trainLoss: Number(losses(train, w, b).toFixed(6)),
            valLoss: Number((history[0] ?? 0).toFixed(6)),
            bestValLoss: Number(bestVal.toFixed(6)),
            bestEpoch,
            wait,
        },
    };
    step += 1;

    for (let epoch = 1; epoch <= maxEpochs; epoch += 1) {
        let dw = 0;
        let db = 0;
        for (const [x, y] of train) {
            const error = w * x + b - y;
            dw += 2 * error * x;
            db += 2 * error;
        }
        const count = Math.max(1, train.length);
        w -= (learningRate * dw) / count;
        b -= (learningRate * db) / count;

        yield {
            stepNumber: step,
            entities: makeBars(history, bestEpoch, epoch, false),
            edges: [],
            description: `Epoch ${epoch}: gradient step gives w = ${w.toFixed(4)}, b = ${b.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                epoch,
                w,
                b,
                trainLoss: Number(losses(train, w, b).toFixed(6)),
                valLoss: Number(losses(validation, w, b).toFixed(6)),
                bestValLoss: Number(bestVal.toFixed(6)),
                bestEpoch,
                wait,
            },
        };
        step += 1;

        const valLoss = losses(validation, w, b);
        const trainLoss = losses(train, w, b);
        history.push(valLoss);
        const improved = valLoss < bestVal - tolerance;
        if (improved) {
            bestVal = valLoss;
            bestEpoch = epoch;
            bestW = w;
            bestB = b;
            wait = 0;
        } else {
            wait += 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(history, bestEpoch, epoch, false),
            edges: [],
            description: `Epoch ${epoch} losses: train ${trainLoss.toFixed(4)}, validation ${valLoss.toFixed(4)}; best is ${bestVal.toFixed(4)} at epoch ${bestEpoch}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                epoch,
                w,
                b,
                trainLoss: Number(trainLoss.toFixed(6)),
                valLoss: Number(valLoss.toFixed(6)),
                bestValLoss: Number(bestVal.toFixed(6)),
                bestEpoch,
                wait,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(history, bestEpoch, epoch, false),
            edges: [],
            description: improved
                ? `Validation improved, so the weights are saved and patience resets to zero.`
                : `No improvement, so patience rises to ${wait} of ${patience}.`,
            codeLineNumber: improved ? 3 : 4,
            layout: "array",
            meta: {
                epoch,
                w,
                b,
                valLoss: Number(valLoss.toFixed(6)),
                bestValLoss: Number(bestVal.toFixed(6)),
                bestEpoch,
                wait,
                improved,
            },
        };
        step += 1;

        if (wait >= patience) {
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(history, bestEpoch, bestEpoch, true),
        edges: [],
        description: `Early stopping restored the weights from epoch ${bestEpoch} with validation loss ${bestVal.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            epoch: history.length - 1,
            w: bestW,
            b: bestB,
            bestValLoss: Number(bestVal.toFixed(6)),
            bestEpoch,
            wait,
            stopped: wait >= patience,
            history: history.map((value) => Number(value.toFixed(6))),
        },
    };
}

/** The early stopping module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A model that keeps training can start memorizing its training set while doing worse on new data. Early stopping watches a validation set and keeps a snapshot of the best model so far. If the validation loss fails to improve for a fixed number of epochs, called the patience, training halts and the best snapshot is restored.",
        invariants: [
            "The saved validation loss is the smallest seen so far.",
            "The patience counter is zero exactly after an improvement and grows by one otherwise.",
            "The restored weights are the ones from the best epoch, not the final epoch.",
        ],
        correctness:
            "The validation loss history is a deterministic function of the training trajectory. By induction, bestVal always equals the minimum of the history and bestEpoch is an index attaining it. Training stops only when patience consecutive epochs have failed to beat that minimum, so no epoch in the stopped tail could have been the best. Restoring the snapshot therefore returns the model with the lowest observed validation loss.",
        complexityRationale:
            "Each epoch passes over the training and validation sets once, so time is O(epochs * (nTrain + nVal)). The validation history and the two weight snapshots use O(epochs) space.",
        uses: [
            "Regularizing neural networks without an explicit penalty",
            "Choosing the number of boosting rounds or trees",
            "Cheap model selection when a validation split is available",
        ],
        references: [
            "Prechelt, Early Stopping - But When?, 1998",
            "Goodfellow, Bengio, and Courville, Deep Learning, Chapter 7, 2016",
        ],
        workedExample:
            "On a clean line the validation loss falls for many epochs, but the improvements eventually become smaller than the tolerance. After three such epochs the patience counter reaches its limit, training stops, and the weights from the last improving epoch are restored even though the final epoch had slightly different weights.",
    },
    id: "early-stopping",
    name: "Early Stopping",
    category: "ml-ai",
    complexity: { time: "O(epochs * (nTrain + nVal))", space: "O(epochs)" },
    defaultInput: {
        train: [
            [0, 1],
            [1, 3],
            [2, 5],
            [3, 7],
        ],
        validation: [
            [0.5, 2],
            [1.5, 4],
            [2.5, 2],
        ],
        learningRate: 0.05,
        patience: 3,
        maxEpochs: 30,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize weights to zero and record the first validation loss",
        "for each epoch take a gradient step on the training set",
        "compute the training and validation losses",
        "if the validation loss improves, save the weights and reset the patience counter",
        "otherwise increase the counter and stop once it reaches the patience limit",
        "done: restore the best weights and report the best epoch",
    ],
};

export default module;
