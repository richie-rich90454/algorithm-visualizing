/**
 * ring-attention.ts - Ring Attention for Sequence Parallelism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Attention is usually computed against every key, but the key and value
 * tensors may not fit on one device. Ring attention splits the sequence across
 * devices: each device keeps one query block and starts with its own key/value
 * block, computes attention for its queries against that block, then passes the
 * block to its neighbor around a ring while receiving the next one. After as
 * many steps as devices, every query block has seen every key block exactly
 * once. The running maximum and denominator of an online softmax rescale the
 * partial output, so the final result equals full attention exactly, not an
 * approximation, and the communication overlaps with the computation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(tokens^2 * dim) total work, O(tokens * dim) per device per step
 *   Space: O(tokens * dim) for the queries, keys, values, and outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per query token, columns for the held key block, the running
 *     maximum, and the softmax denominator.
 *   - The active device's rows are yellow; finished rows are green.
 *   - Metadata reports which key block each device holds and the final outputs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type Matrix = number[][];
export type Vector = number[];

function dot(a: Vector, b: Vector): number {
    let total = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) total += (a[i] ?? 0) * (b[i] ?? 0);
    return total;
}

interface AttentionState {
    m: number;
    l: number;
    acc: Vector;
}

/** One online-softmax update with a new score and its value vector. */
export function updateState(state: AttentionState, score: number, value: Vector): AttentionState {
    const m = Math.max(state.m, score);
    const correction = state.m === -Infinity ? 0 : Math.exp(state.m - m);
    const weight = Math.exp(score - m);
    return {
        m,
        l: state.l * correction + weight,
        acc: state.acc.map((entry, index) => entry * correction + weight * (value[index] ?? 0)),
    };
}

function emptyState(dim: number): AttentionState {
    return { m: -Infinity, l: 0, acc: Array.from({ length: dim }, () => 0) };
}

/** Exact ring attention: device d processes key blocks d, d+1, ... modulo P. */
export function ringAttention(queries: Matrix, keys: Matrix, values: Matrix, devices: number): Matrix {
    const tokens = queries.length;
    const dim = queries[0]?.length ?? 0;
    const deviceCount = Math.max(1, Math.min(devices, tokens));
    const blockSize = Math.ceil(tokens / deviceCount);
    const scale = 1 / Math.sqrt(Math.max(1, dim));
    const states: AttentionState[][] = [];
    for (let device = 0; device < deviceCount; device += 1) {
        const start = device * blockSize;
        const end = Math.min(tokens, start + blockSize);
        states.push(Array.from({ length: Math.max(0, end - start) }, () => emptyState(dim)));
    }
    for (let step = 0; step < deviceCount; step += 1) {
        for (let device = 0; device < deviceCount; device += 1) {
            const keyBlock = (device + step) % deviceCount;
            const keyStart = keyBlock * blockSize;
            const keyEnd = Math.min(tokens, keyStart + blockSize);
            const queryStart = device * blockSize;
            for (let key = keyStart; key < keyEnd; key += 1) {
                for (let local = 0; local < states[device]!.length; local += 1) {
                    const queryIndex = queryStart + local;
                    const score = dot(queries[queryIndex] ?? [], keys[key] ?? []) * scale;
                    states[device]![local] = updateState(states[device]![local]!, score, values[key] ?? []);
                }
            }
        }
    }
    const outputs: Matrix = Array.from({ length: tokens }, () => Array.from({ length: dim }, () => 0));
    states.forEach((deviceStates, device) => {
        deviceStates.forEach((state, local) => {
            const queryIndex = device * blockSize + local;
            outputs[queryIndex] = state.acc.map((entry) => (state.l > 0 ? entry / state.l : 0));
        });
    });
    return outputs;
}

const DEFAULT_QUERIES: Matrix = [
    [1, 0],
    [0, 1],
    [1, 1],
    [0.5, -1],
];
const DEFAULT_KEYS: Matrix = [
    [1, 1],
    [0, 1],
    [-1, 0],
    [1, -0.5],
];
const DEFAULT_VALUES: Matrix = [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, -1],
];

interface ViewState {
    held: number[];
    states: AttentionState[][];
    activeDevice: number;
    finished: boolean;
}

/** One row per query token: held key block, running max, denominator. */
function makeCells(view: ViewState, blockSize: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    view.states.forEach((deviceStates, device) => {
        deviceStates.forEach((state, local) => {
            const row = device * blockSize + local;
            const values: Array<string | number> = [
                `kv${view.held[device] ?? 0}`,
                state.m === -Infinity ? "-" : state.m.toFixed(3),
                state.l.toFixed(3),
            ];
            values.forEach((value, col) => {
                let stateName: EntityState = "idle";
                if (view.finished) stateName = "sorted";
                else if (device === view.activeDevice) stateName = "comparing";
                else stateName = "visited";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: String(value),
                    value,
                    state: stateName,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, device, query: row },
                });
            });
        });
    });
    return entities;
}

/** The ring attention generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        devices?: number;
        queries?: Matrix;
        keys?: Matrix;
        values?: Matrix;
    } | null) ?? {};
    const queries = Array.isArray(task.queries) && task.queries.length > 0 ? task.queries : DEFAULT_QUERIES;
    const keys = Array.isArray(task.keys) && task.keys.length > 0 ? task.keys : DEFAULT_KEYS;
    const values = Array.isArray(task.values) && task.values.length > 0 ? task.values : DEFAULT_VALUES;
    const tokens = queries.length;
    const dim = queries[0]?.length ?? 0;
    const deviceCount = Math.max(1, Math.min(typeof task.devices === "number" ? Math.floor(task.devices) : 2, tokens));
    const blockSize = Math.ceil(tokens / deviceCount);
    const scale = 1 / Math.sqrt(Math.max(1, dim));

    const states: AttentionState[][] = [];
    for (let device = 0; device < deviceCount; device += 1) {
        const start = device * blockSize;
        const count = Math.max(0, Math.min(tokens, start + blockSize) - start);
        states.push(Array.from({ length: count }, () => emptyState(dim)));
    }
    const held = Array.from({ length: deviceCount }, () => 0);
    let step = 0;
    let activeDevice = -1;
    let finished = false;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[] | number[][]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells({ held, states, activeDevice, finished }, blockSize),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: tokens,
            cols: 3,
            tokens,
            dim,
            devices: deviceCount,
            blockSize,
            held: [...held],
            ...extra,
        },
    });

    yield frame(`Split ${tokens} tokens into ${deviceCount} query blocks of at most ${blockSize}.`, 0);
    for (let device = 0; device < deviceCount; device += 1) held[device] = device;
    yield frame("Each device starts with its own key/value block.", 1);

    for (let ringStep = 0; ringStep < deviceCount; ringStep += 1) {
        yield frame(`Ring step ${ringStep + 1} of ${deviceCount}: every device holds one key/value block.`, 2);
        for (let device = 0; device < deviceCount; device += 1) {
            activeDevice = device;
            const keyBlock = held[device]!;
            const keyStart = keyBlock * blockSize;
            const keyEnd = Math.min(tokens, keyStart + blockSize);
            const scores: number[] = [];
            for (let key = keyStart; key < keyEnd; key += 1) {
                for (let local = 0; local < states[device]!.length; local += 1) {
                    const queryIndex = device * blockSize + local;
                    scores.push(dot(queries[queryIndex] ?? [], keys[key] ?? []) * scale);
                }
            }
            yield frame(
                `Device ${device} scores its queries against key block ${keyBlock}.`,
                3,
                { scores: scores.map((score) => Number(score.toFixed(4))) },
            );

            for (let key = keyStart; key < keyEnd; key += 1) {
                for (let local = 0; local < states[device]!.length; local += 1) {
                    const queryIndex = device * blockSize + local;
                    const score = dot(queries[queryIndex] ?? [], keys[key] ?? []) * scale;
                    states[device]![local] = updateState(states[device]![local]!, score, values[key] ?? []);
                }
            }
            const deviceStates = states[device]!;
            const runningMax = deviceStates.length
                ? Math.max(...deviceStates.map((state) => (state.m === -Infinity ? 0 : state.m)))
                : 0;
            yield frame(
                `Device ${device} raises its running maximum and rescales the accumulator; max is now ${runningMax.toFixed(3)}.`,
                4,
                { runningMax },
            );
            const denominator = deviceStates.reduce((sum, state) => sum + state.l, 0);
            yield frame(
                `Device ${device} adds the new exponentials and weighted values; denominator is ${denominator.toFixed(3)}.`,
                5,
                { denominator },
            );
        }
        for (let device = 0; device < deviceCount; device += 1) held[device] = (held[device]! + 1) % deviceCount;
        yield frame("Pass each key/value block to the next device around the ring.", 6);
    }

    activeDevice = -1;
    finished = true;
    const outputs = states.flatMap((deviceStates, device) =>
        deviceStates.map((state) => state.acc.map((entry) => (state.l > 0 ? entry / state.l : 0))),
    );
    for (let device = 0; device < deviceCount; device += 1) {
        yield frame(
            `Device ${device} normalizes its accumulator by its denominator to get its query outputs.`,
            7,
            { outputs },
        );
    }
    yield frame(
        `Done: every device saw all ${deviceCount} key blocks and holds the exact attention output for its queries.`,
        8,
        { outputs, exact: true },
    );
}

const module: AlgorithmModule = {
    id: "ring-attention",
    name: "Ring Attention",
    category: "parallel-distributed",
    complexity: { time: "O(tokens^2 * dim)", space: "O(tokens * dim)" },
    defaultInput: {
        devices: 2,
        queries: DEFAULT_QUERIES,
        keys: DEFAULT_KEYS,
        values: DEFAULT_VALUES,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the sequence into one query block per device",
        "each device starts with its own key/value block",
        "for step 1 to number of devices:",
        "each device attends its queries to the held key/value block",
        "update the running maximum and rescale the accumulator",
        "add the new exponentials and weighted values",
        "pass the key/value block to the next device around the ring",
        "normalize each accumulator by its denominator",
        "done: every device holds the exact attention output for its queries",
    ],
    education: {
        intuition:
            "Attention needs every query to look at every key, but the keys can be too large to hold in one place. Ring attention turns that into a relay: each device computes a partial answer with the keys it currently holds, then passes the keys on and receives the next block. The online softmax lets a partial answer be corrected when a larger score appears, so the relay produces exactly the same numbers as computing attention all at once.",
        invariants: [
            "After s steps each device has processed exactly s key blocks.",
            "The rescaling factor exp(m_old - m_new) keeps the accumulated sum equal to the sum over all processed keys.",
            "After as many steps as devices every query block has processed every key block once.",
            "The final output equals full softmax attention up to floating-point rounding.",
        ],
        correctness:
            "The online softmax maintains acc = sum_j exp(score_j - m) v_j and l = sum_j exp(score_j - m) for the running maximum m. When a larger score arrives, both acc and l are multiplied by exp(m_old - m_new), which is exactly the factor needed to express the same sums with the new maximum, so no information is lost. After all key blocks have passed every device, these sums range over every key, and dividing acc by l is the softmax-weighted average. The ring schedule gives device d the blocks d, d+1, ... modulo P, which is a permutation of all blocks.",
        complexityRationale:
            "Each of the P devices processes all T keys against its T/P queries with d-dimensional vectors, so total work is O(T^2 * d) and each device does O(T^2 * d / P) with O(T * d) memory. Communication is P ring steps of one key/value block each.",
        uses: [
            "Training and serving long-context transformers across many devices",
            "Any distributed setting where the key/value cache exceeds one device memory",
            "Teaching online softmax and communication-computation overlap",
        ],
        references: [
            "Liu, Zaharia and Abbeel, Ring Attention with Blockwise Transformers for Near-Infinite Context, 2023",
            "Milakov and Gimelshein, Online Normalizer Calculation for Softmax, 2018",
            "Dao, FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness, 2022",
        ],
        workedExample:
            "With four tokens, two dimensions, and two devices, device 0 owns queries 0 and 1 and device 1 owns queries 2 and 3. In step one device 0 attends keys 0 and 1 while device 1 attends keys 2 and 3; then the blocks rotate. In step two device 0 sees keys 2 and 3 and device 1 sees keys 0 and 1, so each query has been compared with all four keys, and dividing the accumulator by the denominator gives the same answer as a single full attention pass.",
    },
};

export default module;
