/**
 * error-correcting-output-codes.ts - ECOC Multiclass Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Error-correcting output codes turn one multiclass problem into many binary
 * problems. Every class gets a codeword of +1 and -1 bits, one bit per binary
 * classifier. A new point is pushed through all classifiers to form a received
 * word, and the class whose codeword is closest in Hamming distance wins. When
 * the codewords are far apart, a few flipped bits still decode correctly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L * k * d) to train and O(L * k) to decode
 *   Space: O(k * L) for the code matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per entry of the code matrix, plus a received-word row.
 *   - The column being trained and the decoded row are highlighted.
 *   - Meta carries the predicted word, Hamming distances, and decoded class.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

function centroid(points: Point[]): Point | null {
    if (points.length === 0) {
        return null;
    }
    let sx = 0;
    let sy = 0;
    for (const point of points) {
        sx += point[0];
        sy += point[1];
    }
    return [sx / points.length, sy / points.length];
}

function squaredDistance(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** Build cells for the code matrix plus the received-word row. */
function makeEntities(
    codeMatrix: number[][],
    received: number[],
    state: { column?: number; row?: number; received?: boolean } = {},
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    codeMatrix.forEach((row, r) => {
        row.forEach((bit, c) => {
            let cellState: EntityState = "idle";
            if (state.row === r) {
                cellState = "sorted";
            } else if (state.column === c) {
                cellState = "comparing";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: bit > 0 ? "+" : "-",
                value: bit,
                state: cellState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, column: c, received: false },
            });
        });
    });
    if (received.length > 0) {
        received.forEach((bit, c) => {
            entities.push({
                id: `cell-${codeMatrix.length}-${c}`,
                type: "cell" as const,
                label: bit > 0 ? "+" : "-",
                value: bit,
                state: (state.received && state.column === c ? "highlight" : "active") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: codeMatrix.length, column: c, received: true },
            });
        });
    }
    return entities;
}

function hammingDistance(a: number[], b: number[]): number {
    let distance = 0;
    const length = Math.min(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) {
            distance += 1;
        }
    }
    return distance + Math.abs(a.length - b.length);
}

/** The ECOC generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as
        | { classMeans?: Point[]; codeMatrix?: number[][]; testPoints?: Point[] }
        | null) ?? {};
    const classMeans: Point[] = task.classMeans ?? [
        [0, 0],
        [3, 1],
        [1, 4],
        [5, 3],
    ];
    const codeMatrix: number[][] = task.codeMatrix ?? [
        [1, -1, -1, -1, 1, 1],
        [-1, 1, -1, -1, 1, -1],
        [-1, -1, 1, -1, -1, 1],
        [-1, -1, -1, 1, -1, -1],
    ];
    const testPoints: Point[] = task.testPoints ?? [
        [0, 0],
        [3, 1],
        [1, 4],
        [5, 3],
    ];
    const classes = codeMatrix.length;
    const columns = codeMatrix.reduce((max, row) => Math.max(max, row.length), 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(codeMatrix, []),
        edges: [],
        description: `ECOC with ${classes} classes and ${columns} binary columns over ${classMeans.length} class means.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { phase: "setup", classes, columns, codeMatrix: codeMatrix.map((row) => [...row]) },
    };
    step += 1;

    const plusCentroids: Array<Point | null> = [];
    const minusCentroids: Array<Point | null> = [];
    for (let c = 0; c < columns; c += 1) {
        const plus: Point[] = [];
        const minus: Point[] = [];
        for (let r = 0; r < classes; r += 1) {
            const mean = classMeans[r] ?? [0, 0];
            if ((codeMatrix[r]?.[c] ?? 0) > 0) {
                plus.push(mean);
            } else {
                minus.push(mean);
            }
        }
        const plusCenter = centroid(plus);
        const minusCenter = centroid(minus);
        plusCentroids.push(plusCenter);
        minusCentroids.push(minusCenter);
        yield {
            stepNumber: step,
            entities: makeEntities(codeMatrix, [], { column: c }),
            edges: [],
            description: `Trained column ${c}: plus group ${plus.length} classes at ${plusCenter ? `(${plusCenter[0].toFixed(2)}, ${plusCenter[1].toFixed(2)})` : "none"}, minus group ${minus.length} classes at ${minusCenter ? `(${minusCenter[0].toFixed(2)}, ${minusCenter[1].toFixed(2)})` : "none"}.`,
            codeLineNumber: 1,
            layout: "matrix",
            meta: { phase: "train", column: c, plusCenter, minusCenter },
        };
        step += 1;
    }

    let lastDecoded = -1;
    let lastReceived: number[] = [];
    let lastDistances: number[] = [];
    for (let p = 0; p < testPoints.length; p += 1) {
        const point = testPoints[p] ?? [0, 0];
        const received: number[] = [];
        for (let c = 0; c < columns; c += 1) {
            const plusCenter = plusCentroids[c];
            const minusCenter = minusCentroids[c];
            let bit = 1;
            if (!plusCenter) {
                bit = -1;
            } else if (minusCenter) {
                bit = squaredDistance(point, plusCenter) <= squaredDistance(point, minusCenter) ? 1 : -1;
            }
            received.push(bit);
        }
        lastReceived = received;
        yield {
            stepNumber: step,
            entities: makeEntities(codeMatrix, received, { received: true }),
            edges: [],
            description: `Test point ${p} at (${point[0]}, ${point[1]}) produces the received word [${received.map((b) => (b > 0 ? "+" : "-")).join(" ")}].`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: { phase: "predict", pointIndex: p, received: [...received] },
        };
        step += 1;

        const distances = codeMatrix.map((row) => hammingDistance(received, row));
        lastDistances = distances;
        let decoded = 0;
        for (let r = 1; r < distances.length; r += 1) {
            if ((distances[r] ?? Infinity) < (distances[decoded] ?? Infinity)) {
                decoded = r;
            }
        }
        lastDecoded = decoded;
        yield {
            stepNumber: step,
            entities: makeEntities(codeMatrix, received, { row: decoded }),
            edges: [],
            description: `Hamming distances to the codewords are [${distances.join(", ")}]; class ${decoded} is closest.`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { phase: "distance", pointIndex: p, distances: [...distances], best: decoded },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(codeMatrix, received, { row: decoded }),
            edges: [],
            description: `Decoded test point ${p} to class ${decoded} with distance ${distances[decoded]}.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { phase: "decode", pointIndex: p, decoded, distance: distances[decoded] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(codeMatrix, lastReceived, { row: lastDecoded }),
        edges: [],
        description: `Finished: the last point decoded to class ${lastDecoded} with distances [${lastDistances.join(", ")}].`,
        codeLineNumber: 5,
        layout: "matrix",
        meta: {
            phase: "done",
            classes,
            columns,
            codeMatrix: codeMatrix.map((row) => [...row]),
            decoded: lastDecoded,
            received: [...lastReceived],
        },
    };
}

/** The ECOC module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of asking one classifier to pick among ten classes, ask ten yes-or-no questions and let each class answer them with a distinctive pattern. A new example collects the answers into a word, and you match that word to the closest pattern. Because the patterns are deliberately spread out, a couple of wrong answers usually still land nearest to the right class.",
        invariants: [
            "Every class owns exactly one codeword row of length L.",
            "Column j is a binary problem that puts some classes in the plus group and the rest in the minus group.",
            "Decoding always returns the class with the smallest Hamming distance, breaking ties by the lower class index.",
        ],
        correctness:
            "For a fixed received word, the Hamming distance to a codeword counts disagreeing bits, which is exactly the number of binary decisions that would have to flip for that class to be the answer. Taking the minimum therefore returns the maximum-likelihood class under a symmetric independent bit-flip model. If the true codeword has minimum distance D from every other codeword, up to floor((D - 1)/2) flipped bits still leave the true class strictly closest, which is the classical error-correction guarantee.",
        complexityRationale:
            "Training L binary classifiers over k classes and d input dimensions costs O(L * k * d). Decoding compares the L-bit received word with k codewords, costing O(L * k). The code matrix itself needs O(k * L) storage.",
        uses: [
            "Multiclass classification with binary learners that only support two labels",
            "Combining many weak binary decisions into a robust label",
            "Designing class codes that tolerate noisy classifier outputs",
        ],
        references: [
            "T. G. Dietterich and G. Bakiri, Solving Multiclass Learning Problems via Error-Correcting Output Codes, JAIR, 1995",
            "S. B. Wicker, Error Control Systems for Digital Communication and Storage, 1995",
        ],
        workedExample:
            "With four classes and six columns, the first four columns are one-vs-rest and the last two split the classes in balanced pairs. The minimum Hamming distance between codewords is three, so a single flipped bit never moves a word closer to the wrong class. Decoding a received word compares it with all four rows and keeps the smallest count of disagreements.",
    },
    id: "error-correcting-output-codes",
    name: "Error-Correcting Output Codes",
    category: "ml-ai",
    complexity: { time: "O(L * k * d)", space: "O(k * L)" },
    defaultInput: {
        classMeans: [
            [0, 0],
            [3, 1],
            [1, 4],
            [5, 3],
        ],
        codeMatrix: [
            [1, -1, -1, -1, 1, 1],
            [-1, 1, -1, -1, 1, -1],
            [-1, -1, 1, -1, -1, 1],
            [-1, -1, -1, 1, -1, -1],
        ],
        testPoints: [
            [0, 0],
            [3, 1],
            [1, 4],
            [5, 3],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "given k classes and an L-column binary code matrix",
        "for each column train a binary classifier separating +1 from -1 classes",
        "predict a bit for the test point with every column classifier",
        "assemble the predicted word and compare it with each class codeword",
        "decode to the class with the smallest Hamming distance",
        "done: report the predicted word and the decoded class",
    ],
};

export default module;
