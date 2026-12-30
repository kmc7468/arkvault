// `string` would absorb "root" and prevent narrowing
type Uuid = `${string}-${string}-${string}-${string}-${string}`;

type DirectoryId = "root" | Uuid;
type CategoryId = "root" | Uuid;
