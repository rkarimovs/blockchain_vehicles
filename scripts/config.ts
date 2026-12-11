// The one place scripts read their configuration from the environment (validated with zod).
import { z } from "zod";

const environmentSchema = z.object({
  CONSORTIUM_ID_KEY: z.string().min(1, "Set CONSORTIUM_ID_KEY in .env (see .env.example)."),
});

/** Returns the validated script configuration, or throws with a message naming the missing variable. */
export function readScriptConfig(): z.infer<typeof environmentSchema> {
  return environmentSchema.parse(process.env);
}
