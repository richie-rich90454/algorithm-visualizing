import { describe, expect, it } from "vitest";
import mod from "./websocket-frame-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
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

function buildStream(): number[] {
    const out: number[] = [];
    out.push(0x81, 0x05, ...Array.from("Hello", (char) => char.charCodeAt(0)));
    const mask = [0x37, 0xfa, 0x21, 0x3d];
    const payload = [0x48, 0x69];
    out.push(0x82, 0x80 | payload.length, ...mask, ...payload.map((byte, i) => byte ^ (mask[i % 4] as number)));
    const extended = Array.from({ length: 126 }, (_, i) => 0x61 + (i % 26));
    out.push(0x89, 126, 0x00, 126, ...extended);
    return out;
}

describe("WebSocket Frame Parsing", () => {
    it("parses unmasked, masked, and extended-length frames", () => {
        const list = frames({ bytes: buildStream() });
        checkShape(list);
        const extended = Array.from({ length: 126 }, (_, i) => 0x61 + (i % 26));
        expect(list[list.length - 1]?.meta["frames"]).toEqual([
            { fin: true, opcode: 1, opcodeName: "text", masked: false, length: 5, payload: "Hello" },
            { fin: true, opcode: 2, opcodeName: "binary", masked: true, length: 2, payload: "Hi" },
            {
                fin: true,
                opcode: 9,
                opcodeName: "ping",
                masked: false,
                length: 126,
                payload: extended.map((byte) => String.fromCharCode(byte)).join(""),
            },
        ]);
    });

    it("reports FIN and opcodes for fragmented messages", () => {
        const bytes = [0x01, 0x02, 0x48, 0x65, 0x80, 0x03, 0x6c, 0x6c, 0x6f];
        const list = frames({ bytes });
        checkShape(list);
        const parsed = list[list.length - 1]?.meta["frames"] as Array<Record<string, unknown>>;
        expect(parsed).toHaveLength(2);
        expect(parsed[0]).toMatchObject({ fin: false, opcode: 1, opcodeName: "text", payload: "He" });
        expect(parsed[1]).toMatchObject({ fin: true, opcode: 0, opcodeName: "continuation", payload: "llo" });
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
