import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../free-quest.js", import.meta.url), "utf8");
const context = vm.createContext({});
vm.runInContext(source, context);
const call = name => vm.runInContext(name, context);

test("quest completion only tracks the three free categories", () => {
  const mark = call("freeQuestMark");
  const sanitize = call("freeQuestSanitize");
  assert.deepEqual(Array.from(sanitize(["visual","logic","logic","adult","__proto__"])),["logic","visual"]);
  assert.deepEqual(Array.from(mark([], "logic")),["logic"]);
  assert.deepEqual(Array.from(mark(["logic"], "logic")),["logic"]);
  assert.deepEqual(Array.from(mark(["logic"], "adult")),["logic"]);
  assert.deepEqual(Array.from(mark(["visual","logic"], "trivia")),["logic","trivia","visual"]);
  assert.deepEqual(Array.from(sanitize({completed:["logic"]})),[]);
});
test("next free challenge prefers an incomplete category", () => {
  const next = call("freeQuestNext");
  assert.equal(next([], ""), "logic");
  assert.equal(next(["logic"], "logic"), "trivia");
  assert.equal(next(["logic","trivia"], "trivia"), "visual");
  assert.equal(next(["logic","trivia","visual"], "visual"), "logic");
  assert.equal(next(["logic","trivia","visual"], ""), "logic");
});
test("quest is offline and contains no billing or adult unlock", () => {
  for (const token of ["fetch(", "OPENAI_API_KEY", "stripe", "checkout", "adult-questions"]) {
    assert.equal(source.includes(token),false);
  }
});
