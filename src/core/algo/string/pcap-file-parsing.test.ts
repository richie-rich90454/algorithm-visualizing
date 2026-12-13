/** Independent DataView pcap reader, frame shape, termination, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./pcap-file-parsing";
import type { VisualFrame } from "@/types";

/** Minimal independent reader using DataView and its own record loop. */
function oracle(hex: string): { little: boolean; packets: Array<{ ts: number; incl: number; orig: number }> } {
    const bytes = Uint8Array.from((hex.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16)));
    const view = new DataView(bytes.buffer);
    const little = view.getUint32(0, true) === 0xa1b2c3d4;
    expect(little || view.getUint32(0, false) === 0xa1b2c3d4).toBe(true);
    const u32 = (offset: number): number => view.getUint32(offset, little);
    const packets: Array<{ ts: number; incl: number; orig: number }> = [];
    let pos = 24;
    while (pos + 16 <= bytes.length) {
        const ts = u32(pos) * 1e6 + u32(pos + 4);
        const incl = u32(pos + 8);
        const orig = u32(pos + 12);
        if (pos + 16 + incl > bytes.length) break;
        packets.push({ ts, incl, orig });
        pos += 16 + incl;
    }
    return { little, packets };
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(list: VisualFrame[], coverage = true): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("PCAP File Parsing", () => {
    it("matches the independent reader on the default capture", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        const final = list[list.length - 1]?.meta;
        const expected = oracle((mod.defaultInput as { hex: string }).hex);
        expect(final?.["byteOrder"]).toBe(expected.little ? "little-endian" : "big-endian");
        expect(final?.["packetCount"]).toBe(expected.packets.length);
        expect(final?.["totalCaptured"]).toBe(expected.packets.reduce((sum, packet) => sum + packet.incl, 0));
        expect(final?.["timestamps"]).toEqual(expected.packets.map((packet) => packet.ts));
        expect(final?.["linkType"]).toBe(1);
        expect(final?.["result"]).toBe("accepted");
        expect(final?.["errorAt"]).toBe(-1);
    });

    it("rejects a bad magic number without throwing", () => {
        const list = frames({ hex: "000000000000000000000000000000000000000000000000" });
        checkShape(list, false);
        const final = list[list.length - 1]?.meta;
        expect(final?.["errorAt"]).toBe(0);
        expect(final?.["result"]).toBe("rejected");
    });

    it("rejects a truncated record without throwing", () => {
        const list = frames({
            hex: "d4c3b2a1020004000000000000000000ffff00000100000001000000000000000e0000000e000000ffff",
        });
        checkShape(list, false);
        expect(list[list.length - 1]?.meta["errorAt"]).toBeGreaterThanOrEqual(24);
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
