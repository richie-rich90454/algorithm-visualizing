import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./houdini-invariant-inference";

interface Task {
    states: number;
    transitions: number[][];
    init: number;
    property: number[];
    candidates: number[][];
}

function collect(task: unknown): VisualFrame[] {
    return [...mod.run(task)];
}

/** Independent oracle: iterate the same greatest-fixpoint definition directly. */
function oracle(task: Task): { invariant: number[]; proven: boolean } {
    let remaining = task.candidates.filter((candidate) => candidate.includes(task.init));
    let changed = true;
    while (changed) {
        changed = false;
        const all = () =>
            Array.from({ length: task.states }, (_, state) => state).filter((state) =>
                remaining.every((candidate) => candidate.includes(state)),
            );
        const current = new Set(all());
        for (const candidate of [...remaining]) {
            const witness = task.transitions.some(
                ([from, to]) =>
                    current.has(from) && candidate.includes(from) && !candidate.includes(to),
            );
            if (witness) {
                remaining = remaining.filter((entry) => entry !== candidate);
                changed = true;
            }
        }
    }
    const invariant = Array.from({ length: task.states }, (_, state) => state)
        .filter((state) => remaining.every((candidate) => candidate.includes(state)))
        .sort((a, b) => a - b);
    const property = new Set(task.property);
    return { invariant, proven: invariant.every((state) => property.has(state)) };
}

describe("Houdini Invariant Inference", () => {
    it("matches the oracle on the default system", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const expected = oracle(task);
        expect(last.meta["invariant"]).toEqual(expected.invariant);
        expect(last.meta["proven"]).toBe(expected.proven);
        expect(expected.proven).toBe(true);
    });

    it("matches the oracle on seeded random systems", () => {
        let seed = 31337;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 80; trial += 1) {
            const states = 2 + (next() % 5);
            const transitions: number[][] = [];
            const edgeCount = next() % (states * 2 + 1);
            for (let e = 0; e < edgeCount; e += 1) {
                transitions.push([next() % states, next() % states]);
            }
            const property = Array.from({ length: states }, (_, s) => s).filter(
                () => next() % 4 !== 0,
            );
            const candidates = Array.from({ length: 1 + (next() % 4) }, () =>
                Array.from({ length: states }, (_, s) => s).filter(() => next() % 2 === 0),
            );
            const task: Task = { states, transitions, init: 0, property, candidates };
            const last = collect(task).at(-1) as VisualFrame;
            const expected = oracle(task);
            expect(last.meta["invariant"], `trial ${trial}: ${JSON.stringify(task)}`).toEqual(
                expected.invariant,
            );
            expect(last.meta["proven"], `trial ${trial}`).toBe(expected.proven);
        }
    });

    it("emits well-formed graph frames and references every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(6);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(entity.id).toMatch(/^node-s\d+$/);
            }
            for (const edge of frame.edges) {
                expect(edge.sourceId).toMatch(/^node-s\d+$/);
                expect(edge.targetId).toMatch(/^node-s\d+$/);
                expect(edge.directed).toBe(true);
            }
            if (frame.codeLineNumber !== undefined) referenced.add(frame.codeLineNumber);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
        }
    });

    it("reports failure honestly when the candidates cannot imply the property", () => {
        const task: Task = {
            states: 3,
            transitions: [
                [0, 1],
                [1, 2],
                [2, 2],
            ],
            init: 0,
            property: [0, 1],
            candidates: [[0, 1, 2]],
        };
        const last = collect(task).at(-1) as VisualFrame;
        expect(last.meta["proven"]).toBe(false);
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect(mod.defaultInput).length).toBeLessThan(500);
    });
});
