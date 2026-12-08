// Offline open-Checkout-session guard tests; zero Stripe calls.
import { mayStartTestCheckoutWithSessions } from
  "../supabase/functions/stripe-premium-test-checkout/existing-sessions.ts";

const customer = "cus_OnlyAllowedTestCustomer";
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}
Deno.test("no open sessions allows future separately authorized TEST checkout", () => {
  check(mayStartTestCheckoutWithSessions({data: [], has_more: false}, customer),
        "Empty customer session set rejected");
});
Deno.test("one or more open sessions block new checkout", () => {
  for(const status of ["open","complete","expired","unexpected",null]){
    const snapshot={data:[{id:"cs_test_Existing",customer,livemode:false,mode:"subscription",status}],has_more:false};
    check(!mayStartTestCheckoutWithSessions(snapshot,customer),
          "Nonempty open-session endpoint listing allowed another session");
  }
  check(!mayStartTestCheckoutWithSessions({
    data:[{id:"cs_test_First"},{id:"cs_test_Second"}],has_more:false
  },customer),"Duplicate checkout sessions overlooked");
});
Deno.test("missing data, pagination and invalid customer fail closed", () => {
  for(const page of [
    {data:[],has_more:true},
    {data:[],has_more:undefined},
    {has_more:false},
    {data:null,has_more:false},
    {data:"",has_more:false},
  ]){
    check(!mayStartTestCheckoutWithSessions(page,customer),
          "Malformed or incomplete open-session listing permitted");
  }
  for(const invalidCustomer of ["","cus_","user123","cus_bad-uuid"]){
    check(!mayStartTestCheckoutWithSessions({data:[],has_more:false},invalidCustomer),
          "Malformed bound customer accepted");
  }
});
