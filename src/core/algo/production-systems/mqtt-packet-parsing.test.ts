/**
 * mqtt-packet-parsing.test.ts - Independent varint oracle, one-byte length
 * edge case, frame shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mqtt-packet-parsing";
import type { VisualFrame } from "@/types";

interface Fields {
    type: number;
    flags: number;
    remainingLength: number;
    lengthBytes: number;
    topic: string;
    payload: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[], byteCount: number, coverPseudocode = true): void {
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
    if (coverPseudocode) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent oracle using DataView-free shifts and a fresh varint loop. */
function oracle(bytes: number[]): Fields {
    const first = bytes[0] as number;
    const type = first >> 4;
    const flags = first & 0x0f;
    let cursor = 1;
    let remainingLength = 0;
    let lengthBytes = 0;
    let scale = 1;
    for (;;) {
        const byte = bytes[cursor] as number;
        cursor += 1;
        lengthBytes += 1;
        remainingLength += (byte & 0x7f) * scale;
        scale *= 128;
        if ((byte & 0x80) === 0) break;
    }
    const topicLength = ((bytes[cursor] as number) << 8) | (bytes[cursor + 1] as number);
    const topic = new TextDecoder().decode(
        new Uint8Array(bytes.slice(cursor + 2, cursor + 2 + topicLength)),
    );
    const payload = new TextDecoder().decode(new Uint8Array(bytes.slice(cursor + 2 + topicLength)));
    return { type, flags, remainingLength, lengthBytes, topic, payload };
}

function fieldsOf(frames: VisualFrame[]): Fields {
    const meta = frames[frames.length - 1]?.meta;
    return {
        type: Number(meta?.["type"] ?? -1),
        flags: Number(meta?.["flags"] ?? -1),
        remainingLength: Number(meta?.["remainingLength"] ?? -1),
        lengthBytes: Number(meta?.["lengthBytes"] ?? -1),
        topic: String(meta?.["topic"] ?? ""),
        payload: String(meta?.["payload"] ?? ""),
    };
}

describe("MQTT Packet Parsing", () => {
    it("matches an independent varint oracle", () => {
        const input = mod.defaultInput as { bytes: number[] };
        const frames = collect(input);
        checkShape(frames, input.bytes.length);
        expect(fieldsOf(frames)).toEqual(oracle(input.bytes));
    });

    it("handles a one-byte remaining length", () => {
        const bytes = [0x30, 5, 0, 3, 97, 98, 99];
        const frames = collect({ bytes });
        checkShape(frames, bytes.length, false);
        expect(fieldsOf(frames)).toEqual(oracle(bytes));
        expect(fieldsOf(frames).lengthBytes).toBe(1);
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
