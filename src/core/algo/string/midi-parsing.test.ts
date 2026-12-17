import { describe, expect, it } from "vitest";
import mod from "./midi-parsing";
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

const HEADER = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 0x60];

function track(events: number[]): number[] {
    return [
        0x4d,
        0x54,
        0x72,
        0x6b,
        (events.length >> 24) & 0xff,
        (events.length >> 16) & 0xff,
        (events.length >> 8) & 0xff,
        events.length & 0xff,
        ...events,
    ];
}

describe("MIDI File Parsing", () => {
    it("parses the default note on, note off, and end of track", () => {
        const list = frames(mod.defaultInput);
        checkShape(list);
        expect(list[list.length - 1]?.meta["events"]).toEqual([
            { tick: 0, delta: 0, kind: "note-on", channel: 0, data: [60, 100], metaType: null },
            { tick: 96, delta: 96, kind: "note-off", channel: 0, data: [60, 64], metaType: null },
            { tick: 96, delta: 0, kind: "meta", channel: -1, data: [], metaType: 47 },
        ]);
    });

    it("reuses running status for a repeated note on", () => {
        const bytes = [...HEADER, ...track([0x00, 0x90, 0x3c, 0x64, 0x00, 0x3e, 0x64, 0x00, 0xff, 0x2f, 0x00])];
        const list = frames({ bytes });
        checkShape(list);
        const events = list[list.length - 1]?.meta["events"] as Array<Record<string, unknown>>;
        expect(events).toHaveLength(3);
        expect(events[0]).toMatchObject({ tick: 0, kind: "note-on", data: [60, 100] });
        expect(events[1]).toMatchObject({ tick: 0, kind: "note-on", data: [62, 100] });
        expect(events[2]).toMatchObject({ tick: 0, kind: "meta", metaType: 47 });
    });

    it("reads a one-byte program change", () => {
        const bytes = [...HEADER, ...track([0x00, 0xc0, 0x05, 0x00, 0xff, 0x2f, 0x00])];
        const list = frames({ bytes });
        const events = list[list.length - 1]?.meta["events"] as Array<Record<string, unknown>>;
        expect(events[0]).toMatchObject({ kind: "program-change", channel: 0, data: [5] });
    });

    it("terminates when a track length claims more bytes than the file has", () => {
        const bytes = [
            ...HEADER,
            0x4d, 0x54, 0x72, 0x6b, 0x7f, 0xff, 0xff, 0xff, // MTrk with a hostile length
            0x00, 0x90, 0x3c, 0x64,
        ];
        const list = frames({ bytes });
        expect(list.length).toBeGreaterThan(0);
        expect(list[list.length - 1]?.description.length).toBeGreaterThan(10);
    });

    it("terminates when the header length is hostile", () => {
        const bytes = [0x4d, 0x54, 0x68, 0x64, 0x7f, 0xff, 0xff, 0xff, 0, 0, 0, 1, 0, 0x60];
        const list = frames({ bytes });
        expect(list.length).toBeGreaterThan(0);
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
