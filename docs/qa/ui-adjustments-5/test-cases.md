# QA test cases: ui-adjustments-5 (designed before the run)

Source of expectations: `openspec/changes/ui-adjustments-5/specs/cert-config-ui/spec.md` only (all sections; later rulings supersede earlier ones). `design.md` is used only for how to test.
Snapshot under test: src+test+scripts hash c6825582d2e7e9a4, snap id 4e1e13974180 (must be identical at start and end).
Known NOT ASSERTED (agreed with the PM): status line when last four are missing; checkbox state right after a save in the same visit; label wording beyond the spec.
Case IDs: UA5-<group>-<nn>. Test files in `docs/qa/ui-adjustments-5/tests/` (copied to `test/qa/` of a fresh scratch copy and run by explicit path).

## Group C: Configuration tab (jsdom, real certificate tool main side behind window.hangar, real validation and store)
| ID | Spec ref | Case |
|---|---|---|
| C-01 | Provider sections; Rulings QA (headings) | h2 headings on the Configuration tab are exactly Certificate, Namecheap, Cloudflare in this order |
| C-02 | Rulings QA (old names) | heading "Namecheap and Cloudflare" and labels "Namecheap API user", "Namecheap user name" are absent |
| C-03 | Field table (Certificate) | Certificate section holds exactly the two inputs "Wildcard name (for example *.example.com)", "Current Namecheap certificate id" and the note, verbatim |
| C-04 | Field table (Cloudflare), Rulings architect | Cloudflare section holds the note verbatim, then zone name, zone id, Cloudflare API URL in that order, then the token status line; no Namecheap input |
| C-05 | Field table + Placement (checkbox on) | Namecheap section order: username, checkbox, Command user name, IPv4, API URL, key status line; no Cloudflare input in it |
| C-06 | Placement (checkbox off) | Same with the checkbox off: Command user name absent, other order unchanged |
| C-07 | Separate sections scenario | no Cloudflare field in the Namecheap section and no Namecheap field in the Cloudflare section (section of every input) |
| C-08 | Fixed help texts; architect (aria-describedby) | help texts of username, IPv4 and Command user name verbatim, each linked by aria-describedby to an element holding exactly that text; help is rendered after its input |
| C-09 | Fixed help texts; architect (192.0.2.0/24) | no IPv4 address outside 192.0.2.0/24 appears in the page text |
| C-10 | Checkbox label | checkbox exists with accessible name "Use a different user name for commands" |
| C-11 | Status lines | key set with last four: exact text; not set: exact text; same for Cloudflare token; every combination; plain text (no link, no button inside the line), at the end of the own section |
| C-12 | Rulings architect (API URL) | both API URL inputs are plain text inputs, visible without any action; no details/summary element on the tab |
| C-13 | Checkbox off scenario; Mapping | type "alice", checkbox off, save: payload apiUser and userName both "alice"; stored config the same |
| C-14 | Mapping | checkbox on, username alice, Command user name bob: payload apiUser alice, userName bob; stored the same |
| C-15 | Mapping | checkbox off after Command user name typed: that text is not stored and not in the payload at all |
| C-16 | Stored different values scenario | stored apiUser/userName differ: checkbox on at first load, both fields show stored values |
| C-17 | Mapping | stored equal values: checkbox off at first load, Command user name absent; both empty (new config): off |
| C-18 | Developer design 7 | stored differing values, save without edits: same two values sent |
| C-19 | Uncheck keeps the value | checkbox on with bob, uncheck, check: bob shown again; save while off stored userName = username |
| C-20 | Rulings architect (recompute only on read) | after a successful save the checkbox state in the same visit: NOT ASSERTED; observed only |
| C-21 | Reload recomputes | checkbox turned on, save refused as stale, Reload configuration with equal stored values: checkbox off |
| C-22 | Reload recomputes | stored differing, owner unchecks, Reload configuration: checkbox on and stored userName shown |
| C-23 | Checkbox on and empty second field | "Required" under Command user name; nothing stored |
| C-24 | Empty username, checkbox off | exactly one "Required", under "Namecheap username"; nothing for the hidden field; no Command user name field shown |
| C-25 | Validation, checkbox on | both empty: "Required" under both |
| C-26 | Validation, checkbox on | username empty, command filled: "Required" under username only |
| C-27 | Validation | equal values with checkbox on are accepted and stored as they are; after reload (new render) checkbox off |
| C-28 | Invalid address | IPv4 999.1.1.1, IPv6, empty, trailing dot, whitespace-padded: message "Enter the allowlisted public IPv4 address" under the IPv4 field, nothing stored |
| C-29 | Old configuration with one empty value | apiUser alice, userName empty: checkbox on, both fields shown; save refused with Required under Command user name |
| C-30 | Old configuration | apiUser empty, userName bob: checkbox on, both shown; save refused with Required under username |
| C-31 | Old configuration | both empty: checkbox off; nothing filled in automatically |
| C-32 | Boundary | whitespace-only username, checkbox off: observe (main trims for the check) |
| C-33 | Boundary | username with leading/trailing spaces: observe what is stored (spec silent: TBD) |
| C-34 | Boundary | username longer than 20 characters: observe (spec silent: TBD) |
| C-35 | Tabs | switching Configuration > Deployment targets > Configuration keeps checkbox, typed Command user name and username |
| C-36 | Run kept notice | the four kept fields: the page sends the form values and the main process keeps stored values while a run is unfinished (ConfigStore with runInProgress true) while the Namecheap fields are still saved |
| C-37 | Unchanged tabs | Deployment targets tab shows headings Hosts, Deployment targets, Confirm commands, certificate path field, and none of the three config headings; Run tab renders without config headings |
| C-38 | Fixed help texts | help texts on other fields: no help element left dangling (every aria-describedby id resolves) |

## Group R: request baseline
| ID | Spec ref | Case |
|---|---|---|
| R-01 | Request baseline | apiUser == userName: request body carries ApiUser, UserName, ClientIp, ApiKey, Command equal to the pre-change expectation (taken from the stored values) |
| R-02 | Request baseline | apiUser != userName: ApiUser from apiUser and UserName from userName |
| R-03 | Request baseline | all three commands (reissue, getInfo, editDCV) carry the same five parameter names, in the same order, plus CertificateID |
| R-04 | Request baseline | src/tools/cert/namecheap.ts, config.ts, index.ts unchanged: sha256 compared with earlier baselines and file times (reported) |
| R-05 | One username scenario (end to end) | render page, type username, save, read stored config through the main handler, run a client request: both parameters carry the username; key is the stored secret |
| R-06 | Mapping (end to end) | checkbox on, two names: stored and request carry two names |

## Group E: real Electron (scratch build)
E-01 screenshot checkbox off; E-02 screenshot checkbox on; E-03 help text muted style (computed color/font-size differ from normal text, same as the muted class); E-04 section headings computed style; E-05 no horizontal overflow at 900x600 and 1280x800; E-06 checkbox focusable by Tab and toggled by Space; E-07 Command user name appears/disappears; E-08 order of fields in the real DOM. Anything needing manual input: SKIPPED (manual).

## Group G: gates and regression
G-01 npm test; G-02 lint; G-03 typecheck; G-04 build; G-05 scan; G-06 smoke; G-07 package; G-08 test/ui/cert-tabs.test.tsx alone; G-09 old QA regression (known 23 failures); G-10 baseline text dumps (102) vs data-encryption baseline, every differing dump explained by a spec item.

## Group M: mutations of the scratch source (never the repo)
Run against the C and R tests; each must turn red: swap section order; Cloudflare field in the Namecheap section; remove the checkbox; store userName from the hidden field; recompute the checkbox after save; clear hidden text on uncheck; drop aria-describedby; change a help text character; change the Required message; send the same value for both with the checkbox on; remove the IPv4 message; drop a status line; status line as a link; checkbox placed after API URL; both notes merged; API URL collapsed in details; old heading restored. Survivors become new tests.
| C-20b | Rulings architect | equal values saved with the checkbox on: checkbox stays on in the same visit (literal "not recomputed"; added after mutant M05 survived) |
