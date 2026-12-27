## 1. Scope

The only user of `safeStorage` is `safeStorageBackend` in `src/main/core/crypto-backend.ts`, and the only user of `CryptoBackend` is `SecretsService` (`src/main/core/secrets.ts`). The sealed data files and logs use the data key, not `safeStorage`, and are not affected.

## 2. Backend

`CryptoBackend` and `SafeStorageLike` become asynchronous.

```ts
interface CryptoBackend {
  isAvailable(): Promise<boolean>
  encrypt(plain: Buffer): Promise<Buffer>
  decrypt(encrypted: Buffer): Promise<Buffer>
}
```

`SafeStorageLike` declares only `isAsyncEncryptionAvailable`, `encryptStringAsync`, `decryptStringAsync` and `getSelectedStorageBackend?` (not deprecated). The deprecated names are not declared, so a later use does not compile. The base64 wrapping of the bytes stays.

`decrypt` returns `result` of `decryptStringAsync`.

### 2.1 Availability

`isAvailable` answers `true` only when all of these hold:

1. `isAsyncEncryptionAvailable()` resolves `true`.
2. The selected backend is not `basic_text`.
3. Encrypting a fixed non-empty probe string succeeds.

Step 3 is required. In Electron 45.8.2 `isAsyncEncryptionAvailable` resolves `true` as soon as the encryptor object exists, even when the macOS Keychain refused the key; encrypt and decrypt then reject. Without the probe, a refused Keychain would surface as an unclassified error instead of `ENCRYPTION_UNAVAILABLE` as today. A rejected promise in any step answers `false`. The probe must not be empty: an empty string "encrypts" without a key.

As today, a refusal lasts until the app restarts.

### 2.2 `shouldReEncrypt`

Ignored; nothing is rewritten on read. It is set only when the stored bytes came from a key provider other than the one now used for encryption. macOS has one provider, so it is always `false` there. Rewriting inside `get` would add a write path for no gain on the supported platform.

## 3. `SecretsService`: ordering with the added awaits

Today `set` reaches the file queue without yielding, so a later `delete` of the same name runs after it. With asynchronous key store calls the save must not come back after that delete, and the delete must not wait for the key store (the app may lock meanwhile, D-SSA-3).

**Two queues.** Key store work of saves runs in a save queue owned by `SecretsService`, one save after another in the order of the `set` calls. The file queue (`store.modify`) only ever does short reads and writes.

- `set`
  1. Name check, as today.
  2. If the length is out of range: await `isAvailable()`; throw `ENCRYPTION_UNAVAILABLE` if `false`, else `TOO_SHORT` or `TOO_LONG`. Nothing is written or registered.
  3. Otherwise `redactor.register`, then, with no await before it, record the save as pending (`{ name, cancelled: false }`) and append it to the save queue. The whole call is wrapped in `this.data.track(...)`, so a reset waits for it.
  4. In the save queue: availability check, `cipher.encrypt`, `backend.encrypt`, then `store.modify`, whose callback assigns the entry only if the save is not cancelled (checked inside the callback, not before `modify`). The pending record is removed when the save ends, also on failure. A failed save does not stop the queue.
- `delete`, `deleteByPrefix` (and so `clear`): do not enter the save queue. At call time, synchronously, take the list of pending saves whose name matches. Their `modify` callback, after the file was read successfully, marks exactly those as cancelled and removes the entries. It marks them also when no entry exists yet. Saves asked for later are not affected.
- A cancelled save does not write and resolves normally. If the app is locked, it may instead fail with the lock error; nothing is written either way.
- A delete whose own write fails after its callback ran has still cancelled the earlier saves. Accepted: the delete reports the failure.
- Errors keep today's order (name, key store, length, then lock or file errors): the key store is called before the file is read. The former exception for an unreadable file no longer exists.
- `get`: await availability and `backend.decrypt`, then `cipher.decrypt` as today. If the app locks while waiting, `cipher.decrypt` refuses with the lock error unless the caller holds the session.
- `has`, `clearAll`, `names` and `mayHaveEntries` do not change.
- `describe`: if `get` answers `NOT_FOUND` after `has` answered `true` (the entry was deleted while the key store was answering), answer `{ isSet: false }`. Other errors propagate.

**Callers.** A caller that makes several writes for one request must call them all before awaiting any, so that a later request cannot get between them (D-SSA-1 in `src/tools/cert/index.ts`, D-SSA-2 in `src/main/core-channels.ts`). No IPC, UI or file format change.

## 4. Compatibility

**Upgrade.** Electron documents that data written by `encryptString` can be read by `decryptStringAsync`. No migration.

**Downgrade.**

| Platform | Old build reads what the new one wrote | Basis |
|---|---|---|
| macOS | Yes | Read in the sources: both paths use the `v10` prefix, the same Keychain item, the same key derivation (PBKDF2-SHA1, 1003 rounds) and AES-128-CBC. Not run. |
| Windows | Expected | The asynchronous provider writes `v10` with DPAPI-protected AES-256-GCM. The synchronous side was not checked. |
| Linux | Not guaranteed | The asynchronous API has more key providers than the synchronous one. Not checked. |

v1 targets macOS (`architecture-scaffold` design). No downgrade step is needed there.

## 5. Risks

- The first key store access no longer blocks the main process, so the idle lock or another request can run while it waits. Section 3 covers both.
- A macOS Keychain prompt (possible after a new unsigned build) behaves as today apart from not blocking.

## 6. Tests

- `test/helpers/fake-crypto.ts` becomes asynchronous; `test/auth.test.ts` awaits the direct `decrypt` call.
- Backend adapter with a fake `SafeStorageLike`: round trip; unavailable; `basic_text`; availability `true` but encrypt rejects, which must give `ENCRYPTION_UNAVAILABLE` from `set` and `get`; unavailable and too short (or too long) value gives `ENCRYPTION_UNAVAILABLE`; `shouldReEncrypt: true` returns the value and writes nothing.
- With a fake backend whose encrypt is held open: `set` then `delete` of the same name leaves no entry; a reset started during `set` leaves no secrets file.
- "No deprecation warnings": covered by the type (section 2). Reading the log of a running app is a manual check.
- "Data from the previous version" needs the real Keychain and cannot be covered with the fakes. If it can be run without prompting the owner, run it once in real Electron; otherwise record it as verified from documentation and sources only.
- Delete and prefix delete during a pending save, then lock, then release the key store: the entry is gone and the delete succeeded; the save does not write. A save asked for after the delete is stored. Unavailable key store with an unreadable file gives `ENCRYPTION_UNAVAILABLE`.
