import { optionsSchema } from "@/registry/fold-ui/lib/fold-ui/origami/check";

/** Every option of the origami SDK as JSON Schema, for editors and agents. */
export async function GET() {
  return Response.json(optionsSchema, { headers: { "Access-Control-Allow-Origin": "*" } });
}
