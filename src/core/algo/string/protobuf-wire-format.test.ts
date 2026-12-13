/** Independent encoder oracle, malformed input, frame shape, coverage, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./protobuf-wire-format";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function varint(value: number): number[] {
    const out: number[] = [];
    let v = value;
    do {
        let byte = v % 128;
        v = Math.floor(v / 128);
        if (v > 0) byte |= 0x80;
        out.push(byte);
    } while (v > 0);
    return out;
}

function tag(field: number, wire: number): number[] {
    return varint(field * 8 + wire);
}

function encodeVarint(field: number, value: number): number[] {
    return [...tag(field, 0), ...varint(value)];
}

function encodeBytes(field: number, text: string): number[] {
    const bytes = [...new TextEncoder().encode(text)];
    return [...tag(field, 2), ...varint(bytes.length), ...bytes];
}

function encodeFixed32(field: number, value: number): number[] {
    return [
        ...tag(field, 5),
        value & 255,
        (value >>> 8) & 255,
        (value >>> 16) & 255,
        (value >>> 24) & 255,
    ];
}

function toHex(bytes: number[]): string {
    return bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function lastMeta(hex: string): Record<string, unknown> {
    const frames = collect(mod.run({ hex }));
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Protocol Buffers Wire Format", () => {
    it("decodes the default message", () => {
        const meta = lastMeta((mod.defaultInput as { hex: string }).hex);
        expect(meta["valid"]).toBe(true);
        expect(meta["fields"]).toEqual([
            { field: 1, wire: 0, value: 150 },
            { field: 2, wire: 2, length: 5, text: "hello", hex: "68656C6C6F" },
            { field: 3, wire: 5, value: 3735928559 },
        ]);
        expect(meta["bytesConsumed"]).toBe(15);
    });

    it("round-trips fields produced by an independent encoder", () => {
        const hex = toHex([
            ...encodeVarint(1, 150),
            ...encodeBytes(2, "hello"),
            ...encodeFixed32(3, 0xdeadbeef),
        ]);
        const meta = lastMeta(hex);
        expect(meta["valid"]).toBe(true);
        expect(meta["fieldCount"]).toBe(3);
        const fields = meta["fields"] as Array<Record<string, unknown>>;
        expect(fields[0]).toEqual({ field: 1, wire: 0, value: 150 });
        expect(fields[1]).toMatchObject({ field: 2, wire: 2, text: "hello" });
        expect(fields[2]).toEqual({ field: 3, wire: 5, value: 0xdeadbeef });
    });

    it("decodes multi-byte varints exactly", () => {
        for (const value of [0, 1, 127, 128, 300, 16384, 123456789]) {
            const meta = lastMeta(toHex(encodeVarint(4, value)));
            const fields = meta["fields"] as Array<Record<string, unknown>>;
            expect(fields[0]).toEqual({ field: 4, wire: 0, value });
        }
    });

    it("rejects malformed and truncated messages", () => {
        for (const hex of ["80", "1205616263", "0B", "00", "1D0102", "zz", "0C"]) {
            const meta = lastMeta(hex);
            expect(meta["valid"]).toBe(false);
            expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        checkFrames(collect(mod.run(mod.defaultInput)), true);
    });

    it("is deterministic and terminates", () => {
        const first = collect(mod.run(mod.defaultInput));
        const second = collect(mod.run(mod.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
