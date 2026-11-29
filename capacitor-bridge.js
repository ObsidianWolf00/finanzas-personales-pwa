import { Capacitor, registerPlugin } from '@capacitor/core';

const BackupSaver = registerPlugin('BackupSaver');

window.FinanzasBackup = {
  isNative: () => Capacitor.isNativePlatform(),
  async export(filename, json) {
    return await BackupSaver.save({ filename, content: json });
  },
  async import() {
    return await BackupSaver.load();
  }
};
