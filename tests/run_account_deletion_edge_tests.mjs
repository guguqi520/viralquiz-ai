// Node 24 runs the dependency-free Edge contracts with network fully mocked.
const cases=[];
globalThis.Deno={test(name,fn){cases.push({name,fn});}};
await import("./account_deletion_edge_test.ts");
for(const test of cases){await test.fn();console.log("PASS "+test.name);}
console.log(`${cases.length} account-deletion Edge tests passed; no network calls.`);
