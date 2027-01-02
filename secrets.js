'use strict';
// Fail closed when OS-backed encryption is unavailable; preserve ciphertext on decryption error.
function available(storage) {
  return storage.isEncryptionAvailable() &&
    !(typeof storage.getSelectedStorageBackend === 'function' && storage.getSelectedStorageBackend() === 'basic_text');
}
const entries = [
  ['ai','apiKey',false], ['ai','keys',true],
  ['sources','joobleKey',false], ['update','token',false]
];
const hasValue = (v, object) => object ? v && typeof v === 'object' && Object.values(v).some(Boolean) : !!v;
function encryptKey(data, storage) {
  const out = JSON.parse(JSON.stringify(data));
  for (const [group, field, object] of entries) {
    const settings = out.settings && out.settings[group];
    if (!settings) continue;
    const enc = field + 'Enc';
    if (hasValue(settings[field], object)) {
      if (!available(storage)) throw new Error('Защищённое хранилище ОС недоступно. Данные не сохранены; ключи не записаны открытым текстом.');
      if (settings[enc]) throw new Error('Сохранённый ключ недоступен. Сначала восстановите доступ к защищённому хранилищу ОС; старый ключ не заменён.');
      settings[enc] = storage.encryptString(object ? JSON.stringify(settings[field]) : settings[field]).toString('base64');
    }
    // Empty legacy key fields contain no secrets, but omit them from sealed storage.
    delete settings[field];
  }
  return out;
}
function decryptKey(data, storage) {
  for (const [group, field, object] of entries) {
    const settings = data.settings && data.settings[group];
    const enc = field + 'Enc';
    if (!settings || !settings[enc]) continue;
    try {
      if (!available(storage)) throw new Error('unavailable');
      const plain = storage.decryptString(Buffer.from(settings[enc], 'base64'));
      settings[field] = object ? JSON.parse(plain) : plain;
      delete settings[enc];
    } catch (_) {
      // Keep ciphertext in the in-memory model for later saves/retry.
      settings[field] = object ? {} : '';
    }
  }
  return data;
}
module.exports = {encryptKey, decryptKey};
