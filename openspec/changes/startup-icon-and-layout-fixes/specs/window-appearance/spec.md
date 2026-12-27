## ADDED Requirements

### Requirement: Only the app icon is shown at start

From the moment the app appears in the Dock, the Dock SHALL show the app's own icon. The Electron logo SHALL NOT be shown, not even briefly. This applies to the development run (`npm run dev`) and to the packaged app.

#### Scenario: Development run

- **WHEN** the app is started with `npm run dev`
- **THEN** no Electron logo appears in the Dock at any point of the start

#### Scenario: Packaged app

- **WHEN** the packaged app is started
- **THEN** only the app icon appears in the Dock

### Requirement: A long validation CNAME stays inside the page

The CNAME name and the CNAME target SHALL wrap within the width of their column. They SHALL NOT cause a horizontal scroll bar. Each value SHALL be shown in full, and both Copy buttons SHALL stay visible and copy the full value.

#### Scenario: Long name and long target at the minimum window width

- **WHEN** the window is 900x600 and a run shows a CNAME name close to 253 characters with a 63 character label and a target longer than the column, with and without the "(existing record, reused)" suffix
- **THEN** both values wrap onto further lines, no horizontal scroll bar appears, and both Copy buttons are visible

### Requirement: The window as a whole does not scroll on pages with a sidebar

On the Run, Configuration, Deployment targets, Settings and Logs pages, the sidebar (including the app name at its top) and the status bar SHALL stay in place, and the status bar SHALL stay at the bottom edge of the window. Scrolling SHALL move only the area inside the window that has more content than fits. No blank area SHALL appear below the status bar, including while a trackpad gesture continues past the end of the content.

#### Scenario: Scrolling a long page to its end and beyond

- **WHEN** the content of one of these pages is taller than the window and the user keeps scrolling after reaching its end
- **THEN** only the content area has moved, the sidebar and status bar have not, and there is no blank area below the status bar

#### Scenario: Keyboard focus moves to something below the visible area

- **WHEN** focus moves to a control outside the visible part of the content area
- **THEN** the content area scrolls to it and the window itself does not move

### Requirement: Pages without a sidebar stay fully reachable

The set password, unlock (including the reset confirmation), loading and error pages SHALL let the user reach every control when they are taller than the window.

#### Scenario: Minimum window size

- **WHEN** one of these pages is shown in a 900x600 window and is taller than it
- **THEN** every control can be scrolled to and used
