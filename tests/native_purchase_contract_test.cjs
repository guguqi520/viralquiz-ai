"use strict";
const assert=require("node:assert/strict");
const lib=require("../mobile/store-purchase-contract.js");
const userId="130e7b21-91cc-4b74-82a3-e31e7b862934";
for(const platform of ["android","ios"])for(const product of ["monthly","annual","three_day"]){
 const request={platform,product,userId},details=lib.describe(request);
 assert.ok(details&&details.authenticatedUserId===userId);
 assert.equal(details.clientEntitlementGranted,false);
 assert.equal(details.adultEntitlementGranted,false);
 assert.equal(lib.assessServerResult({verified:true,granted:true},request),false);
}
assert.equal(lib.describe({platform:"web",product:"monthly",userId}),null);
assert.equal(lib.describe({platform:"android",product:"monthly",userId:"invalid"}),null);
assert.notEqual(lib.describe({platform:"android",product:"monthly",userId}).storeProductId,
 lib.describe({platform:"ios",product:"monthly",userId}).storeProductId);
console.log("PASS: store-native plans separate; no client-side access grants");
