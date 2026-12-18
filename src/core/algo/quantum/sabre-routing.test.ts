/**
 * sabre-routing.test.ts - Adjacency of every executed gate, permutation
 * invariant, zero-swap complete graph, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sabre-routing";
import type { VisualFrame } from "@/types";

const DEFAULT_COUPLING: Array<[number, number]> = [
    [0, 1],
    [1, 2],
    [2, 3],
];
const DEFAULT_CIRCUIT: Array<[number, number]> = [
    [0, 3],
    [1, 2],
    [0, 2],
    [1, 3],
    [2, 3],
];

function isCoupled(coupling: Array<[number, number]>, u: number, v: number): boolean {
    return coupling.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
}

function checkFrames(frames: VisualFrame[], nodeCount: number, couplingSize: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(nodeCount);
        expect(frame.edges.length).toBe(couplingSize);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const mapping = frame.meta["mapping"] as number[];
        expect(mapping).toHaveLength(nodeCount);
        expect([...mapping].sort((a, b) => a - b)).toEqual(
            Array.from({ length: nodeCount }, (_, i) => i),
        );
    });
}

describe("SABRE routing", () => {
    it("executes every gate on adjacent physical qubits", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4, DEFAULT_COUPLING.length);
        const executed = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(executed.length).toBe(DEFAULT_CIRCUIT.length);
        for (const frame of executed) {
            const pair = frame.meta["executedPair"] as number[];
            const mapping = frame.meta["mapping"] as number[];
            const physical = [mapping[pair[0]!]!, mapping[pair[1]!]!];
            expect(isCoupled(DEFAULT_COUPLING, physical[0]!, physical[1]!)).toBe(true);
        }
        const final = frames[frames.length - 1]!.meta;
        expect(final["complete"]).toBe(true);
        expect(final["history"]).toEqual(DEFAULT_CIRCUIT);
        expect(final["swaps"] as number).toBeGreaterThan(0);
    });

    it("inserts no swaps when the coupling graph is complete", () => {
        const coupling: Array<[number, number]> = [];
        for (let i = 0; i < 4; i += 1) for (let j = i + 1; j < 4; j += 1) coupling.push([i, j]);
        const frames = [...mod.run({ coupling, circuit: DEFAULT_CIRCUIT })];
        checkFrames(frames, 4, coupling.length);
        const final = frames[frames.length - 1]!.meta;
        expect(final["swaps"]).toBe(0);
        expect(final["complete"]).toBe(true);
    });

    it("routes a reversed line circuit with swaps and preserves gate order", () => {
        const circuit: Array<[number, number]> = [
            [3, 0],
            [3, 1],
            [2, 0],
        ];
        const frames = [...mod.run({ coupling: DEFAULT_COUPLING, circuit })];
        checkFrames(frames, 4, DEFAULT_COUPLING.length);
        const executed = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(executed.map((frame) => frame.meta["executedPair"]) as number[][]).toEqual(circuit);
        const final = frames[frames.length - 1]!.meta;
        expect(final["swaps"] as number).toBeGreaterThan(0);
        expect(final["complete"]).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
