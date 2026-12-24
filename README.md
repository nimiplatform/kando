> **Independent Nimi adaptation** of [kando-menu/kando](https://github.com/kando-menu/kando)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Kando (Nimi v2 Web Studio)

Local-first **Radial Pie-Menu Designer & Marking-Menu Gesture Simulator** adapted from upstream [kando-menu/kando](https://github.com/kando-menu/kando) (baseline commit `cb6171b`, MIT License) for Nimi v2 (`managed-web` + `web`).

## Highlights

- **Interactive Radial Gesture Stage**: Live SVG pie-menu wheel with `atan2` sector detection, press-drag-release marking-menu gesture trails, nested submenus, center breadcrumb back-navigation, quick-select keyboard triggers, and a live Action Trigger Log.
- **Menu Tree & Wedge Editor**: Full CRUD for menus, nested submenus, and action wedges (`Command`, `Hotkey`, `URI / Deep-Link`, `Macro`, `Submenu`) with fixed-angle overrides, icon/emoji customization, accent colors, 4 themes (*Sakura Neon*, *Midnight Glass*, *Warm Parchment*, *Minimal Mono*), and authentic Kando v1/v2 `menus.json` import/export.
- **On-Demand AI Workflow Menu Designer**: Slide-over drawer hosting `<nimi-model-pill slot-id="menu_designer">` that drafts structured 5–8 wedge radial menus with nested submenus via Nimi Runtime and saves them directly into the live wheel.
- **Cross-App Integration Provider**: Passively serves `io.github.nimiplatform.kando.menus.v1` (`menus.list`, `menus.export_json`) when connected to Nimi Runtime.

## Development Commands

```bash
pnpm install
pnpm exec nimi-app sync
pnpm run dev:web          # http://127.0.0.1:4524
pnpm run typecheck
pnpm test
pnpm run build            # dist/renderer (managed-web / desktop-universal)
pnpm run build:web        # dist-web (web carrier)
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```

## Licensing

Upstream source code is licensed under the MIT License (`LICENSE.md`, `LICENSES/MIT.txt`). See `LICENSES/` for preserved upstream license texts.
