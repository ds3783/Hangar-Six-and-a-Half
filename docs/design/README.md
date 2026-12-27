# Hangar 6½ design

Hangar-Six-and-a-Half, shown in the window as "Hangar 6½", is a single-user desktop app (Electron, macOS first) for an operator who runs a few personal servers. Its one tool, "Certificates", reissues a wildcard TLS certificate from the owner's CSR, stores it and deploys it over SSH. The app holds API credentials, so it should read as careful and trustworthy first. The mascot icon is the only playful element.

The mockups follow `../design-prompt.md` and `../deployment-targets-requirements.md`.

## Content

- English, short, literal. State what will happen and what cannot be undone.
- UI strings are used by accessibility labels and automated tests. Do not rename them.
- A stored secret is never shown again. The show/hide button reveals only what has been typed.

## Visual foundations

- One `primary` button per view, labelled with `on-primary` (charcoal, not white).
- Orange means "primary" or "running". Warnings are `warning` yellow-brown with a triangle and a word.
- Every status has a word and an icon shape; colour is never the only cue.
- 13px body, 8px spacing grid, `radius-md` on controls, `radius-lg` on cards and dialogs, flat cards, shadow on modals only.
- Focus ring: 2px `focus`, 2px offset.
- Window 1100 x 720 (minimum 900 x 600), sidebar 200px, status bar one line. Desktop pointer and keyboard only.

## Iconography

16px line icons, 1.6px stroke, drawn in `currentColor` (see `components.js`). Status shapes: dashed circle (pending), turning arc (running), check circle (ok), hourglass (waiting), octagon cross (failed), triangle (warning), lock (stored secret).

## Files in this folder

- `index.html`: open it in a browser. It links to every current mockup.
- `set-password/`, `locked/`, `settings/`, `logs/`, `run/`, `configuration/`: the screens as implemented. Each state is one light and one dark HTML file (`...Dark.html`); `png/` holds the same pictures.
- `deployment-targets/`: the new design of the Deployment targets tab. `deployment-targets-today/`: the same tab as implemented, which the new design replaces.
- `components/`: sheet of the new and changed components.
- `tokens.css`: the tokens, with themes selected by `data-theme`. For the app, use the block below, which follows the system theme.
- `tokens.json`: the same tokens with a usage note for each.
- `components.css`: component styles, the source of `src/renderer/styles.css`. `components.js`: markup helpers and icons of the earlier mockups, which were removed.
- The app icon is `../app-icon.png`, used unchanged.

## CSS custom properties

Paste into `src/renderer/styles.css`:

```css
:root {
  color-scheme: light dark;
  --bg: #FAF7F4;
  --surface: #FFFFFF;
  --surface-sunken: #F2EDE8;
  --border: #DED6CF;
  --border-control: #8A7F86;
  --text: #3A3238;
  --text-muted: #675D64;
  --primary: #FF7A1A;
  --primary-hover: #F56C05;
  --on-primary: #2B2328;
  --primary-text: #9E4300;
  --primary-bg: #FFF0DF;
  --amber: #FFC83D;
  --focus: #C75300;
  --hover: #E9E2DC;
  --selected: #E0D8D2;
  --success: #1B6B3A;
  --success-bg: #E3F3E8;
  --error: #B0231C;
  --error-bg: #FCE9E7;
  --warning: #735500;
  --warning-bg: #FBF0CC;
  --neutral: #5E565C;
  --neutral-bg: #EDE9E5;
  --danger-fill: #B0231C;
  --on-danger: #FFFFFF;
  --scrim: rgba(34,29,33,0.45);
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 8px;
  --shadow-dialog: 0 8px 28px rgba(58,50,56,0.22);
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #221D21;
    --surface: #2C262A;
    --surface-sunken: #1A1619;
    --border: #453D43;
    --border-control: #8F848C;
    --text: #F4EEE8;
    --text-muted: #BEB4BB;
    --primary: #FF8A2E;
    --primary-hover: #FF9D4D;
    --primary-text: #FFA95F;
    --primary-bg: #40291A;
    --focus: #FF8A2E;
    --hover: #2E282C;
    --selected: #41393F;
    --success: #74D89B;
    --success-bg: #1D3427;
    --error: #FFA099;
    --error-bg: #47211F;
    --warning: #EBC85A;
    --warning-bg: #3A3012;
    --neutral: #CBC2C8;
    --neutral-bg: #3A3338;
    --danger-fill: #FFA099;
    --on-danger: #3B0B08;
    --scrim: rgba(0,0,0,0.6);
    --shadow-dialog: 0 8px 28px rgba(0,0,0,0.55);
  }
}
```

## Where the brief and the app differ

The mockups follow the app in each case.

1. A stored credential: the brief says the fixed text `******` is shown. The field is masked, so the app shows six dots; `******` appears only after pressing the show button.
2. "Running and waiting for issuance": step 4 has the status `running` while the app polls. `waiting` appears after the timeout.
3. When no log exists at all, the app shows only "No logs", without the "Logs" heading and the "Month" selector.
4. "Load CSR from a file" uses the system file input. Its button and text follow the system language, not English. The mockups show the English text.

## New design: choose hosts after "Deploy" (Run tab)

Mockups: `run/RunDeploySelect*.html`. Today "Deploy" on the Stored certificate card starts at once on every deployment target.

1. "Deploy" opens the dialog "Deploy certificate". It lists every deployment target with its address and its last result for this certificate. Each time it opens, all hosts that are ready are selected. "Select all" below the list selects every host that is ready; when they are all selected, the button is "Deselect all".
2. "Deploy" in the dialog closes it and runs the commands on the selected hosts only. "Cancel" or Escape closes it; nothing runs and no result changes.
3. With no host selected, "Deploy" is disabled and "Select at least one host." is shown.
4. Only the results of the selected hosts are replaced. A host that is not selected keeps its last result.
5. Only the selected hosts are checked for incomplete settings. Today one incomplete host refuses the whole deployment.
6. A host with "Needs correction" or "Needs confirmation" is not ready: its checkbox is disabled and not selected, and a warning names the reason. If no host is ready, "Select all" and "Deploy" are disabled and "No host is ready to deploy to." is shown. If the deployment is refused, the dialog stays open and shows the error.
7. "Retry host" and "Force redeploy" act on one host and open no dialog. Without any deployment target, no dialog opens and "Add a deployment target first" is shown as today.

## New design: host steps collapsed by default (Run tab)

Mockups: `run/RunDeployFailed*.html` (collapsed) and `run/RunHostExpanded*.html` (two hosts opened).

1. The steps of each host are collapsed by default. A click on its summary line (arrow, name, badge, "(TLS not checked)") opens or closes them, for that host only.
2. The error of a failed host stays visible while collapsed.
3. "Retry host" / "Force redeploy" is at the right end of the summary line and stays visible while collapsed. Pressing it does not open or close the steps.
4. A host without a result or without steps has no arrow.

## New design of the Deployment targets tab

1. New texts: "Connection", "Deployment", "Login", "Not deployed", "Needs correction", "Needs confirmation", "Commands confirmed", "Review commands", "View commands", "These commands run as root (sudo)."
2. A stored host password or passphrase shows the mask and "Stored. Type to replace.", like the credential fields. Today the field is empty.
3. "Save host" stores the connection and the deployment settings, which are two separate requests today. What is shown when only one of them succeeds is not designed.
4. Removing a host also removes its deployment settings (to be settled in the implementation change).
