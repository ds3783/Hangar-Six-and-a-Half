## 1. Packaging

- [x] 1.1 Add the command and the electron-builder settings in `package.json` for the eight installers, file names with version, system and architecture (method per `design.md`)
- [x] 1.2 Make a failing target end the command with a non-zero status that names it, with unit tests for the target list and the success and failure summary
- [x] 1.3 App icon for Windows and Linux packages
- [x] 1.4 Add the packaging section to `README.md` and `README_zh.md` with every point of the manuals requirement

## 2. Checks

- [x] 2.1 Run the command; record in `review.md` the file names, sizes and the architecture of the app executable inside each installer (not of the Windows installer program, which is always 32-bit)
- [x] 2.2 After `npm ci` on a clean copy, record whether `node_modules` holds any `.node` file and, in every case, place a dummy one inside a dependency that is packaged (for example `node_modules/ssh2/lib/`) before packaging. List the content of the packages and record that they meet the content requirement. Read the eight installers themselves (the downloaded `7zz` opens the Windows installers and AppImages); where one cannot be opened, read its unpacked build folder and record it as not verified. Read the icons as the icon scenario says
- [x] 2.3 `npm run typecheck`, `npm run lint`, `npm test` and `npm run package` pass
- [ ] 2.4 Owner only (the packaged app uses the real data folder): install the arm64 dmg, unlock, verify one host key; record the result in `review.md`
