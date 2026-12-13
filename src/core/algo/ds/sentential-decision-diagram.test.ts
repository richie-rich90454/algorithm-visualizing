/**
 * sentential-decision-diagram.test.ts – Truth-table oracle, frame shape,
 * pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { compileSdd, evaluateSdd } from "./sentential-decision-diagram";

const LABELS = ["x0", "x1", "x2"];
const TABLE = [false, false, false, true, false, true, true, true]; // majority

function drain(input: unknown): VisualFrame[] {
    const frames: VisualFrame[] = [];
    let guard = 0;
    for (const frame of mod.run(input)) {
        frames.push(frame);
        guard += 1;
        if (guard > 500) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("Sentential Decision Diagram", () => {
    it("represents the truth table exactly on every assignment", () => {
        const { sdd } = compileSdd(LABELS, TABLE);
        for (let assignment = 0; assignment < 1 << LABELS.length; assignment += 1) {
            expect(evaluateSdd(sdd, assignment, LABELS.length)).toBe(TABLE[assignment]);
        }
    });

    it("is canonical: compiling the same function twice gives the same diagram", () => {
        const first = compileSdd(LABELS, TABLE).sdd;
        const second = compileSdd(LABELS, TABLE).sdd;
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const used = new Set<number>();
        for (const frame of frames) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeDefined();
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < mod.pseudocode!.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
        expect(frames.map((frame) => frame.stepNumber)).toEqual(frames.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = drain(mod.defaultInput);
        const second = drain(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("handles a constant function and a single variable", () => {
        const constant = compileSdd(["a", "b"], [true, true, true, true]);
        expect(constant.sdd.kind).toBe("terminal");
        const single = compileSdd(["a"], [false, true]);
        expect(evaluateSdd(single.sdd, 1, 1)).toBe(true);
        expect(evaluateSdd(single.sdd, 0, 1)).toBe(false);
    });
});
