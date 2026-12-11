/**
 * bbp-pi-hex-digits.ts - BBP hexadecimal digit extraction for pi.
 *
 * The Bailey-Borwein-Plouffe formula expresses pi as a sum that lets us pull
 * out one hexadecimal digit without computing all the earlier ones:
 *
 *   pi = sum_k 16^-k (4/(8k+1) - 2/(8k+4) - 1/(8k+5) - 1/(8k+6)).
 *
 * Multiplying by 16^n and keeping only the fractional part, the integer part
 * of each exponent is reduced modulo the denominator, so the work is modular
 * exponentiation plus a short tail.
 *
 * Time:  O(n log n) per digit for the modular powers.
 * Space: O(1) beyond the emitted frames.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function powmod16(exp: number, mod: number): number {
    let result = 1;
    let base = 16 % mod;
    let e = exp;
    while (e > 0) {
        if (e & 1) result = (result * base) % mod;
        base = (base * base) % mod;
        e >>= 1;
    }
    return result;
}

function series(j: number, n: number): number {
    let s = 0;
    for (let k = 0; k <= n; k += 1) {
        const d = 8 * k + j;
        s += powmod16(n - k, d) / d;
        s -= Math.floor(s);
    }
    for (let k = n + 1; k <= n + 40; k += 1) {
        s += 16 ** (n - k) / (8 * k + j);
    }
    return s - Math.floor(s);
}

function hexDigit(n: number): number {
    const x = 4 * series(1, n) - 2 * series(4, n) - series(5, n) - series(6, n);
    const frac = x - Math.floor(x);
    return Math.min(15, Math.max(0, Math.floor(16 * frac)));
}

function hexEntities(digits: number[], hot: number): VisualEntity[] {
    return digits.map((d, i) => ({
        id: `hex-${i}`,
        type: "character" as const,
        label: d.toString(16).toUpperCase(),
        value: d,
        state: (i === hot ? "comparing" : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { position?: number; count?: number } | null) ?? {};
    const position = Math.max(0, Math.min(64, Math.floor(typeof task.position === "number" ? task.position : 0)));
    const count = Math.max(1, Math.min(32, Math.floor(typeof task.count === "number" ? task.count : 8)));
    const digits: number[] = [];
    for (let i = 0; i < count; i += 1) digits.push(hexDigit(position + i));
    const hex = digits.map((d) => d.toString(16).toUpperCase()).join("");
    let step = 0;

    const frame = (shown: number, description: string, codeLineNumber: number, hot: number): VisualFrame => ({
        stepNumber: step,
        entities: hexEntities(digits.slice(0, shown), hot),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            position,
            count,
            prefix: hex.slice(0, shown),
            digits: hex,
            known: "243F6A8885A308D3",
        },
    });

    yield frame(0, `BBP extraction of ${count} hexadecimal digit(s) of pi starting at position ${position}.`, 0, -1);
    step += 1;

    for (let i = 0; i < count; i += 1) {
        yield frame(i, `Digit ${position + i}: sum the four denominator families with modular exponentiation.`, 1, i);
        step += 1;
        yield frame(i, `Add the short tail for k > n and keep the fractional part.`, 2, i);
        step += 1;
        yield frame(
            i + 1,
            `Digit ${position + i} is ${digits[i]!.toString(16).toUpperCase()} from the fractional part times sixteen.`,
            3,
            i,
        );
        step += 1;
    }

    yield frame(count, `Done: pi hexadecimal digits ${position}..${position + count - 1} are ${hex}.`, 4, -1);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A base-16 expansion is just a sequence of digits obtained by repeatedly multiplying the fractional part by sixteen. The BBP formula writes pi as a sum of simple rational terms, one family per denominator 8k+1, 8k+4, 8k+5, 8k+6. To reach position n, multiply by 16^n: the early terms become integers times powers of sixteen, so only their residues modulo the denominator matter, while the late terms are tiny and can be summed directly.",
        invariants: [
            "For every term with k at most n, reducing 16^(n-k) modulo 8k+j preserves its fractional contribution.",
            "Dropping the integer part after each addition keeps the running value bounded and accurate.",
            "The neglected tail is smaller than 16^-40 times a constant, far below the spacing between digits.",
        ],
        correctness:
            "The BBP identity is an exact rearrangement of the Taylor series of arctangent at 1/2, so the infinite sum equals pi. Multiplying the identity by 16^n and splitting each term at k = n is exact: the integer part contributes nothing to the fractional part after reduction, and the tail is summed as written. Taking the fractional part and multiplying by sixteen yields the next hexadecimal digit, which is the standard digit extraction argument.",
        complexityRationale:
            "Each of the n early terms needs one modular exponentiation, O(log n) multiplications on small integers, and there are four denominator families, giving O(n log n) per extracted digit. Only a handful of scalar variables are stored, so auxiliary space is constant; the emitted frames account for the visible output.",
        uses: [
            "Verifying hexadecimal digits of pi at an arbitrary offset",
            "A demonstration of spigot-style digit extraction",
            "Testing high-performance floating-point and modular arithmetic",
        ],
        references: [
            "Bailey, Borwein, and Plouffe, On the Rapid Computation of Various Polylogarithmic Constants, Mathematics of Computation, 1997",
            "Bailey, The BBP Algorithm for Pi, 2006",
            "Borwein and Bailey, Mathematics by Experiment, Chapter 3",
        ],
        workedExample:
            "At position 0 the modular parts are just 1/(8k+j) for k = 0, so 4/1 - 2/4 - 1/5 - 1/6 has fractional part about 0.1333. Multiplying by sixteen gives 2.133, so the first hexadecimal digit after the point is 2. Pi starts 3.243F6A88..., matching that 2 followed by 4.",
    },
    id: "bbp-pi-hex-digits",
    name: "BBP Pi Hex Digits",
    category: "math",
    complexity: { time: "O(n log n) per digit", space: "O(1)" },
    defaultInput: { position: 0, count: 8 },
    visualType: "text",
    run,
    pseudocode: [
        "read the hexadecimal position n and how many digits to extract",
        "for each denominator family, sum the modular terms",
        "add the short tail and keep the fractional part",
        "multiply the fractional part by sixteen and take the floor",
        "done: report the requested run of hexadecimal digits",
        ],
};

export default module;
