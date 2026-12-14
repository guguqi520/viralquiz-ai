import test from 'node:test';
import assert from 'node:assert/strict';
import {sqlStatements,runSqlScript} from './ad-entitlements-sql-runner.mjs';

test('fixture execution preserves function bodies, quoted identifiers, strings and nested comments',async()=>{
 const statements=[
  '-- a comment;\nBEGIN;',
  'CREATE FUNCTION f() RETURNS void AS $body$ BEGIN PERFORM \'a;b\'; END; $body$ LANGUAGE plpgsql;',
  '/* outer; /* inner; */ done */ SELECT "semi;colon", \'it\'\'s; intact\';',
  String.raw`SELECT E'escaped\';still string', $$dollar;quote$$;`,
  'COMMIT;',
 ];
 const executed=[];
 await runSqlScript({exec:async sql=>executed.push(sql)},statements.join('\n'));
 assert.deepEqual(executed,statements);
});

test('unterminated fixture source is rejected before any statement can execute',async()=>{
 for(const tail of ["SELECT 'open",'SELECT "open','DO $block$ BEGIN','/* open']){
  const executed=[];
  await assert.rejects(runSqlScript({exec:async sql=>executed.push(sql)},'BEGIN; '+tail),/Unterminated SQL/);
  assert.deepEqual(executed,[]);
 }
 assert.deepEqual(sqlStatements('SELECT 1; -- final comment'),['SELECT 1;','-- final comment']);
});

test('a failed SQL assertion stops subsequent statements and retains the error location',async()=>{
 const executed=[];
 await assert.rejects(runSqlScript({exec:async sql=>{
  executed.push(sql);
  if(sql==='SELECT 2;')throw Object.assign(new Error('fixture assertion failed'),{code:'P0001',where:'assertion block'});
 }},'SELECT 1; SELECT 2; SELECT 3;','billing fixture'),error=>{
  assert.equal(error.message,'billing fixture, statement 2: fixture assertion failed');
  assert.equal(error.cause.code,'P0001');
  assert.equal(error.cause.where,'assertion block');
  return true;
 });
 assert.deepEqual(executed,['SELECT 1;','SELECT 2;']);
});
