import { describe, expect, it } from "vitest";
import mod from "./nmea-0183-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

/** Independent checksum: XOR of the printable characters between $ and *. */
function oracleChecksum(sentence: string): number {
    const body = sentence.replace(/^\$/, "").split("*")[0] ?? "";
    let sum = 0;
    for (const char of body) sum ^= char.charCodeAt(0);
    return sum;
}

/** Independent conversion from ddmm.mmmm plus hemisphere to signed degrees. */
function oracleCoordinate(dm: string, hemisphere: string): number {
    const value = Number(dm);
    const degrees = Math.floor(value / 100);
    const minutes = value - degrees * 100;
    const sign = hemisphere === "S" || hemisphere === "W" ? -1 : 1;
    return sign * (degrees + minutes / 60);
}

describe("NMEA 0183 Sentence Parsing", () => {
    it("accepts the default sentence and decodes its position", () => {
        const final = last();
        expect(final.meta["valid"]).toBe(true);
        const sentence = (mod.defaultInput as { sentence: string }).sentence;
        expect(oracleChecksum(sentence)).toBe(0x47);
        const checksumFrame = frames().find((frame) => frame.meta["computed"] !== undefined);
        expect(checksumFrame?.meta["computed"]).toBe(oracleChecksum(sentence).toString(16).toUpperCase().padStart(2, "0"));
        expect(final.meta["latitude"] as number).toBeCloseTo(oracleCoordinate("4807.038", "N"), 9);
        expect(final.meta["longitude"] as number).toBeCloseTo(oracleCoordinate("01131.000", "E"), 9);
    });

    it("rejects a corrupted checksum without throwing", () => {
        const sentence = "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*00";
        const final = last({ sentence });
        expect(final.meta["valid"]).toBe(false);
        expect(frames({ sentence }).length).toBeGreaterThan(0);
    });

    it("handles a sentence with no checksum field", () => {
        const sentence = "$GPGGA,123519,4807.038,N,01131.000,E";
        const list = frames({ sentence });
        expect(list.length).toBeGreaterThan(0);
        expect(list[list.length - 1]?.meta["valid"]).toBe(false);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
