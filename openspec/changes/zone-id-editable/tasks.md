## 1. Design

- [x] 1.1 Architect: design.md

## 2. Implementation

- [x] 2.1 Save stores the zone id during an unfinished run (`ConfigStore.saveDetailed` in `src/tools/cert/config.ts`); test both scenarios
- [x] 2.2 Update the note in the Cloudflare section of the Configuration tab
- [x] 2.3 A validation record written under a previous zone id (design.md section 3, `src/tools/cert/workflow.ts`, `dcv` shape in `ui/types.ts`); tests of design.md section 5
- [x] 2.4 Change the existing cases that expect the zone id to be kept during a run: `test/cert/config.test.ts`, `config-saving.test.ts`, `index.test.ts`, `test/ui/cert-config-sections.test.tsx` (asserts the old note text)
