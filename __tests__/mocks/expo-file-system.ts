module.exports = {
  documentDirectory: 'file:///data/user/0/com.linguamind.app/files/',
  getInfoAsync: async () => ({ exists: false }),
  makeDirectoryAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  deleteAsync: async () => undefined,
  getFreeDiskStorageAsync: async () => Number.MAX_SAFE_INTEGER,
  moveAsync: async () => undefined,
  downloadAsync: async () => ({ status: 200, uri: '' }),
  createDownloadResumable: () => ({
    downloadAsync: async () => undefined,
    pauseAsync: async () => undefined,
    cancelAsync: async () => undefined,
  }),
  writeAsStringAsync: async () => undefined,
  readAsStringAsync: async () => '{}',
};
