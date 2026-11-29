import { describe, expect, it } from 'vitest';

import type { FolderDTO, WorkspaceDTO } from '@nexus/contracts';

import { buildTopicTree } from './topic-tree';

const topic = (id: string, name = id): WorkspaceDTO =>
  ({ id, name, documentCount: 0, description: null }) as WorkspaceDTO;

const folder = (
  id: string,
  name: string,
  position: number,
  workspaceIds: string[],
): FolderDTO => ({ id, name, position, workspaceIds });

describe('buildTopicTree', () => {
  it('places filed topics in their folder and leaves the rest unfiled', () => {
    const tree = buildTopicTree(
      [folder('f1', 'Languages', 2, ['b'])],
      [topic('a'), topic('b'), topic('c')],
    );
    expect(tree.folders).toHaveLength(1);
    expect(tree.folders[0]?.topics.map((t) => t.id)).toEqual(['b']);
    expect(tree.unfiled.map((t) => t.id)).toEqual(['a', 'c']);
  });

  it('orders folders by position, then name', () => {
    const tree = buildTopicTree(
      [
        folder('f2', 'Work', 5, []),
        folder('f1', 'Art', 1, []),
        folder('f3', 'Zebra', 5, []),
      ],
      [],
    );
    expect(tree.folders.map((f) => f.name)).toEqual(['Art', 'Work', 'Zebra']);
  });

  it('ignores an assignment to a topic the user cannot read', () => {
    const tree = buildTopicTree(
      [folder('f1', 'Languages', 0, ['missing', 'a'])],
      [topic('a')],
    );
    expect(tree.folders[0]?.topics.map((t) => t.id)).toEqual(['a']);
    expect(tree.unfiled).toEqual([]);
  });

  it('never renders the same topic twice', () => {
    const tree = buildTopicTree(
      [folder('f1', 'One', 0, ['a']), folder('f2', 'Two', 1, ['a'])],
      [topic('a')],
    );
    expect(tree.folders[0]?.topics.map((t) => t.id)).toEqual(['a']);
    expect(tree.folders[1]?.topics).toEqual([]);
    expect(tree.unfiled).toEqual([]);
  });
});
