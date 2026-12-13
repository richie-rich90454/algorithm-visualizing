/** Field extraction, frame shape, and termination checks for the RFC 5424 parser. */
import { describe, expect, it } from "vitest";
import mod from "./syslog-rfc5424-parser";
import type { VisualFrame } from "@/types";

function frames(message: string): VisualFrame[] {
    return [...mod.run({ message })];
}

function finalMeta(message: string): Record<string, unknown> {
    const list = frames(message);
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Syslog RFC 5424 parser", () => {
    it("splits the priority into facility and severity", () => {
        const meta = finalMeta("<165>1 2003-10-11T22:14:15.003Z host app - ID47 - hello");
        const record = meta["record"] as Record<string, unknown>;
        expect(record["facility"]).toBe(20);
        expect(record["severity"]).toBe(5);
        expect(record["version"]).toBe(1);
        expect(record["hostname"]).toBe("host");
        expect(record["appName"]).toBe("app");
        expect(record["msgId"]).toBe("ID47");
        expect(record["messageLength"]).toBe(5);
    });

    it("treats a dash as an absent field", () => {
        const meta = finalMeta("<34>1 2003-10-11T22:14:15.003Z - - - - - no host");
        const record = meta["record"] as Record<string, unknown>;
        expect(record["timestamp"]).toBe("2003-10-11T22:14:15.003Z");
        expect(record["hostname"]).toBe("-");
        expect(record["appName"]).toBe("-");
        expect(record["structured"]).toEqual([]);
        expect(record["messageLength"]).toBe(7);
    });

    it("round-trips structured data with escapes", () => {
        const message =
            '<13>1 2024-01-02T03:04:05Z box daemon 42 MSG1 [origin ip="10.0.0.7" note="say \\"hi\\" ok"] body text';
        const meta = finalMeta(message);
        const record = meta["record"] as Record<string, unknown>;
        const structured = record["structured"] as string[];
        expect(structured).toEqual(['origin(ip=10.0.0.7;note=say "hi" ok)']);
        expect(record["messageLength"]).toBe("body text".length);
    });

    it("parses several structured-data elements", () => {
        const message = '<1>1 - host app - - [a x="1"][b y="2" z="3"] tail';
        const meta = finalMeta(message);
        const record = meta["record"] as Record<string, unknown>;
        expect(record["structured"]).toEqual(["a(x=1)", "b(y=2;z=3)"]);
    });

    it("reports malformed input without throwing", () => {
        for (const bad of ["", "no priority", "<999>1 - - - - - - x", "<12>1 - - - - -"]) {
            const list = frames(bad);
            expect(list.length).toBeGreaterThan(0);
            const last = list[list.length - 1];
            expect(last?.meta["valid"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(String((mod.defaultInput as Record<string, unknown>).message)).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("has well-shaped frames and terminates", () => {
        const list = frames(String((mod.defaultInput as Record<string, unknown>).message));
        checkShape(list);
        expect(list[list.length - 1]?.meta["valid"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify(frames(String((mod.defaultInput as Record<string, unknown>).message)));
        const second = JSON.stringify(frames(String((mod.defaultInput as Record<string, unknown>).message)));
        expect(first).toBe(second);
    });
});
