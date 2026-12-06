import { readFileSync } from "node:fs";
import type { z } from "zod";

/** Reads a JSON config file and validates it; the error names the file and the problem. */
export function loadJsonConfig<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
): z.infer<Schema> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read config file ${path}.`, { cause: error });
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`Config file ${path} is invalid: ${result.error.message}`);
  }
  return result.data;
}
