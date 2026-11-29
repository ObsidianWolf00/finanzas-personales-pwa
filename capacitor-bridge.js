import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

window.FinanzasBackup = {
  isNative: () => Capacitor.isNativePlatform(),
  async export(filename, json) {
    const saved = await Filesystem.writeFile({
      path: filename,
      data: json,
      directory: Directory.Cache
    });
    await Share.share({
      title: 'Copia de seguridad · Finanzas personales',
      text: 'Guarda esta copia de seguridad en un lugar privado y seguro.',
      files: [saved.uri],
      dialogTitle: 'Guardar copia de seguridad'
    });
  }
};
