import { describe, expect, it } from "vitest";
import mod from "./vcard-parsing";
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
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("vCard Parsing", () => {
    it("unfolds lines, splits parameters, and decodes escapes", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        expect(list[list.length - 1]?.meta["properties"]).toEqual([
            { group: "", name: "BEGIN", params: [], value: "VCARD" },
            { group: "", name: "VERSION", params: [], value: "4.0" },
            { group: "", name: "FN", params: [], value: "Ada Lovelace" },
            { group: "", name: "N", params: [], value: "Lovelace;Ada;;;" },
            { group: "", name: "EMAIL", params: ["TYPE=work"], value: "ada@example.com" },
            { group: "", name: "NOTE", params: [], value: "First programmer, mathematician" },
            { group: "", name: "END", params: [], value: "VCARD" },
        ]);
    });

    it("handles CRLF input, groups, parameter lists, and newline escapes", () => {
        const text = [
            "BEGIN:VCARD",
            "ITEM1.EMAIL;TYPE=home,voice;PREF=1:me@example.org",
            "X-NOTE:line1\\nline2\\; still one property",
            "END:VCARD",
        ].join("\r\n");
        const list = frames({ text });
        checkShape(list);
        expect(list[list.length - 1]?.meta["properties"]).toEqual([
            { group: "", name: "BEGIN", params: [], value: "VCARD" },
            { group: "ITEM1", name: "EMAIL", params: ["TYPE=home,voice", "PREF=1"], value: "me@example.org" },
            { group: "", name: "X-NOTE", params: [], value: "line1\nline2; still one property" },
            { group: "", name: "END", params: [], value: "VCARD" },
        ]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
