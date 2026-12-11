// Run against an isolated in-memory PostgreSQL engine; never connects to Supabase.
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const { PGlite }=await import(process.env.VQ_PGLITE_MODULE||"@electric-sql/pglite");
const fixture=resolve(root,"supabase/tests/account_deletion_fixture.sql");
let sql=await readFile(fixture,"utf8");
for(const match of [...sql.matchAll(/^\\ir (.+)$/gm)]){const included=await readFile(resolve(dirname(fixture),match[1]),"utf8");sql=sql.replace(match[0],()=>included);}
sql=sql.replace(/^\\set .+$/gm,"");
const db=new PGlite();
try{await db.exec(sql);console.log("PASS account deletion SQL: private grants/RLS, verified ownership, idempotence, fresh admin authorization, real-absence completion guard, audit, cancellation and retention.");}
catch(error){console.error("FAIL account deletion SQL:",error.message,error.code||"");process.exitCode=1;}
finally{await db.close();}
