/** hilberts-hotel.test.ts - Independent shift oracle, pairing injectivity, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./hilberts-hotel";
import type { VisualFrame } from "@/types";

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function lastWithPhase(frames: VisualFrame[], phase: string): VisualFrame {
    const matches = frames.filter((frame) => frame.meta["phase"] === phase);
    expect(matches.length).toBeGreaterThan(0);
    return matches[matches.length - 1]!;
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(frame.meta["size"]);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("Hilbert's Hotel", () => {
    const input = mod.defaultInput as {
        rooms: number;
        busGuests: number;
        buses: number;
        seats: number;
    };

    it("shifts one guest up and seats the newcomer", () => {
        const frames = drain(input);
        checkFrames(frames);
        const expected = ["new-0", ...Array.from({ length: input.rooms }, (_, r) => `g${r}`)];
        expect(lastWithPhase(frames, "one-seat").meta["rooms"]).toEqual(expected);
    });

    it("shifts a bus of k guests up and seats k passengers", () => {
        const frames = drain(input);
        const afterOne = ["new-0", ...Array.from({ length: input.rooms }, (_, r) => `g${r}`)];
        const busSeats = Array.from({ length: input.busGuests }, (_, j) => `bus0-${j}`);
        expect(lastWithPhase(frames, "bus-seat").meta["rooms"]).toEqual([...busSeats, ...afterOne]);
    });

    it("the Cantor pairing is injective over a larger range", () => {
        const seen = new Set<number>();
        for (let b = 0; b < 6; b += 1) {
            for (let s = 0; s < 6; s += 1) {
                const pair = ((b + s) * (b + s + 1)) / 2 + s;
                expect(seen.has(pair)).toBe(false);
                seen.add(pair);
            }
        }
        expect(seen.size).toBe(36);
    });

    it("never duplicates a guest in the final window", () => {
        const final = drain(input).at(-1)!;
        const rooms = final.meta["rooms"] as string[];
        const occupied = rooms.filter((guest) => guest !== "");
        expect(new Set(occupied).size).toBe(occupied.length);
        expect(final.meta["uniqueGuests"]).toBe(final.meta["guests"]);
        expect(final.meta["guests"]).toBe(occupied.length);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
