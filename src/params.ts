import { defineParams } from "@sveltejs/kit/params";
import { z } from "zod";
import { IdSchema } from "#trpc/schemas.ts";

export const params = defineParams({
  natural: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int()),
  uuid: IdSchema,
  fileVariant: z.enum(["thumbnail", "rendition"]),
});
