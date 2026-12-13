/** Independent delimiter-splitting oracle, frame shape, coverage, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./hl7-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent split-only oracle for segment and field counts. */
function oracle(message: string): {
    segments: number;
    fields: number;
    fieldSeparator: string;
    componentSeparator: string;
} {
    const segments = message.split(/\r\n|\r|\n/).filter((segment) => segment.length > 0);
    if (segments.length === 0) {
        return { segments: 0, fields: 0, fieldSeparator: "|", componentSeparator: "^" };
    }
    const first = segments[0] ?? "";
    const isMsh = first.startsWith("MSH");
    const fieldSeparator = isMsh ? (first[3] ?? "|") : "|";
    const encoding = isMsh ? (first.split(fieldSeparator)[1] ?? "") : "";
    const componentSeparator = encoding[0] ?? "^";
    const fields = segments.reduce((sum, segment) => sum + segment.split(fieldSeparator).length, 0);
    return { segments: segments.length, fields, fieldSeparator, componentSeparator };
}

function finalMeta(message: string): Record<string, unknown> {
    const frames = [...mod.run({ message })];
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("HL7 v2 Message Parsing", () => {
    it("matches the independent splitting oracle", () => {
        const cases = [
            (mod.defaultInput as { message: string }).message,
            "MSH*%$!?*A*B\rPID*1*2",
            "PID|1||12345^^^MRN",
            "",
            "MSH|^~\\&|ONLY",
        ];
        for (const message of cases) {
            const meta = finalMeta(message);
            const expected = oracle(message);
            expect(meta["segments"], message).toBe(expected.segments);
            expect(meta["fields"], message).toBe(expected.fields);
            expect(meta["fieldSeparator"], message).toBe(expected.fieldSeparator);
            expect(meta["componentSeparator"], message).toBe(expected.componentSeparator);
        }
    });

    it("reads the separators advertised by MSH", () => {
        const meta = finalMeta("MSH*%$!?*A*B\rPID*1*2");
        expect(meta).toMatchObject({
            fieldSeparator: "*",
            componentSeparator: "%",
            repetitionSeparator: "$",
            escapeSeparator: "!",
            subcomponentSeparator: "?",
        });
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
