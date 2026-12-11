import {createHandler} from "./handler.ts";
// The gateway must accept user JWTs. The handler independently validates the
// JWT with Supabase Auth and requires a confirmed, non-anonymous email account.
Deno.serve(createHandler({env:name=>Deno.env.get(name)}));
