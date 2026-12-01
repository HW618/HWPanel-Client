import * as SecureStore from 'expo-secure-store';

import type { SecureStoreAdapter } from './CredentialVault';

/**
 * Keychain/Keystore adapter. `keychainAccessible` is set explicitly
 * (credential-vault.md §2); Android backup exclusion is configured in app.json.
 */
export const secureStoreAdapter: SecureStoreAdapter = {
  getItem(key) {
    return SecureStore.getItemAsync(key);
  },

  async setItem(key, value) {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
  },

  deleteItem(key) {
    return SecureStore.deleteItemAsync(key);
  },
};
