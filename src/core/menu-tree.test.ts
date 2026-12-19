import { describe, expect, it } from 'vitest';
import {
  addWedgeToParent,
  cloneMenu,
  countMenuStats,
  createWedgeItem,
  deleteWedgeById,
  findWedgeById,
  getLevelAtPath,
  reorderWedgeById,
  updateWedgeById,
} from './menu-tree';
import { BUILTIN_KANDO_MENUS } from './presets';

describe('Kando menu tree mutations', () => {
  const devMenu = BUILTIN_KANDO_MENUS[0]!;

  it('resolves root and nested submenu levels with breadcrumbs', () => {
    const rootLevel = getLevelAtPath(devMenu, []);
    expect(rootLevel.depth).toBe(0);
    expect(rootLevel.parentName).toBe('Developer Flow');
    expect(rootLevel.items.length).toBe(6);

    const subLevel = getLevelAtPath(devMenu, ['dev-git-suite']);
    expect(subLevel.depth).toBe(1);
    expect(subLevel.parentName).toBe('Git Suite');
    expect(subLevel.breadcrumbs.map((b) => b.name)).toEqual([
      'Developer Flow',
      'Git Suite',
    ]);
    expect(subLevel.items.length).toBe(5);
  });

  it('adds wedges at root and inside nested submenus immutably', () => {
    const newRootItem = createWedgeItem({
      name: 'Deploy Prod',
      kind: 'command',
      command: 'pnpm deploy',
    });
    const withRoot = addWedgeToParent(devMenu, null, newRootItem);
    expect(withRoot.children.length).toBe(devMenu.children.length + 1);
    expect(devMenu.children.length).toBe(6);

    const newChild = createWedgeItem({
      name: 'Git Diff',
      kind: 'command',
      command: 'git diff --stat',
    });
    const withChild = addWedgeToParent(withRoot, 'dev-git-suite', newChild);
    const gitSuite = findWedgeById(withChild.children, 'dev-git-suite');
    expect(gitSuite?.children?.some((c) => c.name === 'Git Diff')).toBe(true);
  });

  it('updates wedge fields including setting and clearing fixed angles', () => {
    const fixed = updateWedgeById(devMenu, 'dev-terminal', {
      name: 'PowerShell',
      angle: 45,
      command: 'pwsh',
    });
    const found = findWedgeById(fixed.children, 'dev-terminal');
    expect(found?.name).toBe('PowerShell');
    expect(found?.angle).toBe(45);
    expect(found?.command).toBe('pwsh');

    const cleared = updateWedgeById(fixed, 'dev-terminal', { angle: undefined });
    const afterClear = findWedgeById(cleared.children, 'dev-terminal');
    expect(afterClear?.angle).toBeUndefined();
  });

  it('reorders and deletes wedges at both root and submenu depths', () => {
    const movedDown = reorderWedgeById(devMenu, 'dev-terminal', 'down');
    expect(movedDown.children[1]?.id).toBe('dev-terminal');

    const movedUp = reorderWedgeById(movedDown, 'dev-terminal', 'up');
    expect(movedUp.children[0]?.id).toBe('dev-terminal');

    const removedNested = deleteWedgeById(devMenu, 'dev-git-stash');
    expect(findWedgeById(removedNested.children, 'dev-git-stash')).toBeNull();
    expect(findWedgeById(removedNested.children, 'dev-git-suite')?.children?.length).toBe(4);
  });

  it('computes recursive menu statistics and clones with fresh IDs', () => {
    const stats = countMenuStats(devMenu);
    expect(stats.submenuCount).toBe(2);
    expect(stats.totalWedges).toBe(15);
    expect(stats.maxDepth).toBe(2);

    const copied = cloneMenu(devMenu);
    expect(copied.id).not.toBe(devMenu.id);
    expect(copied.name).toBe('Developer Flow Copy');
    expect(copied.children[0]?.id).not.toBe(devMenu.children[0]?.id);
  });
});
