// Node 24 fallback for the dependency-free Deno tests. CI also performs Deno check/test.
const cases = [];
globalThis.Deno = { test(name, fn) { cases.push({ name, fn }); } };
await import("./player_analytics_edge_test.ts");
for (const test of cases) {
  await test.fn();
  console.log("PASS " + test.name);
}
console.log(`${cases.length} player Edge tests passed; no network calls.`);
