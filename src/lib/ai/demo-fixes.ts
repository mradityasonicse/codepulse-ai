import type { SynthesizedFix } from "@/lib/ai/patch-synthesizer";

/** Deterministic fix and regression test for the async checkout idempotency race condition. */
export function fixCheckoutIdempotencyRace(): SynthesizedFix {
  const patchedContent = `import { chargeGateway } from "../adapters/stripeAdapter";

export interface CheckoutReceipt {
  id: string;
  idempotencyKey: string;
  userId: string;
  amountCents: number;
  chargedAt: number;
}

const receiptCache = new Map<string, CheckoutReceipt>();
const inFlightCharges = new Map<string, Promise<CheckoutReceipt>>();

export function clearCheckoutState() {
  receiptCache.clear();
  inFlightCharges.clear();
}

export async function processCheckout(
  idempotencyKey: string,
  userId: string,
  amountCents: number
): Promise<CheckoutReceipt> {
  const existing = receiptCache.get(idempotencyKey);
  if (existing) {
    return existing;
  }

  // Coalesce concurrent requests sharing an idempotencyKey onto a single promise lock
  const pending = inFlightCharges.get(idempotencyKey);
  if (pending) {
    return pending;
  }

  const execution = (async () => {
    const charge = await chargeGateway(userId, amountCents);
    const receipt: CheckoutReceipt = {
      id: charge.chargeId,
      idempotencyKey,
      userId,
      amountCents,
      chargedAt: Date.now(),
    };
    receiptCache.set(idempotencyKey, receipt);
    return receipt;
  })();

  inFlightCharges.set(idempotencyKey, execution);
  try {
    return await execution;
  } finally {
    inFlightCharges.delete(idempotencyKey);
  }
}
`;
  const testCode = `describe("processCheckout idempotency gate", () => {
  it("coalesces concurrent requests into a single gateway charge", async () => {
    let calls = 0;
    globalThis.chargeGateway = async (userId: string, amountCents: number) => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { chargeId: "chg_" + userId + "_" + calls, amountCents };
    };

    clearCheckoutState();
    const [r1, r2, r3] = await Promise.all([
      processCheckout("chk_user42_order991", "user42", 4900),
      processCheckout("chk_user42_order991", "user42", 4900),
      processCheckout("chk_user42_order991", "user42", 4900),
    ]);

    expect(calls).toBe(1);
    expect(r1.id).toBe(r2.id);
    expect(r2.id).toBe(r3.id);
  });

  it("isolates distinct idempotency keys cleanly", async () => {
    clearCheckoutState();
    const a = await processCheckout("key_A", "u1", 1000);
    const b = await processCheckout("key_B", "u1", 2000);
    expect(a.amountCents).toBe(1000);
    expect(b.amountCents).toBe(2000);
    expect(a.id === b.id).toBe(false);
  });
});
`;
  return {
    title: "Non-Atomic Check-Then-Act Race Condition in Idempotency Cache",
    summary:
      "Concurrent checkout requests read `receiptCache.get(idempotencyKey)` before the first `await chargeGateway(...)` settles, causing multiple parallel payment captures. Adding an `inFlightCharges` promise coalescing map with `try/finally` cleanup guarantees single-flight execution per key.",
    category: "race-condition",
    severity: "critical",
    lineRange: [19, 36],
    confidence: 96,
    patchedContent,
    testFilename: "checkout.idempotency.test.ts",
    testCode,
  };
}

/** Deterministic fix and regression test for recursive config merge prototype pollution. */
export function fixPrototypePollution(): SynthesizedFix {
  const patchedContent = `const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function deepMergeConfig(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const output: Record<string, unknown> = { ...target };
  for (const key of Object.keys(source)) {
    if (FORBIDDEN_KEYS.has(key)) {
      continue;
    }
    const val = source[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const current =
        Object.prototype.hasOwnProperty.call(output, key) &&
        output[key] &&
        typeof output[key] === "object"
          ? (output[key] as Record<string, unknown>)
          : {};
      output[key] = deepMergeConfig(current, val as Record<string, unknown>);
    } else {
      Object.defineProperty(output, key, {
        value: val,
        writable: true,
        enumerable: true,
        configurable: true,
      });
    }
  }
  return output;
}
`;
  const testCode = `describe("deepMergeConfig prototype pollution guard", () => {
  it("blocks __proto__ and constructor pollution attempts", () => {
    const malicious = JSON.parse('{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"pwned":true}},"role":"viewer"}');
    const merged = deepMergeConfig({ retries: 3, role: "guest" }, malicious);
    expect(Object.getPrototypeOf(merged)).toBe(Object.getPrototypeOf({}));
    expect((merged as Record<string, unknown>).isAdmin).toBe(undefined);
    expect(({} as Record<string, unknown>).isAdmin).toBe(undefined);
    expect(merged.role).toBe("viewer");
    expect(merged.retries).toBe(3);
  });
});
`;
  return {
    title: "Prototype Pollution via Unfiltered Recursive Key Assignment",
    summary:
      "Recursive object merging copies `__proto__`, `constructor`, and `prototype` keys directly from parsed JSON payloads. Filtering forbidden keys and using `Object.defineProperty` eliminates prototype chain mutation.",
    category: "security",
    severity: "high",
    lineRange: [6, 17],
    confidence: 95,
    patchedContent,
    testFilename: "configMerger.security.test.ts",
    testCode,
  };
}

/** Deterministic fix and regression test for invoice division-by-zero & discount overflow. */
export function fixInvoiceCalculator(): SynthesizedFix {
  const patchedContent = `export interface LineItem {
  sku: string;
  unitCents: number;
  qty: number;
}

export function calculateInvoiceTotal(items: LineItem[], discountPct: number): number {
  if (!Array.isArray(items) || items.length === 0) {
    return 0;
  }
  if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
    throw new RangeError("discountPct must be a finite number between 0 and 100");
  }

  const subtotal = items.reduce((sum, item) => {
    const line = Math.max(0, item.unitCents) * Math.max(0, item.qty);
    return sum + line;
  }, 0);

  const discounted = subtotal * (1 - discountPct / 100);
  return Math.round(discounted);
}
`;
  const testCode = `describe("calculateInvoiceTotal edge-case guards", () => {
  it("returns 0 for empty cart without NaN division", () => {
    expect(calculateInvoiceTotal([], 15)).toBe(0);
  });

  it("rejects out-of-range discounts", () => {
    expect(() => calculateInvoiceTotal([{ sku: "A", unitCents: 1000, qty: 1 }], 150)).toThrow();
    expect(() => calculateInvoiceTotal([{ sku: "A", unitCents: 1000, qty: 1 }], -5)).toThrow();
  });

  it("computes rounded integer cents accurately", () => {
    expect(calculateInvoiceTotal([{ sku: "A", unitCents: 1999, qty: 2 }], 10)).toBe(3598);
  });
});
`;
  return {
    title: "Zero-Division NaN Cascade & Unbounded Discount Range",
    summary:
      "Dividing `subtotal / items.length` produces `NaN` on empty carts, and `discountPct` is never range-checked (`0..100`). Adding an early empty-cart return and strict finite bounds check prevents invalid invoice totals.",
    category: "logic-error",
    severity: "medium",
    lineRange: [8, 16],
    confidence: 97,
    patchedContent,
    testFilename: "calculator.edge.test.ts",
    testCode,
  };
}
