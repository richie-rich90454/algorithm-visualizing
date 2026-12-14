/**
 * tls-1-3-key-schedule.test.ts - Independent toy HKDF chain, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tls-1-3-key-schedule";
import type { VisualFrame } from "@/types";

const BLOCK = 8;

function fnv(bytes: number[]): number {
    let acc = 2166136261;
    for (const b of bytes) acc = Math.imul(acc ^ b, 16777619) >>> 0;
    return acc >>> 0;
}
function bytes(text: string): number[] {
    return [...text].map((c) => c.charCodeAt(0) & 0xff);
}
function intBytes(value: number): number[] {
    return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}
function hex(value: number[]): string {
    return value.map((b) => b.toString(16).padStart(2, "0")).join("");
}
function mac(key: number[], message: number[]): number[] {
    const block = new Array<number>(BLOCK).fill(0);
    for (let i = 0; i < Math.min(key.length, BLOCK); i += 1) block[i] = key[i]!;
    const ipad = block.map((b) => b ^ 0x36);
    const opad = block.map((b) => b ^ 0x5c);
    const inner = fnv([...ipad, ...message]);
    return intBytes(fnv([...opad, ...intBytes(inner)]));
}
function expandLabel(secret: number[], label: string, context: number[]): number[] {
    const info = [0, 4, label.length, ...bytes(label), context.length, ...context, 1];
    return mac(secret, info).slice(0, 4);
}
function derive(secret: number[], label: string, messages: string): number[] {
    return expandLabel(secret, label, intBytes(fnv(bytes(messages))));
}

/** Independent reference chain in the same order as the module. */
function reference(psk: string, ecdhe: string, transcript: string): string[] {
    const zero = intBytes(0);
    const early = mac(zero, bytes(psk));
    const derived = derive(early, "derived", "");
    const handshake = mac(derived, bytes(ecdhe));
    const clientHs = derive(handshake, "c hs traffic", transcript);
    const serverHs = derive(handshake, "s hs traffic", transcript);
    const derived2 = derive(handshake, "derived", "");
    const master = mac(derived2, zero);
    const clientAp = derive(master, "c ap traffic", transcript);
    const serverAp = derive(master, "s ap traffic", transcript);
    const finished = expandLabel(clientHs, "finished", []);
    return [early, derived, handshake, clientHs, serverHs, derived2, master, clientAp, serverAp, finished].map(hex);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(11);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("TlsKeySchedule", () => {
    it("matches an independent derivation of every secret", () => {
        const ecdhe = "ECDHE";
        const transcript = "CLIENTHELLO|SERVERHELLO";
        const frames = [...mod.run({ psk: "PSK", ecdhe, transcript })];
        checkFrames(frames);
        const expected = reference("PSK", ecdhe, transcript);
        for (let index = 0; index < 10; index += 1) {
            expect(frames[index]!.meta["secret"]).toBe(expected[index]);
        }
        expect(frames[10]!.meta["handshakeSecrets"]).toEqual([expected[3], expected[4]]);
        expect(frames[10]!.meta["applicationSecrets"]).toEqual([expected[7], expected[8]]);
    });

    it("changes every later secret when the transcript changes", () => {
        const base = [...mod.run({ psk: "PSK", ecdhe: "ECDHE", transcript: "A" })].map((f) => f.meta["secret"]);
        const changed = [...mod.run({ psk: "PSK", ecdhe: "ECDHE", transcript: "B" })].map((f) => f.meta["secret"]);
        // The first three secrets do not depend on the transcript.
        expect(base.slice(0, 3)).toEqual(changed.slice(0, 3));
        expect(base.slice(3, 5)).not.toEqual(changed.slice(3, 5));
        expect(base[7]).not.toBe(changed[7]);
    });

    it("covers every pseudocode line and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(11);
        expect(generator.next().done).toBe(true);
    });
});
