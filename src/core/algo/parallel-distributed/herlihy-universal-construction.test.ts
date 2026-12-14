/**
 * herlihy-universal-construction.test.ts - Independent decision replay, max
 * register semantics, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./herlihy-universal-construction";

interface Operation {
    type: "write" | "read";
    value?: number;
}

function oracle(processes: Operation[][]) {
    const n = processes.length;
    const announce: Array<{ owner: number; seq: number; op: Operation } | null> = Array(n).fill(null);
    const cursor = Array(n).fill(0);
    const results: number[][] = Array.from({ length: n }, () => []);
    const decisions: Array<{ owner: number; result: number; type: string }> = [];
    let seq = 0;
    let state = 0;
    const total = processes.reduce((sum, list) => sum + list.length, 0);
    for (let guard = 0; guard < total * 4 + 8 && decisions.length < total; guard += 1) {
        for (let p = 0; p < n; p += 1) {
            if (announce[p] === null && cursor[p]! < processes[p]!.length) {
                seq += 1;
                announce[p] = { owner: p, seq, op: processes[p]![cursor[p]!]! };
            }
        }
        const pending = announce
            .map((slot, index) => ({ slot, index }))
            .filter((entry): entry is { slot: { owner: number; seq: number; op: Operation }; index: number } => entry.slot !== null);
        if (pending.length === 0) continue;
        const winner = pending.reduce((best, entry) => (entry.slot.seq < best.slot.seq ? entry : best));
        const op = winner.slot.op;
        if (op.type === "write") state = Math.max(state, op.value ?? 0);
        decisions.push({ owner: winner.index, result: state, type: op.type });
        announce[winner.index] = null;
        results[winner.index]!.push(state);
        cursor[winner.index] = (cursor[winner.index] ?? 0) + 1;
    }
    return { decisions, results, state };
}

function checkFrames(frames: VisualFrame[], processes: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(processes * 2 + 3);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.every((e) => typeof e.metadata["row"] === "number")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Herlihy universal construction", () => {
    it("applies every operation once in the oracle's order", () => {
        const input = mod.defaultInput as { processes: Operation[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.processes.length);

        const expected = oracle(input.processes);
        const final = frames[frames.length - 1]!.meta;
        expect(final["state"]).toBe(expected.state);
        expect(final["applied"]).toBe(expected.decisions.length);
        expect(final["decisions"]).toBe(
            expected.decisions.map((d) => `${d.owner}:${d.type}:${d.result}`).join(","),
        );

        const resultCells = frames[frames.length - 1]!.entities.filter((e) => e.id.startsWith("result-"));
        resultCells.forEach((cell, index) => {
            const list = expected.results[index]!;
            expect(cell.value).toBe(list.length > 0 ? list[list.length - 1] : -1);
        });
    });

    it("keeps the max register semantics on the decision log", () => {
        const input = mod.defaultInput as { processes: Operation[][] };
        const frames = [...mod.run(input)];
        const expected = oracle(input.processes);
        const writes = input.processes.flat().filter((op) => op.type === "write").map((op) => op.value ?? 0);
        expect(expected.state).toBe(Math.max(0, ...writes));
        let previous = 0;
        for (const decision of expected.decisions) {
            expect(decision.result).toBeGreaterThanOrEqual(previous);
            previous = decision.result;
        }
        const helpFrames = frames.filter((f) => f.meta["phase"] === "help");
        expect(helpFrames.some((f) => f.meta["helper"] === true)).toBe(true);
    });

    it("references every pseudocode line during the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
