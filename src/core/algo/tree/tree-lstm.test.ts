import { describe, expect, it } from "vitest";
import treeLstm from "./tree-lstm";

interface GateWeights {
    w: number;
    u: number;
    b: number;
}

interface Weights {
    input: GateWeights;
    forget: GateWeights;
    output: GateWeights;
    update: GateWeights;
}

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    words: Record<string, number>;
    weights: Weights;
}

/** Recursive re-implementation of the child-sum Tree-LSTM equations. */
function oracle(task: Task): Map<string, { h: number; c: number }> {
    const children = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent) {
            children.get(parent)!.push(id);
        }
    }
    const sigmoid = (v: number): number => 1 / (1 + Math.exp(-v));
    const state = new Map<string, { h: number; c: number }>();
    const visit = (id: string): void => {
        for (const child of children.get(id) ?? []) {
            visit(child);
        }
        const x = task.words[id] ?? 0;
        const kids = children.get(id) ?? [];
        const hSum = kids.reduce((sum, child) => sum + state.get(child)!.h, 0);
        const i = sigmoid(task.weights.input.w * x + task.weights.input.u * hSum + task.weights.input.b);
        const o = sigmoid(task.weights.output.w * x + task.weights.output.u * hSum + task.weights.output.b);
        let cellSum = 0;
        for (const child of kids) {
            const f = sigmoid(
                task.weights.forget.w * x + task.weights.forget.u * state.get(child)!.h + task.weights.forget.b,
            );
            cellSum += f * state.get(child)!.c;
        }
        const u = Math.tanh(task.weights.update.w * x + task.weights.update.u * hSum + task.weights.update.b);
        const c = i * u + cellSum;
        const h = o * Math.tanh(c);
        state.set(id, { h, c });
    };
    for (const id of task.ids) {
        if (!task.parentMap[id]) {
            visit(id);
        }
    }
    return state;
}

function collect() {
    return [...treeLstm.run(treeLstm.defaultInput)];
}

describe("TreeLSTM", () => {
    it("matches an independent implementation of the recurrence", () => {
        const task = treeLstm.defaultInput as Task;
        const expected = oracle(task);
        const frames = collect().filter((frame) => frame.codeLineNumber === 6);
        expect(frames.length).toBe(task.ids.length);
        for (const frame of frames) {
            const id = frame.meta.node as string;
            expect(frame.meta.h as number).toBeCloseTo(expected.get(id)!.h, 5);
            expect(frame.meta.c as number).toBeCloseTo(expected.get(id)!.c, 5);
        }
        const last = collect().at(-1)!;
        expect(last.meta.h as number).toBeCloseTo(expected.get(last.meta.root as string)!.h, 5);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = treeLstm.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
