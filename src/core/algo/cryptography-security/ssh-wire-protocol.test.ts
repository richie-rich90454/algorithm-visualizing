/**
 * ssh-wire-protocol.test.ts - Independent DataView oracle, framing checks,
 * frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ssh-wire-protocol";
import type { VisualFrame } from "@/types";

interface Fields {
    packetLength: number;
    paddingLength: number;
    payloadLength: number;
    messageType: number;
    firstString: string;
    totalLength: number;
    blockAligned: boolean;
    paddingValid: boolean;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[], byteCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(byteCount);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle using DataView instead of shift arithmetic. */
function oracle(bytes: number[]): Fields {
    const view = new DataView(new Uint8Array(bytes).buffer);
    const packetLength = view.getUint32(0);
    const paddingLength = view.getUint8(4);
    const payloadLength = packetLength - paddingLength - 1;
    const payload = bytes.slice(5, 5 + payloadLength);
    const messageType = payload[0] ?? 0;
    let firstString = "";
    if (payload.length >= 5) {
        const payloadView = new DataView(new Uint8Array(payload).buffer);
        const length = payloadView.getUint32(1);
        firstString = new TextDecoder().decode(new Uint8Array(payload.slice(5, 5 + length)));
    }
    const totalLength = 4 + packetLength;
    return {
        packetLength,
        paddingLength,
        payloadLength,
        messageType,
        firstString,
        totalLength,
        blockAligned: totalLength % 8 === 0,
        paddingValid: paddingLength >= 4,
    };
}

function fieldsOf(frames: VisualFrame[]): Fields {
    const meta = frames[frames.length - 1]?.meta;
    return {
        packetLength: Number(meta?.["packetLength"] ?? -1),
        paddingLength: Number(meta?.["paddingLength"] ?? -1),
        payloadLength: Number(meta?.["payloadLength"] ?? -1),
        messageType: Number(meta?.["messageType"] ?? -1),
        firstString: String(meta?.["firstString"] ?? ""),
        totalLength: Number(meta?.["totalLength"] ?? -1),
        blockAligned: Boolean(meta?.["blockAligned"]),
        paddingValid: Boolean(meta?.["paddingValid"]),
    };
}

describe("SSH Binary Packet Framing", () => {
    it("matches an independent DataView oracle", () => {
        const input = mod.defaultInput as { bytes: number[] };
        const frames = collect(input);
        checkShape(frames, input.bytes.length);
        expect(fieldsOf(frames)).toEqual(oracle(input.bytes));
    });

    it("reports short padding and a misaligned total", () => {
        const bytes = [0, 0, 0, 9, 2, 20, 0, 0, 0, 1, 65, 0xbb, 0xcc];
        const frames = collect({ bytes });
        checkShape(frames, bytes.length);
        const fields = fieldsOf(frames);
        expect(fields).toEqual(oracle(bytes));
        expect(fields.paddingValid).toBe(false);
        expect(fields.blockAligned).toBe(false);
        expect(fields.firstString).toBe("A");
    });

    it("terminates cleanly and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
