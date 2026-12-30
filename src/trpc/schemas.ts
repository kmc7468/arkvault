import { z } from "zod";

// Compared as strings, so only the canonical form is accepted
const UuidStringSchema = z.uuidv4().lowercase();

// `z.uuidv4()` is inferred as `string`
export const IdSchema = z.custom<Uuid>((value) => UuidStringSchema.safeParse(value).success);
export const DirectoryIdSchema = z.union([z.literal("root"), IdSchema]);
export const CategoryIdSchema = DirectoryIdSchema;
export const PositiveIntSchema = z.int().positive();
export const Base64Schema = z.base64().nonempty();

export const EncryptedNameSchema = {
  name: Base64Schema,
  nameIv: Base64Schema,
};

export const toCiphertext = (ciphertext: string, iv: string) => ({ ciphertext, iv });
