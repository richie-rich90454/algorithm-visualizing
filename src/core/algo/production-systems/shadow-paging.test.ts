/** shadow-paging.test.ts - Crash safety, invariants, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { simulateShadowPaging, type ShadowOp } from "./shadow-paging";
import type { VisualFrame } from "@/types";

const ops: ShadowOp[] = [
    { type: "begin" },
    { type: "write", page: 0, value: "A" },
    { type: "write", page: 1, value: "B" },
    { type: "commit" },
    { type: "begin" },
    { type: "write", page: 0, value: "Z" },
    { type: "abort" },
    { type: "begin" },
    { type: "write", page: 2, value: "C" },
    { type: "write", page: 0, value: "D" },
    { type: "commit" },
];

/** Independent high-level model: only committed writes are visible. */
function reference(sequence: ShadowOp[], logical: number): string[] {
    const durable = Array.from({ length: logical }, (_, i) => `v${i}`);
    let staged: Array<{ page: number; value: string }> = [];
    for (const op of sequence) {
        if (op.type === "begin") staged = [];
        else if (op.type === "write") staged.push({ page: op.page ?? 0, value: op.value ?? "" });
        else if (op.type === "commit") {
            for (const write of staged) durable[write.page] = write.value;
            staged = [];
        } else if (op.type === "abort") staged = [];
    }
    return durable;
}

function checkFrames(frames: VisualFrame[], physical: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(physical);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Shadow paging", () => {
    it("commits atomically and discards aborted work", () => {
        const steps = simulateShadowPaging(ops, { logicalPages: 3, physicalPages: 6 });
        const final = steps[steps.length - 1];
        expect(final?.durable).toEqual(reference(ops, 3));
        expect(final?.durable).toEqual(["D", "B", "C"]);

        const abortIndex = ops.findIndex((op) => op.type === "abort");
        const beforeAbort = steps.filter((step) => step.opIndex < abortIndex).pop();
        const afterAbort = steps.find(
            (step) => step.opIndex === abortIndex && step.phase === "abort",
        );
        expect(afterAbort?.durable).toEqual(beforeAbort?.durable);
        expect(afterAbort?.currentRoot).toBeNull();
    });

    it("keeps roots and page ownership consistent", () => {
        const steps = simulateShadowPaging(ops, { logicalPages: 3, physicalPages: 6 });
        for (const step of steps) {
            expect(new Set(step.committedRoot).size).toBe(step.committedRoot.length);
            const referenced = new Set(step.committedRoot);
            expect(referenced.size).toBe(step.committedRoot.length);
            const committed = new Set(step.committedRoot);
            for (const page of step.currentRoot ?? []) {
                if (!committed.has(page)) expect(step.pages[page]?.kind).toBe("shadow");
                referenced.add(page);
            }
            for (const page of step.pages) {
                if (page.kind === "free") expect(referenced.has(page.id)).toBe(false);
                else expect(referenced.has(page.id)).toBe(true);
            }
            if (step.phase === "abort")
                expect(step.pages.every((page) => page.kind !== "shadow")).toBe(true);
        }
        expect(simulateShadowPaging(ops, { logicalPages: 3, physicalPages: 6 })).toEqual(steps);
    });

    it("frees already-allocated shadow pages when the pool runs out", () => {
        const steps = simulateShadowPaging(
            [
                { type: "begin" },
                { type: "write", page: 0, value: "A" },
                { type: "write", page: 1, value: "B" },
            ],
            { logicalPages: 3, physicalPages: 4 },
        );
        const last = steps[steps.length - 1]!;
        expect(last.phase).toBe("abort");
        expect(last.currentRoot).toBeNull();
        expect(last.pages.every((page) => page.kind !== "shadow")).toBe(true);
        expect(last.durable).toEqual(["v0", "v1", "v2"]);
    });

    it("emits well-formed frames, references every line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 6);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
