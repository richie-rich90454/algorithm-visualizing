/**
 * blackjack-optimal-strategy-dp.test.ts - Independent expectimax oracle,
 * dealer-distribution validity, known strategy cells, frame shape,
 * pseudocode coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { analyzeHand, dealerDistribution } from "./blackjack-optimal-strategy-dp";

type Act = "hit" | "stand" | "double";
const PROBS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 4].map((w) => w / 13);

function draw(total: number, soft: boolean, value: number): { total: number; soft: boolean } {
    if (value === 1) {
        return total + 11 <= 21 && soft
            ? { total: total + 11, soft: true }
            : { total: total + 1, soft };
    }
    let next = total + value;
    let nextSoft = soft;
    if (next > 21 && soft) {
        next -= 10;
        nextSoft = false;
    }
    return { total: next, soft: nextSoft };
}

/** Independent dealer distribution as a plain probability array 0..22. */
function dealerOracle(upcard: number): number[] {
    const memo = new Map<string, number[]>();
    const rec = (total: number, soft: boolean): number[] => {
        const key = `${total},${soft}`;
        const cached = memo.get(key);
        if (cached) return cached;
        const out = new Array<number>(23).fill(0);
        if (total > 21) {
            out[22] = 1;
        } else if (total >= 17) {
            out[total] = 1;
        } else {
            for (let value = 1; value <= 10; value += 1) {
                const { total: next, soft: nextSoft } = draw(total, soft, value);
                const sub = rec(next, nextSoft);
                for (let t = 0; t <= 22; t += 1) out[t] = (out[t] ?? 0) + (PROBS[value - 1] ?? 0) * (sub[t] ?? 0);
            }
        }
        memo.set(key, out);
        return out;
    };
    return rec(upcard, upcard === 11);
}

/** Independent expectimax returning the best action for one hand. */
function actionOracle(total: number, soft: boolean, upcard: number): Act {
    const dist = dealerOracle(upcard);
    const stand = (t: number): number => {
        let ev = 0;
        for (let d = 17; d <= 22; d += 1) {
            const p = dist[d] ?? 0;
            if (p === 0) continue;
            if (d > 21) ev += p;
            else if (d > t) ev -= p;
            else if (d < t) ev += p;
        }
        return ev;
    };
    const memo = new Map<string, { ev: number; act: Act }>();
    const rec = (t: number, s: boolean, canDouble: boolean): { ev: number; act: Act } => {
        const key = `${t},${s},${canDouble}`;
        const cached = memo.get(key);
        if (cached) return cached;
        const st = stand(t);
        let hit = 0;
        for (let value = 1; value <= 10; value += 1) {
            const { total: next, soft: nextSoft } = draw(t, s, value);
            hit += (PROBS[value - 1] ?? 0) * (next > 21 ? -1 : rec(next, nextSoft, false).ev);
        }
        let best = st;
        let act: Act = "stand";
        if (hit > best) {
            best = hit;
            act = "hit";
        }
        if (canDouble) {
            let one = 0;
            for (let value = 1; value <= 10; value += 1) {
                const { total: next, soft: nextSoft } = draw(t, s, value);
                one += (PROBS[value - 1] ?? 0) * (next > 21 ? -1 : stand(next));
            }
            if (2 * one > best) {
                best = 2 * one;
                act = "double";
            }
        }
        const result = { ev: best, act };
        memo.set(key, result);
        return result;
    };
    return rec(total, soft, true).act;
}

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return Array.from(mod.run(input));
}

describe("BlackjackOptimalStrategy", () => {
    it("dealer distributions are probabilities that include busts", () => {
        for (let upcard = 2; upcard <= 11; upcard += 1) {
            const dist = dealerDistribution(upcard);
            let sum = 0;
            for (const p of dist.values()) sum += p;
            expect(sum).toBeCloseTo(1, 9);
            for (const [total, p] of dist) {
                expect(total).toBeGreaterThanOrEqual(17);
                expect(total).toBeLessThanOrEqual(22);
                expect(p).toBeGreaterThan(0);
            }
        }
    });

    it("matches an independent expectimax oracle for every hand", () => {
        for (let total = 4; total <= 21; total += 1) {
            for (let upcard = 2; upcard <= 11; upcard += 1) {
                expect(analyzeHand(total, false, upcard).action).toBe(actionOracle(total, false, upcard));
            }
        }
        for (let total = 12; total <= 21; total += 1) {
            for (let upcard = 2; upcard <= 11; upcard += 1) {
                expect(analyzeHand(total, true, upcard).action).toBe(actionOracle(total, true, upcard));
            }
        }
    });

    it("agrees with well-known basic-strategy cells", () => {
        expect(analyzeHand(20, false, 10).action).toBe("stand");
        expect(analyzeHand(16, false, 7).action).toBe("hit");
        expect(analyzeHand(15, false, 10).action).toBe("hit");
        expect(analyzeHand(11, false, 6).action).toBe("double");
        expect(analyzeHand(18, true, 9).action).toBe("hit");
        expect(analyzeHand(19, true, 9).action).toBe("stand");
        expect(analyzeHand(12, false, 4).action).toBe("stand");
    });

    it("keeps every expected value inside the payoff bounds", () => {
        for (let total = 4; total <= 21; total += 1) {
            for (let upcard = 2; upcard <= 11; upcard += 1) {
                const ev = analyzeHand(total, false, upcard).ev;
                expect(ev).toBeGreaterThanOrEqual(-1);
                expect(ev).toBeLessThanOrEqual(2);
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const all = frames();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBe(28 * 10);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            used.add(frame.codeLineNumber ?? 0);
        });
        expect(used.size).toBe(lines.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
