import { defineParams } from "@sveltejs/kit/params";
import { z } from "zod";

export const params = defineParams({
  // Starting from 1
  natural: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int()),
  uuid: z.uuidv4(),
  thumbnail: z.literal("thumbnail"),
});
