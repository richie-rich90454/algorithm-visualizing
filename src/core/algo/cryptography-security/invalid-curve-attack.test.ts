/**
 * invalid-curve-attack.test.ts - Independent point arithmetic, residue checks,
 * public-key verification, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./invalid-curve-attack";
import type { VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
}

/** Brute-force modular inverse, deliberately different from the module's extended Euclid. */
function inv(value: number, prime: number): number {
    for (let i = 1; i < prime; i += 1) {
        if ((value * i) % prime === 1) return i;
    }
    return 0;
}

function add(p: Point | null, q: Point | null, a: number, prime: number): Point | null {
    if (!p) return q;
    if (!q) return p;
    let slope: number;
    if (p.x === q.x) {
        if ((p.y + q.y) % prime === 0) return null;
        slope = ((3 * p.x * p.x + a) * inv(2 * p.y, prime)) % prime;
    } else {
        slope = (((q.y - p.y + prime) % prime) * inv((q.x - p.x + prime) % prime, prime)) % prime;
    }
    const x = ((slope * slope - p.x - q.x) % prime + prime) % prime;
    const y = ((slope * (p.x - x) - p.y) % prime + prime) % prime;
    return { x, y };
}

function mul(k: number, point: Point | null, a: number, prime: number): Point | null {
    let result: Point | null = null;
    let addend = point;
    let scalar = k;
    while (scalar > 0) {
        if (scalar & 1) result = add(result, addend, a, prime);
        addend = add(addend, addend, a, prime);
        scalar >>= 1;
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("InvalidCurveAttack", () => {
    const input = mod.defaultInput as { prime: number; a: number; b: number; privateKey: number };

    it("recovers a residue that reproduces the victim point on every rogue curve", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const modulusFrames = frames.filter((frame) => typeof frame.meta["order"] === "number");
        expect(modulusFrames.length).toBeGreaterThan(0);
        for (const frame of modulusFrames) {
            const order = Number(frame.meta["order"]);
            const residue = Number(frame.meta["residue"]);
            expect(residue).toBeGreaterThanOrEqual(0);
            expect(residue).toBeLessThan(order);
            const rogue = { x: Number(frame.meta["rogueX"]), y: Number(frame.meta["rogueY"]) };
            const computed = mul(residue, rogue, input.a, input.prime);
            const victimX = Number(frame.meta["victimX"]);
            if (victimX === -1) {
                expect(computed).toBeNull();
            } else {
                expect(computed?.x).toBe(victimX);
                expect(computed?.y).toBe(Number(frame.meta["victimY"]));
            }
        }
    });

    it("matches the input key and the published public key", () => {
        const frames = [...mod.run(input)];
        const setup = frames[0] as VisualFrame;
        const generator = { x: Number(setup.meta["genX"]), y: Number(setup.meta["genY"]) };
        const publicKey = { x: Number(setup.meta["publicX"]), y: Number(setup.meta["publicY"]) };
        expect(mul(input.privateKey, generator, input.a, input.prime)).toEqual(publicKey);
        const final = (frames[frames.length - 1] as VisualFrame).meta;
        expect(Number(final["recovered"])).toBe(input.privateKey);
        expect(final["matches"]).toBe(true);
        expect(mul(Number(final["recovered"]), generator, input.a, input.prime)).toEqual(publicKey);
    });

    it("produces identical frames on repeated runs", () => {
        const first = JSON.stringify([...mod.run(input)]);
        const second = JSON.stringify([...mod.run(input)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
