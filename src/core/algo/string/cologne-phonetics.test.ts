import { describe, expect, it } from "vitest";
import mod from "./cologne-phonetics";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function finalCode(input: unknown): string {
    const list = frames(input);
    return String(list[list.length - 1]?.meta["code"] ?? "");
}

describe("Cologne Phonetics", () => {
    it("produces the expected codes for hand-checked words", () => {
        expect(finalCode({ text: "Hans" })).toBe("68");
        expect(finalCode({ text: "Wikipedia" })).toBe("3412");
        expect(finalCode({ text: "Schmidt" })).toBe("862");
        expect(finalCode({ text: "Müller-Lüdenscheidt" })).toBe("65752682");
    });

    it("keeps the documented invariants", () => {
        for (const word of ["Müller-Lüdenscheidt", "Meier", "Schulz", "Xaver", "Bobby", "123"]) {
            const list = frames({ text: word });
            const code = String(list[list.length - 1]?.meta["code"] ?? "");
            expect(code).toMatch(/^[1-9]*$/);

            const collapsedFrame = list.find(
                (frame) => typeof frame.meta["collapsed"] === "string",
            );
            if (collapsedFrame) {
                const collapsed = String(collapsedFrame.meta["collapsed"]);
                expect(collapsed).not.toMatch(/(.)\1/);
                expect(code).toBe(collapsed.replace(/0/g, ""));
            }
        }
    });

    it("handles empty and letter-free input without throwing", () => {
        expect(finalCode({ text: "" })).toBe("");
        expect(finalCode({ text: "!!!" })).toBe("");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
