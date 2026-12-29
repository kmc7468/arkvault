import { defineParams } from "@sveltejs/kit/params";
import { z } from "zod";

export const params = defineParams({
  natural: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int()),
  uuid: z.uuidv4(),
  fileVariant: z.enum(["thumbnail", "rendition"]),
});
