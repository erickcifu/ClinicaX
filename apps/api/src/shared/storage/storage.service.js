import { LocalStorageProvider } from "./providers/local.storage.js";

const STORAGE_PROVIDER =
  process.env.STORAGE_PROVIDER || "local";

function createProvider() {
  switch (STORAGE_PROVIDER) {
    case "local":
      return new LocalStorageProvider();

    default:
      throw new Error(
        `STORAGE_PROVIDER no soportado: ${STORAGE_PROVIDER}`
      );
  }
}

const provider = createProvider();

export const storageService = {
  save(params) {
    return provider.save(params);
  },

  openRead(params) {
    return provider.openRead(params);
  },

  delete(params) {
    return provider.delete(params);
  },
};
