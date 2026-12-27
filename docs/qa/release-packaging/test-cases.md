# release-packaging test cases

| ID | Spec scenario | Type | Method |
|---|---|---|---|
| RP-01 | All targets succeed | normal | `npm run dist` in a scratch copy with a stand-in packager; check the 8 real files in `dist/installers/` |
| RP-02 | A target fails (middle, last) | error | stand-in packager exits 1 for one target |
| RP-03 | A target reports success but its file is missing | boundary | stand-in packager writes nothing |
| RP-04 | The app itself does not build | error | syntax error in `src/main/index.ts` of the scratch copy, real electron-vite, stale installers present |
| RP-05 | Version change | boundary | `version` 7.6.5, stand-in packager |
| RP-06 | Inspecting the packages | normal | open all 8 installer files |
| RP-07 | A native module is present before packaging | boundary | developer's run (packaging is not repeated by QA) |
| RP-08 | Owner check | normal | owner only |
| RP-09 | Built packages (icons) | normal | `resedit` on 4 Windows executables; open mac, deb and AppImage icons |
| RP-10 | Reading the manual | normal | read both packaging sections |
| RP-11 | Project tests, typecheck, lint | regression | scratch copy |

Scripts: `evidence/scenarios.sh`, `evidence/eb-stub.js`, `evidence/unpack.sh`, `evidence/icons.cjs`.
