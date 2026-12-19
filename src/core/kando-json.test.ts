import { describe, expect, it } from 'vitest';
import {
  exportKandoMenusJson,
  exportSingleMenuJson,
  importKandoMenusJson,
  KANDO_SCHEMA_VERSION,
} from './kando-json';
import { BUILTIN_KANDO_MENUS } from './presets';

describe('Kando menus.json import and export', () => {
  it('round-trips full Kando v2 menus.json including nested submenus and workflows', () => {
    const exported = exportKandoMenusJson(BUILTIN_KANDO_MENUS);
    const parsedRaw = JSON.parse(exported) as { version: string; menus: unknown[] };
    expect(parsedRaw.version).toBe(KANDO_SCHEMA_VERSION);
    expect(parsedRaw.menus).toHaveLength(4);

    const reimported = importKandoMenusJson(exported);
    expect(reimported.detectedVersion).toBe(KANDO_SCHEMA_VERSION);
    expect(reimported.menus).toHaveLength(4);

    const dev = reimported.menus[0]!;
    expect(dev.name).toBe('Developer Flow');
    expect(dev.shortcut).toBe('Ctrl+Space');
    expect(dev.children[0]?.kind).toBe('command');
    expect(dev.children[0]?.command).toBe('wt -d .');
    expect(dev.children[1]?.kind).toBe('submenu');
    expect(dev.children[1]?.children).toHaveLength(5);
    expect(dev.children[3]?.kind).toBe('macro');
    expect(dev.children[5]?.kind).toBe('uri');
    expect(dev.children[5]?.uri).toBe('https://kando.menu/');
  });

  it('round-trips single exported menu JSON envelope', () => {
    const exported = exportSingleMenuJson(BUILTIN_KANDO_MENUS[1]!);
    const reimported = importKandoMenusJson(exported);
    expect(reimported.menus).toHaveLength(1);
    expect(reimported.menus[0]?.name).toBe('Creative Studio');
    expect(reimported.menus[0]?.children[0]?.kind).toBe('submenu');
  });

  it('imports legacy upstream Kando v1 menus.json format accurately', () => {
    const kandoV1 = JSON.stringify({
      version: '1.8.0',
      menus: [
        {
          shortcut: 'Control+Alt+P',
          centered: true,
          tags: ['legacy', 'desktop'],
          root: {
            type: 'submenu',
            name: 'Desktop Classics',
            icon: 'apps',
            iconTheme: 'material-symbols-rounded',
            children: [
              {
                type: 'command',
                name: 'Open Shell',
                icon: 'terminal',
                iconTheme: 'material-symbols-rounded',
                angle: 0,
                data: { command: 'alacritty' },
              },
              {
                type: 'hotkey',
                name: 'Copy',
                icon: 'content_copy',
                iconTheme: 'material-symbols-rounded',
                data: { hotkey: 'Control+C' },
              },
              {
                type: 'uri',
                name: 'Homepage',
                icon: 'public',
                iconTheme: 'material-symbols-rounded',
                data: { uri: 'https://kando.menu' },
              },
            ],
          },
        },
      ],
    });

    const result = importKandoMenusJson(kandoV1);
    expect(result.detectedVersion).toBe('1.8.0');
    expect(result.menus).toHaveLength(1);
    const imported = result.menus[0]!;
    expect(imported.name).toBe('Desktop Classics');
    expect(imported.children[0]?.kind).toBe('command');
    expect(imported.children[0]?.command).toBe('alacritty');
    expect(imported.children[0]?.angle).toBe(0);
    expect(imported.children[0]?.icon).toBe('💻');
    expect(imported.children[1]?.shortcut).toBe('Control+C');
    expect(imported.children[2]?.uri).toBe('https://kando.menu');
  });

  it('rejects empty, malformed, or schema-invalid JSON cleanly', () => {
    expect(() => importKandoMenusJson('')).toThrow(/empty/i);
    expect(() => importKandoMenusJson('{not valid json')).toThrow(/Invalid JSON/i);
    expect(() => importKandoMenusJson('{"menus": []}')).toThrow(/No valid Kando menus/i);
  });
});
