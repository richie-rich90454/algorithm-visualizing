/** iCalendar parsing against an independent regex parser, plus frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./icalendar-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function unfold(text: string): string[] {
    return text
        .replace(/\r\n[ \t]/g, "")
        .replace(/\n[ \t]/g, "")
        .split(/\r\n|\n|\r/);
}

function independent(text: string): Map<string, { params: string; value: string }> {
    const map = new Map<string, { params: string; value: string }>();
    for (const line of unfold(text)) {
        const match = line.match(/^([A-Za-z0-9-]+)((?:;[^:]*)?):(.*)$/);
        if (match)
            map.set((match[1] ?? "").toUpperCase(), {
                params: match[2] ?? "",
                value: match[3] ?? "",
            });
    }
    return map;
}

function summary(input: unknown = mod.defaultInput): string {
    const final = frames(input).at(-1) as VisualFrame;
    return String(final.meta["summary"] ?? "");
}

describe("iCalendar Parsing", () => {
    it("parses the default calendar with an independent oracle", () => {
        const expected = independent((mod.defaultInput as { text: string }).text);
        const parsed = summary();
        for (const [name, entry] of expected) {
            if (name === "BEGIN" || name === "END") continue;
            expect(parsed).toContain(`:${name}=${entry.value}`);
        }
    });

    it("unfolds a folded summary line", () => {
        expect(summary()).toContain("VEVENT:SUMMARY=Team planning");
        expect(summary()).not.toContain("SUMMARY=Team|");
    });

    it("keeps parameters attached to their property", () => {
        const text = "BEGIN:VEVENT\r\nDTSTART;TZID=Europe/Paris:20260101T090000\r\nEND:VEVENT";
        expect(summary({ text })).toContain("VEVENT:DTSTART=20260101T090000");
        const parameterFrame = frames({ text }).find((frame) =>
            String(frame.meta["component"] ?? "").includes("VEVENT"),
        );
        expect(parameterFrame).toBeDefined();
        const dtstart = frames({ text }).find((frame) => frame.description.includes("TZID"));
        expect(dtstart?.description).toContain("TZID=Europe/Paris");
    });

    it("keeps a quoted semicolon inside a parameter value", () => {
        const text = 'BEGIN:VEVENT\r\nATTENDEE;CN="Doe; John":mailto:j@example.com\r\nEND:VEVENT';
        const attendee = frames({ text }).find((frame) => frame.description.includes("CN="));
        expect(attendee?.description).toContain('CN="Doe; John"');
    });

    it("handles a quoted colon inside a parameter", () => {
        const text = 'BEGIN:VEVENT\r\nATTENDEE;CN="Doe: John":mailto:j@example.com\r\nEND:VEVENT';
        expect(summary({ text })).toContain("VEVENT:ATTENDEE=mailto:j@example.com");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            const ids = new Set<string>();
            frame.entities.forEach((entity) => {
                expect(ids.has(entity.id)).toBe(false);
                ids.add(entity.id);
            });
            lines.add(frame.codeLineNumber as number);
        });
        (mod.pseudocode ?? []).forEach((_, index) => expect(lines.has(index)).toBe(true));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
