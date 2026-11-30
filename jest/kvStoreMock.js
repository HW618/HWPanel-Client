/**
 * Jest stand-in for `expo-sqlite/kv-store`: the real module needs a native
 * SQLite database, which does not exist in the test environment.
 */
const store = new Map();

module.exports = {
  __esModule: true,
  default: {
    getItem: async (key) => (store.has(key) ? store.get(key) : null),
    removeItem: async (key) => {
      store.delete(key);
    },
    setItem: async (key, value) => {
      store.set(key, value);
    },
  },
};
