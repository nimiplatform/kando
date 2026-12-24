# Kando — Radial Pie-Menu Designer & Gesture Simulator

Kando is a local-first radial pie-menu studio and marking-menu gesture simulator inspired by the open-source Kando desktop pie menu. Practice directional mouse and pointer gestures on live interactive SVG wheels, build nested submenus with custom angles and shortcuts, switch between four visual themes, import or export authentic Kando `menus.json` configurations, and optionally draft new workflow wheels with the on-demand **AI Workflow Menu Designer**.

## First Steps

1. **Test directional marking gestures right away without signing in** — Kando opens directly into the **Gesture Stage** with four preloaded radial menus (*Developer Flow*, *Creative Studio*, *Window & Media Control*, and *Nimi Companion Ring*). Click any wedge or press, drag outward from the center hub, and release to fire an action along a live gesture trail.
2. **Navigate nested submenus** — Click or drag through submenu wedges (marked with `›`) such as *Git Suite* or *Build & Test* to expand child rings. Click the center medallion, click the reserved parent-back wedge, or press `Escape` to step back up the breadcrumb trail.
3. **Design and customize your own wheels** — Switch to **Menu Editor** to add, reorder, or delete menus, submenus, and action wedges (`Command`, `Hotkey`, `URI / Deep-Link`, `Macro`, or `Submenu`). Tune fixed angles (`0°–359°`), icons, accent colors, quick-select keys, and live visual themes (*Sakura Neon*, *Midnight Glass*, *Warm Parchment*, and *Minimal Mono*).
4. **Export and import Kando `menus.json`** — Open **Import / Export** in the top bar to download or copy your menus in Kando v2 `menus.json` format, or import existing Kando v1/v2 `menus.json` and exported single-menu files into your local studio.

## On-Demand AI Workflow Menu Designer (Nimi Runtime)

Click **AI Designer** in the top bar whenever you want to generate a structured radial menu from a plain-language workflow description through your connected Nimi Runtime:

- **Natural-Language Wheel Drafting** — Describe your workflow (or click **Load Sample Prompt** for a developer ring) and click **Generate Radial Menu** to query the optional `menu_designer` text model slot.
- **One-Click Save to Library** — Preview the generated 5–8 wedges and nested submenus directly in the drawer, then click **Save Menu to Kando Library** to add the wheel to your workspace and immediately load it onto the live Gesture Stage.
- **In-Drawer Model Selection** — Pick or change the model for `menu_designer` inside the AI Designer drawer. If Nimi is disconnected or unconfigured, clicking **Generate Radial Menu** opens Nimi Center for setup while leaving all your local menus, theme selection, and gesture history intact.

## Cross-App Menus Integration

When connected to Nimi Runtime, Kando passively exposes the local integration `io.github.nimiplatform.kando.menus.v1` with two read-only operations:

- `menus.list` — Lists configured Kando radial menus in your local workspace with optional search query, tag, and limit filters.
- `menus.export_json` — Exports your full Kando menu library or a single requested menu as a Kando v2 `menus.json` payload.

## Data Storage & Privacy

- All radial menus, submenu hierarchies, custom angles, selected visual theme, and recent gesture logs are stored locally in your browser (`localStorage`) and can be exported or restored anytime via `menus.json`.
- Kando makes zero direct external network requests, requires zero third-party logins, and collects zero telemetry.
- When you invoke the optional AI Workflow Menu Designer, only your workflow prompt and existing menu names are sent to your configured Nimi Runtime model slot (`menu_designer`).

## Limitations

- As a web and managed-web designer and gesture simulator, Kando simulates command, hotkey, URI, and macro triggers inside the live Action Trigger Log rather than registering global OS-level hotkeys or spawning native desktop shell processes.
- To run simulated menus as system-wide desktop overlays, export your `menus.json` file and load it into the native desktop Kando application.

## Help & Upstream Project

- [Nimi fork](https://github.com/nimiplatform/kando) · [Report an issue](https://github.com/nimiplatform/nimi/issues)
- Upstream Kando project (MIT License): https://github.com/kando-menu/kando
- Upstream Kando documentation & guides: https://kando.menu/
