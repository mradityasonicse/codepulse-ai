import ts from "typescript";
import type { CodeFile, CompilerDiagnostic } from "@/types/codepulse";

/**
 * Minimal ambient standard library declarations so `ts.createProgram` can run
 * real syntactic + semantic diagnostics purely in memory (even on serverless
 * hosts without full `node_modules/typescript/lib.*.d.ts` disk traversal).
 */
const VIRTUAL_LIB_DTS = `
declare var undefined: undefined;
declare function parseInt(string: string, radix?: number): number;
declare function parseFloat(string: string): number;
declare function isNaN(number: number): boolean;
declare function isFinite(number: number): boolean;
declare function encodeURIComponent(uriComponent: string | number | boolean): string;
declare function decodeURIComponent(encodedURIComponent: string): string;
declare function setTimeout(handler: (...args: any[]) => void, timeout?: number): number;
declare function clearTimeout(id?: number): void;

interface SymbolConstructor { readonly iterator: unique symbol; }
declare var Symbol: SymbolConstructor;
interface IteratorResult<T> { done: boolean; value: T; }
interface IterableIterator<T> extends Iterable<T> { next(): IteratorResult<T>; }

interface Object {
  toString(): string;
  hasOwnProperty(v: PropertyKey): boolean;
}
interface ObjectConstructor {
  readonly prototype: any;
  keys(o: object): string[];
  values<T>(o: { [s: string]: T } | ArrayLike<T>): T[];
  entries<T>(o: { [s: string]: T } | ArrayLike<T>): [string, T][];
  assign<T extends {}, U>(target: T, source: U): T & U;
  getPrototypeOf(o: any): any;
  defineProperty<T>(o: T, p: PropertyKey, attributes: PropertyDescriptor & ThisType<any>): T;
  create(o: object | null): any;
}
declare var Object: ObjectConstructor;

interface Function { apply(this: Function, thisArg: any, argArray?: any): any; call(this: Function, thisArg: any, ...argArray: any[]): any; }
interface CallableFunction extends Function {}
interface NewableFunction extends Function {}
interface PropertyDescriptor { configurable?: boolean; enumerable?: boolean; value?: any; writable?: boolean; }
type PropertyKey = string | number | symbol;
type Partial<T> = { [P in keyof T]?: T[P]; };
type Required<T> = { [P in keyof T]-?: T[P]; };
type Readonly<T> = { readonly [P in keyof T]: T[P]; };
type Record<K extends keyof any, T> = { [P in K]: T; };
type Pick<T, K extends keyof T> = { [P in K]: T[P]; };
type Omit<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;
type Exclude<T, U> = T extends U ? never : T;

interface String {
  length: number;
  trim(): string;
  toLowerCase(): string;
  toUpperCase(): string;
  includes(searchString: string, position?: number): boolean;
  startsWith(searchString: string, position?: number): boolean;
  endsWith(searchString: string, endPosition?: number): boolean;
  indexOf(searchValue: string, fromIndex?: number): number;
  slice(start?: number, end?: number): string;
  split(separator: string | RegExp, limit?: number): string[];
  replace(searchValue: string | RegExp, replaceValue: string): string;
  match(regexp: string | RegExp): RegExpMatchArray | null;
}
interface StringConstructor { (value?: any): string; }
declare var String: StringConstructor;

interface Number { toFixed(fractionDigits?: number): string; toString(radix?: number): string; }
interface NumberConstructor { (value?: any): number; isFinite(number: unknown): boolean; isNaN(number: unknown): boolean; isInteger(number: unknown): boolean; }
declare var Number: NumberConstructor;

interface Boolean {}
interface BooleanConstructor { (value?: any): boolean; }
declare var Boolean: BooleanConstructor;

interface RegExp { test(string: string): boolean; exec(string: string): RegExpExecArray | null; source: string; }
interface RegExpMatchArray extends Array<string> { index?: number; input?: string; }
interface RegExpExecArray extends Array<string> { index: number; input: string; }
interface RegExpConstructor { new(pattern: RegExp | string, flags?: string): RegExp; (pattern: RegExp | string, flags?: string): RegExp; }
declare var RegExp: RegExpConstructor;

interface Array<T> {
  length: number;
  [Symbol.iterator](): IterableIterator<T>;
  push(...items: T[]): number;
  pop(): T | undefined;
  shift(): T | undefined;
  slice(start?: number, end?: number): T[];
  map<U>(callbackfn: (value: T, index: number, array: T[]) => U): U[];
  filter(predicate: (value: T, index: number, array: T[]) => unknown): T[];
  find(predicate: (value: T, index: number, obj: T[]) => unknown): T | undefined;
  some(predicate: (value: T, index: number, array: T[]) => unknown): boolean;
  every(predicate: (value: T, index: number, array: T[]) => unknown): boolean;
  includes(searchElement: T, fromIndex?: number): boolean;
  join(separator?: string): string;
  reduce<U>(callbackfn: (previousValue: U, currentValue: T, currentIndex: number, array: T[]) => U, initialValue: U): U;
  forEach(callbackfn: (value: T, index: number, array: T[]) => void): void;
  sort(compareFn?: (a: T, b: T) => number): this;
}
interface ReadonlyArray<T> extends Array<T> {}
interface ArrayLike<T> { readonly length: number; readonly [n: number]: T; }
interface ArrayConstructor { isArray(arg: any): arg is any[]; from<T>(iterable: Iterable<T> | ArrayLike<T>): T[]; }
declare var Array: ArrayConstructor;

interface Iterable<T> {
  [Symbol.iterator](): IterableIterator<T>;
}
interface Promise<T> {
  then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null): Promise<TResult1 | TResult2>;
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null): Promise<T | TResult>;
  finally(onfinally?: (() => void) | null): Promise<T>;
}
interface PromiseLike<T> { then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null): PromiseLike<TResult1 | TResult2>; }
interface PromiseConstructor {
  new <T>(executor: (resolve: (value: T | PromiseLike<T>) => void, reject: (reason?: any) => void) => void): Promise<T>;
  all<T extends readonly unknown[]>(values: T): Promise<{ -readonly [P in keyof T]: Awaited<T[P]> }>;
  resolve<T>(value: T | PromiseLike<T>): Promise<T>;
  reject<T = never>(reason?: any): Promise<T>;
}
declare var Promise: PromiseConstructor;
type Awaited<T> = T extends PromiseLike<infer U> ? Awaited<U> : T;

interface Map<K, V> { get(key: K): V | undefined; set(key: K, value: V): this; has(key: K): boolean; delete(key: K): boolean; clear(): void; size: number; }
interface MapConstructor { new <K = any, V = any>(): Map<K, V>; }
declare var Map: MapConstructor;

interface Set<T> { add(value: T): this; has(value: T): boolean; delete(value: T): boolean; clear(): void; size: number; }
interface SetConstructor { new <T = any>(values?: readonly T[] | null): Set<T>; }
declare var Set: SetConstructor;

interface Error { name: string; message: string; stack?: string; }
interface ErrorConstructor { new(message?: string): Error; (message?: string): Error; }
declare var Error: ErrorConstructor;
declare var TypeError: ErrorConstructor;
declare var RangeError: ErrorConstructor;
declare var SyntaxError: ErrorConstructor;

interface Math { abs(x: number): number; max(...values: number[]): number; min(...values: number[]): number; round(x: number): number; floor(x: number): number; ceil(x: number): number; random(): number; sqrt(x: number): number; }
declare var Math: Math;

interface JSON { parse(text: string): any; stringify(value: any, replacer?: any, space?: string | number): string; }
declare var JSON: JSON;

interface DateConstructor { now(): number; new(value?: number | string): { toISOString(): string; getTime(): number }; }
declare var Date: DateConstructor;

declare var console: { log(...data: any[]): void; warn(...data: any[]): void; error(...data: any[]): void; };
declare var process: { env: Record<string, string | undefined>; cwd(): string };
declare var globalThis: Record<string, any>;
declare function require(id: string): any;
declare function fetch(input: string, init?: any): Promise<any>;
`;

function normalizeVirtualPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\.\//, "");
}

/**
 * Runs real TypeScript syntactic + semantic compiler diagnostics over an
 * in-memory CodeFile workspace using `ts.createProgram`.
 */
export function runVirtualTscDiagnostics(files: CodeFile[]): CompilerDiagnostic[] {
  const tsFiles = files.filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f.path));
  if (tsFiles.length === 0) return [];

  const fileMap = new Map<string, string>();
  fileMap.set("__lib.d.ts", VIRTUAL_LIB_DTS);

  const rootNames: string[] = ["__lib.d.ts"];
  for (const f of tsFiles) {
    const norm = normalizeVirtualPath(f.path);
    fileMap.set(norm, f.content);
    rootNames.push(norm);
  }

  const compilerOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowJs: true,
    jsx: ts.JsxEmit.ReactJSX,
    noLib: true,
  };

  const host: ts.CompilerHost = {
    getSourceFile(fileName, languageVersion) {
      const norm = normalizeVirtualPath(fileName);
      const text = fileMap.get(norm);
      if (text === undefined) return undefined;
      return ts.createSourceFile(norm, text, languageVersion, true);
    },
    getDefaultLibFileName: () => "__lib.d.ts",
    writeFile: () => {},
    getCurrentDirectory: () => "",
    getDirectories: () => [],
    fileExists: (fileName) => fileMap.has(normalizeVirtualPath(fileName)),
    readFile: (fileName) => fileMap.get(normalizeVirtualPath(fileName)),
    getCanonicalFileName: (fileName) => normalizeVirtualPath(fileName),
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    resolveModuleNames(moduleNames, containingFile) {
      return moduleNames.map((modName) => {
        if (!modName.startsWith(".") && !modName.startsWith("@/")) {
          // External package imports are treated as ambient unless present in workspace
          return undefined;
        }
        let base = "";
        if (modName.startsWith("@/")) {
          base = `src/${modName.slice(2)}`;
        } else {
          const parts = normalizeVirtualPath(containingFile).split("/");
          parts.pop();
          for (const seg of modName.split("/")) {
            if (seg === ".") continue;
            if (seg === "..") parts.pop();
            else parts.push(seg);
          }
          base = parts.join("/");
        }
        const exts = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx"];
        for (const ext of exts) {
          const cand = normalizeVirtualPath(base + ext);
          if (fileMap.has(cand)) {
            return {
              resolvedFileName: cand,
              isExternalLibraryImport: false,
            };
          }
        }
        return undefined;
      });
    },
  };

  const program = ts.createProgram(rootNames, compilerOptions, host);
  const diagnostics: CompilerDiagnostic[] = [];

  for (const sf of program.getSourceFiles()) {
    if (sf.fileName === "__lib.d.ts") continue;
    const syntactic = program.getSyntacticDiagnostics(sf);
    const semantic = program.getSemanticDiagnostics(sf);
    for (const d of [...syntactic, ...semantic]) {
      // Ignore missing ambient third-party module errors (code 2307) for external packages
      if (d.code === 2307 && typeof d.messageText === "string" && !d.messageText.includes("./") && !d.messageText.includes("../")) {
        continue;
      }
      const pos = d.start !== undefined ? sf.getLineAndCharacterOfPosition(d.start) : { line: 0, character: 0 };
      diagnostics.push({
        file: sf.fileName,
        line: pos.line + 1,
        column: pos.character + 1,
        code: d.code,
        category: d.category === ts.DiagnosticCategory.Error ? "error" : "warning",
        message: ts.flattenDiagnosticMessageText(d.messageText, " "),
      });
    }
  }

  return diagnostics.slice(0, 40);
}
