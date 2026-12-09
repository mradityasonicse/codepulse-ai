import vm from "node:vm";
import ts from "typescript";
import type { VerificationRunResult } from "@/types/codepulse";

interface RegisteredTest {
  name: string;
  fn: () => unknown | Promise<unknown>;
}

function compileAndPrepareSandbox(moduleSource: string, testCode: string): RegisteredTest[] {
  const transpiledModule = ts.transpileModule(moduleSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  // Strip relative module imports so tests bind directly to sandboxed module exports
  const cleanedTest = testCode
    .replace(/import\s+[\s\S]*?from\s+["'][^"']+["'];?/g, "")
    .replace(/export\s+\{\s*\};?/g, "");

  const transpiledTest = ts.transpileModule(cleanedTest, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const moduleObj = { exports: {} as Record<string, unknown> };
  const testRegistry: RegisteredTest[] = [];

  const assertApi = {
    equal(actual: unknown, expected: unknown, msg?: string) {
      if (actual !== expected) {
        throw new Error(msg ?? `Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      }
    },
    deepEqual(actual: unknown, expected: unknown, msg?: string) {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(
          msg ?? `Deep equality failed: ${JSON.stringify(actual)} !== ${JSON.stringify(expected)}`
        );
      }
    },
    ok(value: unknown, msg?: string) {
      if (!value) {
        throw new Error(msg ?? `Expected truthy value, got ${String(value)}`);
      }
    },
    throws(fn: () => unknown, msg?: string) {
      let threw = false;
      try {
        fn();
      } catch {
        threw = true;
      }
      if (!threw) {
        throw new Error(msg ?? "Expected function to throw, but it resolved cleanly");
      }
    },
  };

  const expectFn = (actual: unknown) => ({
    toBe(expected: unknown) {
      assertApi.equal(actual, expected);
    },
    toEqual(expected: unknown) {
      assertApi.deepEqual(actual, expected);
    },
    toBeTruthy() {
      assertApi.ok(actual);
    },
    toBeLessThan(n: number) {
      if (typeof actual !== "number" || actual >= n) {
        throw new Error(`Expected ${String(actual)} < ${n}`);
      }
    },
    toThrow() {
      if (typeof actual !== "function") {
        throw new Error("expect(fn).toThrow() requires a function");
      }
      assertApi.throws(actual as () => unknown);
    },
  });

  let fallbackSeq = 0;
  const sandboxState = Object.create(null) as Record<string, unknown>;
  const BLOCKED_PROPS = new Set(["__proto__", "constructor", "prototype"]);

  const requireShim = () =>
    new Proxy(
      {},
      {
        get(_target, prop: string) {
          if (prop === "__esModule") return true;
          if (BLOCKED_PROPS.has(prop)) return undefined;
          return (...args: unknown[]) => {
            const override = Object.prototype.hasOwnProperty.call(sandboxState, prop)
              ? sandboxState[prop]
              : undefined;
            if (typeof override === "function") {
              return (override as (...a: unknown[]) => unknown)(...args);
            }
            // Deterministic async fallback for adapter functions like chargeGateway
            fallbackSeq += 1;
            const seq = fallbackSeq;
            return new Promise((resolve) =>
              setTimeout(
                () =>
                  resolve({
                    chargeId: `chg_sim_${seq}`,
                    amountCents: typeof args[1] === "number" ? args[1] : 0,
                  }),
                5
              )
            );
          };
        },
      }
    );

  const contextObj: Record<string, unknown> = {
    module: moduleObj,
    exports: moduleObj.exports,
    require: requireShim,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setTimeout,
    clearTimeout,
    Promise,
    Object,
    Array,
    Map,
    Set,
    JSON,
    Math,
    Number,
    String,
    Boolean,
    Error,
    TypeError,
    RangeError,
    RegExp,
    Date,
    assert: assertApi,
    expect: expectFn,
    describe: (_name: string, fn: () => void) => fn(),
    it: (name: string, fn: () => unknown | Promise<unknown>) => {
      testRegistry.push({ name, fn });
    },
    test: (name: string, fn: () => unknown | Promise<unknown>) => {
      testRegistry.push({ name, fn });
    },
  };
  contextObj.globalThis = sandboxState;

  const context = vm.createContext(contextObj, {
    codeGeneration: { strings: false, wasm: false },
  });

  vm.runInContext(transpiledModule, context, { timeout: 1000 });
  for (const [key, val] of Object.entries(moduleObj.exports)) {
    context[key] = val;
  }
  vm.runInContext(transpiledTest, context, { timeout: 1000 });

  return testRegistry;
}

/**
 * Executes generated regression tests against module code in an isolated Node VM
 * (supports async tests with a strict 1500ms timeout and zero filesystem/network access).
 */
export async function runSandboxedVerificationAsync(
  moduleSource: string,
  testCode: string
): Promise<VerificationRunResult> {
  const startAll = performance.now();
  const logs: VerificationRunResult["logs"] = [];

  try {
    const testRegistry = compileAndPrepareSandbox(moduleSource, testCode);

    for (const t of testRegistry) {
      const tStart = performance.now();
      try {
        await Promise.race([
          Promise.resolve(t.fn()),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Test timed out (>1500ms)")), 1500)
          ),
        ]);
        logs.push({
          name: t.name,
          status: "pass",
          durationMs: Math.max(1, Math.round(performance.now() - tStart)),
        });
      } catch (err) {
        logs.push({
          name: t.name,
          status: "fail",
          durationMs: Math.max(1, Math.round(performance.now() - tStart)),
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  } catch (err) {
    logs.push({
      name: "Sandbox Compilation / Execution",
      status: "fail",
      durationMs: Math.max(1, Math.round(performance.now() - startAll)),
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const passedTests = logs.filter((l) => l.status === "pass").length;
  const failedTests = logs.filter((l) => l.status === "fail").length;

  return {
    passed: failedTests === 0 && passedTests > 0,
    totalTests: logs.length,
    passedTests,
    failedTests,
    durationMs: Math.max(1, Math.round(performance.now() - startAll)),
    logs,
  };
}
