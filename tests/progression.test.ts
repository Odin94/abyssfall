import assert from "node:assert/strict";
import test from "node:test";
import { progression, saveMeta } from "../src/game/progression.ts";

test("a blocked save keeps progress in memory and later saves can recover", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const original = progression.meta;
  try {
    let blocked = true;
    let saved = "";
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        setItem(key: string, value: string) {
          if (blocked) throw new DOMException("Storage denied", "SecurityError");
          if (key === "abyssal-meta") saved = value;
        },
      },
    });
    progression.meta = { xp: 42, best: 701, lv: {} };
    saveMeta();
    assert.equal(progression.meta.xp, 42);
    blocked = false;
    saveMeta();
    assert.deepEqual(JSON.parse(saved), progression.meta);
  } finally {
    progression.meta = original;
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
