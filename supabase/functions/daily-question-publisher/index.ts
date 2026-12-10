// Deploy with verify_jwt=false: the handler verifies the pinned GitHub OIDC
// identity itself. Supabase user JWTs and browser sessions cannot authorize it.
import { handleDailyPublisher } from "./handler.ts";

if (import.meta.main) Deno.serve((request: Request) => handleDailyPublisher(request));
