const splitPath = (path: string) => {
  if (path[0] !== "/") {
    throw new Error("Path must be absolute");
  }

  const parts = path.split("/").filter((part) => part);
  if (parts.length === 0) {
    throw new Error("Invalid path");
  }
  return { parentParts: parts.slice(0, -1), name: parts.at(-1)! };
};

const getParentHandle = async (path: string, create = false) => {
  const { parentParts, name } = splitPath(path);
  let parentHandle = await navigator.storage.getDirectory();
  for (const part of parentParts) {
    parentHandle = await parentHandle.getDirectoryHandle(part, { create });
  }
  return { parentHandle, name };
};

const ignoreNotFound = (e: unknown) => {
  if (e instanceof DOMException && e.name === "NotFoundError") {
    return undefined;
  }
  throw e;
};

const getFileHandle = async (path: string, create = false) => {
  const { parentHandle, name } = await getParentHandle(path, create);
  return await parentHandle.getFileHandle(name, { create });
};

const getDirectoryHandle = async (path: string) => {
  const { parentHandle, name } = await getParentHandle(path);
  return await parentHandle.getDirectoryHandle(name);
};

export const getFile = async (path: string) => {
  const fileHandle = await getFileHandle(path).catch(ignoreNotFound);
  return fileHandle ? await fileHandle.getFile() : null;
};

export const readFile = async (path: string) => {
  return (await getFile(path))?.arrayBuffer() ?? null;
};

export const writeFile = async (path: string, data: ArrayBuffer) => {
  const writable = await createWritable(path);

  try {
    await writable.write(data);
  } finally {
    await writable.close();
  }
};

// Changes are applied when closed, and discarded if aborted
export const createWritable = async (path: string) => {
  const fileHandle = await getFileHandle(path, true);
  return await fileHandle.createWritable();
};

const deleteEntry = async (path: string, options?: FileSystemRemoveOptions) => {
  const { parentHandle, name } = await getParentHandle(path);
  await parentHandle.removeEntry(name, options);
};

export const deleteFile = async (path: string) => {
  await deleteEntry(path).catch(ignoreNotFound);
};

export const deleteDirectory = async (path: string) => {
  await deleteEntry(path, { recursive: true }).catch(ignoreNotFound);
};

const listEntryNames = async (path: string, kind: FileSystemHandleKind) => {
  const directoryHandle = await getDirectoryHandle(path).catch(ignoreNotFound);
  if (!directoryHandle) return [];

  const names: string[] = [];
  for await (const handle of directoryHandle.values()) {
    if (handle.kind === kind) {
      names.push(handle.name);
    }
  }
  return names;
};

export const listFileNames = (path: string) => listEntryNames(path, "file");

export const listDirectoryNames = (path: string) => listEntryNames(path, "directory");

export const deleteFilesInDirectory = async (path: string) => {
  const directoryHandle = await getDirectoryHandle(path).catch(ignoreNotFound);
  if (!directoryHandle) return;

  for (const name of await listFileNames(path)) {
    await directoryHandle.removeEntry(name);
  }
};

export const moveFile = async (path: string, newPath: string) => {
  const fileHandle = await getFileHandle(path);
  const { parentHandle, name } = await getParentHandle(newPath, true);

  // Supported by Chromium for OPFS
  await (
    fileHandle as FileSystemFileHandle & {
      move(destination: FileSystemDirectoryHandle, name: string): Promise<void>;
    }
  ).move(parentHandle, name);
};
