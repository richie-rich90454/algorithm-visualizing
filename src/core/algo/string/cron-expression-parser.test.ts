/**
 * cron-expression-parser.test.ts
 * Correctness is checked against an independent value-centric expander: it
 * tries every allowed number and asks whether any comma item matches it.
 * Frame shape, determinism, and termination are checked separately.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cron-expression-parser";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalMeta(expression: string): VisualFrame["meta"] {
    const all = frames({ expression });
    return all[all.length - 1]!.meta;
}

function referenceField(field: string, min: number, max: number): number[] {
    const out: number[] = [];
    for (let value = min; value <= max; value += 1) {
        const hit = field.split(",").some((item) => {
            let base = item;
            let step = 1;
            const slash = item.indexOf("/");
            if (slash >= 0) {
                base = item.slice(0, slash);
                const parsed = Number(item.slice(slash + 1));
                if (Number.isFinite(parsed) && parsed > 0) step = Math.trunc(parsed);
            }
            let lo: number;
            let hi: number;
            if (base === "*") {
                lo = min;
                hi = max;
            } else if (base.includes("-")) {
                const parts = base.split("-");
                lo = Number(parts[0]);
                hi = Number(parts[1]);
            } else {
                lo = Number(base);
                hi = lo;
            }
            if (!Number.isFinite(lo) || !Number.isFinite(hi)) return false;
            return value >= lo && value <= hi && (value - lo) % step === 0;
        });
        if (hit) out.push(value);
    }
    return out;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.edges.length).toBe(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
        for (const entity of frame.entities) expect(entity.type).toBe("character");
    });
    for (let i = 0; i < mod.pseudocode!.length; i += 1) expect(lines.has(i)).toBe(true);
}

describe("Cron Expression Parser", () => {
    const specs = [
        { min: 0, max: 59 },
        { min: 0, max: 23 },
        { min: 1, max: 31 },
        { min: 1, max: 12 },
        { min: 0, max: 6 },
    ];

    const cases = [
        "0,30 9-17 */2 * 1-5",
        "0 0 1 1 0",
        "0,15,30,45 * * * *",
        "5-5 10-12/2 * * *",
        "*/7 */5 */3 */2 */1",
        "59 23 31 12 6",
    ];

    for (const expression of cases) {
        it(`expands ${expression}`, () => {
            const meta = finalMeta(expression);
            const fields = expression.split(/\s+/);
            const expected = specs.map((spec, index) => referenceField(fields[index] as string, spec.min, spec.max));
            expect(meta["errorAt"]).toBe(-1);
            expect(meta["sets"]).toEqual(expected);
            expect(meta["combinations"]).toBe(expected.reduce((acc, values) => acc * values.length, 1));
        });
    }

    it("reports malformed input without throwing", () => {
        for (const expression of ["", "bad expression", "* * *", "* * * * * *"]) {
            const meta = finalMeta(expression);
            expect(meta["errorAt"] as number).toBeGreaterThanOrEqual(0);
        }
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates, is deterministic, and tolerates odd inputs", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
            expect(count).toBeLessThan(400);
        }
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        for (const odd of [null, undefined, {}, { expression: 42 }, { expression: "" }]) {
            expect(() => frames(odd)).not.toThrow();
        }
    });
});
