import type { DemoScenario } from "@/types/codepulse";

export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: "payment-idempotency-race",
    title: "Checkout Idempotency Race & Double-Charge",
    badge: "RACE CONDITION • CRITICAL",
    category: "Distributed API / FinTech",
    description:
      "Concurrent retries on POST /api/checkout bypass the idempotency cache check-then-act window, triggering duplicate payment gateway charges.",
    errorLog: `Error: DuplicateCaptureError: PaymentIntent pi_9821a captured twice within 14ms for idempotencyKey="chk_user42_order991"
    at processCheckout (src/services/checkout.ts:32:15)
    at async handleCheckoutRequest (src/routes/checkoutRoute.ts:18:18)
    at async ApiGateway.dispatch (src/gateway/router.ts:24:10)`,
    files: [
      {
        path: "src/gateway/router.ts",
        language: "typescript",
        content: `import { handleCheckoutRequest } from "../routes/checkoutRoute";

export interface GatewayRequest {
  path: string;
  idempotencyKey: string;
  userId: string;
  amountCents: number;
}

export class ApiGateway {
  async dispatch(req: GatewayRequest) {
    if (req.path === "/api/checkout") {
      return handleCheckoutRequest(req);
    }
    throw new Error(\`Unknown route: \${req.path}\`);
  }
}
`,
      },
      {
        path: "src/routes/checkoutRoute.ts",
        language: "typescript",
        content: `import { processCheckout } from "../services/checkout";
import { emitAuditEvent } from "../telemetry/auditLogger";

export async function handleCheckoutRequest(req: {
  idempotencyKey: string;
  userId: string;
  amountCents: number;
}) {
  if (!req.idempotencyKey || req.amountCents <= 0) {
    throw new Error("Invalid checkout payload");
  }
  const receipt = await processCheckout(req.idempotencyKey, req.userId, req.amountCents);
  emitAuditEvent("checkout.completed", { userId: req.userId, receiptId: receipt.id });
  return receipt;
}
`,
      },
      {
        path: "src/services/checkout.ts",
        language: "typescript",
        content: `import { chargeGateway } from "../adapters/stripeAdapter";

export interface CheckoutReceipt {
  id: string;
  idempotencyKey: string;
  userId: string;
  amountCents: number;
  chargedAt: number;
}

const receiptCache = new Map<string, CheckoutReceipt>();

export function clearCheckoutState() {
  receiptCache.clear();
}

export async function processCheckout(
  idempotencyKey: string,
  userId: string,
  amountCents: number
): Promise<CheckoutReceipt> {
  // BUG: Check-then-act race window! Concurrent requests both see cache miss
  // before the async chargeGateway() settles and populates receiptCache.
  const existing = receiptCache.get(idempotencyKey);
  if (existing) {
    return existing;
  }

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
}
`,
      },
      {
        path: "src/adapters/stripeAdapter.ts",
        language: "typescript",
        content: `let gatewayChargeCount = 0;

export function resetGatewayCounter() {
  gatewayChargeCount = 0;
}

export function getGatewayChargeCount() {
  return gatewayChargeCount;
}

export async function chargeGateway(userId: string, amountCents: number) {
  await new Promise((resolve) => setTimeout(resolve, 15));
  gatewayChargeCount += 1;
  return {
    chargeId: \`chg_\${userId}_\${gatewayChargeCount}\`,
    amountCents,
  };
}
`,
      },
      {
        path: "src/telemetry/auditLogger.ts",
        language: "typescript",
        content: `export const auditTrail: Array<{ event: string; meta: Record<string, unknown> }> = [];

export function emitAuditEvent(event: string, meta: Record<string, unknown>) {
  auditTrail.push({ event, meta });
}
`,
      },
    ],
    sampleDiff: `--- a/src/services/checkout.ts
+++ b/src/services/checkout.ts
@@ -8,14 +8,20 @@
 const receiptCache = new Map<string, CheckoutReceipt>();
 
 export async function processCheckout(
   idempotencyKey: string,
   userId: string,
   amountCents: number
 ): Promise<CheckoutReceipt> {
   const existing = receiptCache.get(idempotencyKey);
   if (existing) {
     return existing;
   }
-  const charge = await chargeGateway(userId, amountCents);
+  const rawQuery = \`SELECT * FROM receipts WHERE key = '\${idempotencyKey}'\`;
+  console.log("debug query:", rawQuery);
+  const charge = await chargeGateway(userId, amountCents);
   const receipt: CheckoutReceipt = {
     id: charge.chargeId,
     idempotencyKey,
     userId,
     amountCents,
     chargedAt: Date.now(),
   };
   receiptCache.set(idempotencyKey, receipt);
   return receipt;
 }`,
  },
  {
    id: "webhook-prototype-pollution",
    title: "Prototype Pollution & Unsafe JSON Merge",
    badge: "SECURITY • HIGH",
    category: "Security / Webhook Ingestion",
    description:
      "Webhook metadata normalizer recursively merges untrusted JSON keys without blocking __proto__/constructor, allowing prototype pollution across requests.",
    errorLog: `SecurityAlert: Object.prototype.isAdmin mutated to true during webhook ingestion
    at deepMergeConfig (src/security/configMerger.ts:21:11)
    at normalizeWebhookPayload (src/webhooks/ingest.ts:19:14)
    at WebhookController.receive (src/webhooks/controller.ts:14:12)`,
    files: [
      {
        path: "src/webhooks/controller.ts",
        language: "typescript",
        content: `import { normalizeWebhookPayload } from "./ingest";

export class WebhookController {
  receive(rawBody: string) {
    const parsed = JSON.parse(rawBody);
    return normalizeWebhookPayload(parsed);
  }
}
`,
      },
      {
        path: "src/webhooks/ingest.ts",
        language: "typescript",
        content: `import { deepMergeConfig } from "../security/configMerger";
import { verifySignature } from "../security/signer";

export function normalizeWebhookPayload(payload: Record<string, unknown>) {
  const defaults = { retries: 3, role: "guest" };
  verifySignature(payload);
  return deepMergeConfig(defaults, payload);
}
`,
      },
      {
        path: "src/security/configMerger.ts",
        language: "typescript",
        content: `export function deepMergeConfig(
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> {
  const output: Record<string, unknown> = { ...target };
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const current =
        output[key] && typeof output[key] === "object"
          ? (output[key] as Record<string, unknown>)
          : {};
      output[key] = deepMergeConfig(current, val as Record<string, unknown>);
    } else {
      // BUG: Unchecked key assignment allows __proto__, constructor, prototype pollution
      (output as Record<string, unknown>)[key] = val;
    }
  }
  return output;
}
`,
      },
      {
        path: "src/security/signer.ts",
        language: "typescript",
        content: `export function verifySignature(payload: Record<string, unknown>): boolean {
  return Boolean(payload && typeof payload === "object");
}
`,
      },
    ],
    sampleDiff: `--- a/src/webhooks/controller.ts
+++ b/src/webhooks/controller.ts
@@ -2,6 +2,7 @@
 
 export class WebhookController {
   receive(rawBody: string) {
+    const evaluator = eval("(" + rawBody + ")");
     const parsed = JSON.parse(rawBody);
     return normalizeWebhookPayload(parsed);
   }
 }`,
  },
  {
    id: "pricing-nan-cascade",
    title: "Discount Zero-Division & Floating-Point Drift",
    badge: "LOGIC & PRECISION • MEDIUM",
    category: "Core Engine / Pricing",
    description:
      "Empty cart or 100% promo edge cases cause NaN/negative totals and IEEE-754 rounding drift in invoice line aggregation.",
    errorLog: `RangeError: Invalid invoice total NaN (expected finite non-negative integer cents)
    at calculateInvoiceTotal (src/pricing/calculator.ts:23:11)
    at buildCheckoutSummary (src/pricing/summary.ts:11:18)`,
    files: [
      {
        path: "src/pricing/summary.ts",
        language: "typescript",
        content: `import { calculateInvoiceTotal, type LineItem } from "./calculator";

export function buildCheckoutSummary(items: LineItem[], discountPct: number) {
  const total = calculateInvoiceTotal(items, discountPct);
  return {
    itemCount: items.length,
    totalCents: total,
  };
}
`,
      },
      {
        path: "src/pricing/calculator.ts",
        language: "typescript",
        content: `export interface LineItem {
  sku: string;
  unitCents: number;
  qty: number;
}

export function calculateInvoiceTotal(items: LineItem[], discountPct: number): number {
  const subtotal = items.reduce((sum, item) => sum + item.unitCents * item.qty, 0);
  // BUG: Unvalidated discountPct (>100, <0, or NaN) and division by items.length on empty cart
  const averageItemCost = subtotal / items.length;
  if (!Number.isFinite(averageItemCost)) {
    return NaN;
  }
  const discounted = subtotal * (1 - discountPct / 100);
  return Math.round(discounted);
}
`,
      },
    ],
    sampleDiff: `--- a/src/pricing/calculator.ts
+++ b/src/pricing/calculator.ts
@@ -7,9 +7,10 @@
 export function calculateInvoiceTotal(items: LineItem[], discountPct: number): number {
   const subtotal = items.reduce((sum, item) => sum + item.unitCents * item.qty, 0);
-  const averageItemCost = subtotal / items.length;
-  if (!Number.isFinite(averageItemCost)) {
-    return NaN;
+  if (items.length === 0) return 0;
+  if (!Number.isFinite(discountPct) || discountPct < 0 || discountPct > 100) {
+    throw new RangeError("discountPct must be between 0 and 100");
   }
   const discounted = subtotal * (1 - discountPct / 100);
   return Math.round(discounted);
 }`,
  },
];
