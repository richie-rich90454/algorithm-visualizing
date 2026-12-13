/** Independent bitwise CRC, chunk construction, corruption, frame shape, coverage, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./png-chunk-parsing";
import type { VisualFrame } from "@/types";

function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) throw new Error("generator did not terminate");
    }
    return frames;
}

function be32(value: number): number[] {
    return [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
}

function crcOracle(bytes: number[]): number {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: number[]): number[] {
    const typeBytes = [...type].map((char) => char.charCodeAt(0));
    const body = [...typeBytes, ...data];
    return [...be32(data.length), ...typeBytes, ...data, ...be32(crcOracle(body))];
}

function makePng(width: number, height: number): number[] {
    const ihdr = [...be32(width), ...be32(height), 8, 6, 0, 0, 0];
    return [
        0x89,
        0x50,
        0x4e,
        0x47,
        0x0d,
        0x0a,
        0x1a,
        0x0a,
        ...chunk("IHDR", ihdr),
        ...chunk("IDAT", [0x78, 0x9c, 0x63, 0x00, 0x00]),
        ...chunk("IEND", []),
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

describe("PNG Chunk Parsing", () => {
    it("reads IHDR dimensions and every chunk from a constructed PNG", () => {
        const meta = lastMeta(toHex(makePng(7, 5)));
        expect(meta["valid"]).toBe(true);
        expect(meta["width"]).toBe(7);
        expect(meta["height"]).toBe(5);
        expect(meta["chunks"]).toEqual([
            { type: "IHDR", length: 13, crcOk: true },
            { type: "IDAT", length: 5, crcOk: true },
            { type: "IEND", length: 0, crcOk: true },
        ]);
    });

    it("accepts the default file", () => {
        const meta = lastMeta((mod.defaultInput as { hex: string }).hex);
        expect(meta["valid"]).toBe(true);
        expect(meta["width"]).toBe(1);
        expect(meta["height"]).toBe(1);
        expect(meta["chunkCount"]).toBe(3);
    });

    it("flags a corrupted payload by its CRC", () => {
        const png = makePng(4, 4);
        png[18] = (png[18] as number) ^ 0xff;
        const meta = lastMeta(toHex(png));
        expect(meta["valid"]).toBe(false);
        const chunks = meta["chunks"] as Array<{ type: string; crcOk: boolean }>;
        expect(chunks[0]).toMatchObject({ type: "IHDR", crcOk: false });
        expect(chunks[1]?.crcOk).toBe(true);
    });

    it("rejects a bad signature and a truncated chunk", () => {
        const badSignature = makePng(2, 2);
        badSignature[0] = 0;
        expect(lastMeta(toHex(badSignature))["valid"]).toBe(false);

        const truncated = makePng(2, 2).slice(0, -6);
        const meta = lastMeta(toHex(truncated));
        expect(meta["valid"]).toBe(false);
        expect(Number(meta["errorAt"])).toBeGreaterThanOrEqual(0);
    });

    it("rejects trailing bytes after IEND", () => {
        const meta = lastMeta(toHex([...makePng(2, 2), 0x00]));
        expect(meta["valid"]).toBe(false);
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
