import type { FolderDTO, WorkspaceDTO } from '@nexus/contracts';

export interface FolderGroup {
  id: string;
  name: string;
  topics: WorkspaceDTO[];
}

export interface TopicTree {
  folders: FolderGroup[];
  /** Topics the user has not filed anywhere. */
  unfiled: WorkspaceDTO[];
}

/**
 * Build the rail's tree from two independent lists: the user's folders (each
 * carrying the workspace ids it holds) and the topics they can read.
 *
 * Pure so the shapes can be tested without a browser, and tolerant on purpose:
 * an assignment pointing at a topic the user can no longer read is ignored
 * rather than rendered as a ghost row, and a topic assigned to two folders
 * (impossible by key, possible by a future bug) lands in the first one only.
 */
export function buildTopicTree(
  folders: readonly FolderDTO[],
  topics: readonly WorkspaceDTO[],
): TopicTree {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  const claimed = new Set<string>();

  const groups: FolderGroup[] = [...folders]
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map((folder) => {
      const groupTopics: WorkspaceDTO[] = [];
      for (const workspaceId of folder.workspaceIds) {
        const topic = byId.get(workspaceId);
        if (!topic || claimed.has(workspaceId)) continue;
        claimed.add(workspaceId);
        groupTopics.push(topic);
      }
      return { id: folder.id, name: folder.name, topics: groupTopics };
    });

  return {
    folders: groups,
    unfiled: topics.filter((topic) => !claimed.has(topic.id)),
  };
}
