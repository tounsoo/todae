'use client';

import {
  Badge,
  Breadcrumbs,
  Button,
  CodeBlock,
  Dialog,
  EmptyState,
  ErrorMessage,
  Field,
  Form,
  Label,
  Link,
  Menu,
  ScrollArea,
  Splitter,
  Stack,
  Text,
  Toolbar,
  Tree,
  useAnnouncer,
  useInlineEdit,
  type FormErrors,
} from '@tounsoo/todae';
import {
  Check,
  Ellipsis,
  File,
  FileCode,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  PanelLeft,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import styles from './FileExplorer.module.css';

type FileNode = {
  id: string;
  name: string;
  kind: 'file';
  language: string;
  content: string;
};

type FolderNode = {
  id: string;
  name: string;
  kind: 'folder';
  children: readonly ExplorerNode[];
};

type ExplorerNode = FileNode | FolderNode;

type NodeMatch = {
  node: ExplorerNode;
  trail: readonly ExplorerNode[];
  parent: FolderNode | null;
};

const DEFAULT_SIDEBAR_WIDTH = 200;

const INITIAL_TREE: readonly ExplorerNode[] = [
  {
    id: 'n-src',
    name: 'src',
    kind: 'folder',
    children: [
      {
        id: 'n-components',
        name: 'components',
        kind: 'folder',
        children: [
          {
            id: 'n-button-tsx',
            name: 'Button.tsx',
            kind: 'file',
            language: 'TypeScript',
            content: `import { Button } from '@tounsoo/todae';\n\nexport function SaveButton({ dirty }: { dirty: boolean }) {\n  return (\n    <Button.Root type="submit" aria-disabled={!dirty || undefined}>\n      Save changes\n    </Button.Root>\n  );\n}`,
          },
          {
            id: 'n-tree-tsx',
            name: 'Tree.tsx',
            kind: 'file',
            language: 'TypeScript',
            content: `import { Tree } from '@tounsoo/todae';\n\nexport function Outline() {\n  return (\n    <Tree.Root aria-label="Outline" defaultValue="intro">\n      <Tree.Item value="intro">\n        <Tree.Label>Introduction</Tree.Label>\n      </Tree.Item>\n    </Tree.Root>\n  );\n}`,
          },
        ],
      },
      {
        id: 'n-hooks',
        name: 'hooks',
        kind: 'folder',
        children: [
          {
            id: 'n-use-selection-ts',
            name: 'useSelection.ts',
            kind: 'file',
            language: 'TypeScript',
            content: `export function selectNextId(ids: readonly string[], removed: string): string | null {\n  const index = ids.indexOf(removed);\n  if (index === -1) return ids[0] ?? null;\n  return ids[index + 1] ?? ids[index - 1] ?? null;\n}`,
          },
        ],
      },
      {
        id: 'n-index-ts',
        name: 'index.ts',
        kind: 'file',
        language: 'TypeScript',
        content: `export const PACKAGE_NAME = '@acme/workspace';\nexport const SUPPORTED_LOCALES = ['en', 'ko'] as const;`,
      },
    ],
  },
  {
    id: 'n-tokens',
    name: 'tokens',
    kind: 'folder',
    children: [
      {
        id: 'n-resolver-json',
        name: 'resolver.json',
        kind: 'file',
        language: 'JSON',
        content: `{\n  "version": "2025.10",\n  "sets": {\n    "core": { "sources": [{ "$ref": "./core.json" }] },\n    "contract": { "sources": [{ "$ref": "./contract.json" }] }\n  }\n}`,
      },
    ],
  },
  {
    id: 'n-readme-md',
    name: 'README.md',
    kind: 'file',
    language: 'Markdown',
    content: `# Workspace package\n\nBrowse files in the Tree sidebar, jump upward with Breadcrumbs, rename in the header, or right-click any tree item for actions.`,
  },
];

const INITIAL_EXPANDED: readonly string[] = ['n-src', 'n-components'];

function findNodeWithTrail(
  nodes: readonly ExplorerNode[],
  targetId: string,
  trail: readonly ExplorerNode[] = [],
  parent: FolderNode | null = null,
): NodeMatch | null {
  for (const node of nodes) {
    const nextTrail = [...trail, node];
    if (node.id === targetId) return { node, trail: nextTrail, parent };
    if (node.kind === 'folder') {
      const hit = findNodeWithTrail(node.children, targetId, nextTrail, node);
      if (hit) return hit;
    }
  }
  return null;
}

function updateNodeName(nodes: readonly ExplorerNode[], targetId: string, nextName: string): ExplorerNode[] {
  return nodes.map((node) => {
    if (node.id === targetId) return { ...node, name: nextName };
    if (node.kind === 'folder') {
      return { ...node, children: updateNodeName(node.children, targetId, nextName) };
    }
    return node;
  });
}

function addFileToFolder(nodes: readonly ExplorerNode[], parentId: string | null, file: FileNode): ExplorerNode[] {
  if (parentId === null) return [...nodes, file];
  return nodes.map((node) => {
    if (node.kind === 'folder' && node.id === parentId) {
      return { ...node, children: [...node.children, file] };
    }
    if (node.kind === 'folder') {
      return { ...node, children: addFileToFolder(node.children, parentId, file) };
    }
    return node;
  });
}

function removeNodeById(nodes: readonly ExplorerNode[], targetId: string): ExplorerNode[] {
  const next: ExplorerNode[] = [];
  for (const node of nodes) {
    if (node.id === targetId) continue;
    if (node.kind === 'folder') {
      next.push({ ...node, children: removeNodeById(node.children, targetId) });
    } else {
      next.push(node);
    }
  }
  return next;
}

function siblingNames(nodes: readonly ExplorerNode[], parentId: string | null, excludeId?: string): Set<string> {
  const siblings =
    parentId === null
      ? nodes
      : ((findNodeWithTrail(nodes, parentId)?.node as FolderNode | undefined)?.children ?? []);
  return new Set(siblings.filter((item) => item.id !== excludeId).map((item) => item.name.toLowerCase()));
}

function countDescendants(folder: FolderNode): number {
  let count = 0;
  for (const child of folder.children) {
    count += 1;
    if (child.kind === 'folder') count += countDescendants(child);
  }
  return count;
}

function validateName(raw: string, taken: ReadonlySet<string>): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return 'Enter a file or folder name.';
  if (/^\.+$/.test(trimmed) || /[\\/]/.test(trimmed)) {
    return 'Names cannot contain slashes or dots only.';
  }
  if (taken.has(trimmed.toLowerCase())) {
    return `"${trimmed}" already exists in this folder.`;
  }
  return null;
}

function languageForName(name: string): string {
  if (/\.tsx?$/.test(name)) return 'TypeScript';
  if (name.endsWith('.json')) return 'JSON';
  if (name.endsWith('.md')) return 'Markdown';
  if (name.endsWith('.css')) return 'CSS';
  return 'Plain text';
}

function FileGlyph({ name }: { name: string }) {
  if (/\.(tsx?|css|json)$/.test(name)) return <FileCode aria-hidden="true" />;
  if (name.endsWith('.md')) return <FileText aria-hidden="true" />;
  return <File aria-hidden="true" />;
}

function TreeBranch({
  nodes,
  expanded,
}: {
  nodes: readonly ExplorerNode[];
  expanded: readonly string[];
}) {
  return nodes.map((node) => (
    <Tree.Item key={node.id} value={node.id} data-node-id={node.id}>
      <Tree.Label>
        <Tree.Icon>
          {node.kind === 'folder' ? (
            expanded.includes(node.id) ? (
              <FolderOpen />
            ) : (
              <Folder />
            )
          ) : (
            <FileGlyph name={node.name} />
          )}
        </Tree.Icon>
        {node.name}
      </Tree.Label>
      {node.kind === 'folder' ? (
        <Tree.Group>
          <TreeBranch nodes={node.children} expanded={expanded} />
        </Tree.Group>
      ) : null}
    </Tree.Item>
  ));
}

export default function FileExplorerExample() {
  const sidebarId = useId();
  const titleId = useId();
  const renameErrorId = useId();
  const newFileInputId = useId();

  const detailHeadingRef = useRef<HTMLElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const newFileInputRef = useRef<HTMLInputElement>(null);
  const nextIdCounter = useRef(1);

  const [tree, setTree] = useState<readonly ExplorerNode[]>(INITIAL_TREE);
  const [expanded, setExpanded] = useState<string[]>([...INITIAL_EXPANDED]);
  const [selectedId, setSelectedId] = useState<string | null>('n-button-tsx');
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [lastSidebarWidth, setLastSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileSession, setNewFileSession] = useState(0);
  const [newFileName, setNewFileName] = useState('');
  const [newFileErrors, setNewFileErrors] = useState<FormErrors>({});
  const [newFileFromMenu, setNewFileFromMenu] = useState(false);
  const [newFileRestore, setNewFileRestore] = useState<'heading' | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteFromMenu, setDeleteFromMenu] = useState(false);
  const [deleteRestore, setDeleteRestore] = useState<'heading' | 'reset' | null>(null);

  const announce = useAnnouncer();

  const match = selectedId ? findNodeWithTrail(tree, selectedId) : null;
  const selected = match?.node ?? null;
  const trail = match?.trail ?? [];
  const parentFolder = match?.parent ?? null;

  const targetFolder: FolderNode | null =
    selected?.kind === 'folder' ? selected : parentFolder;

  const takenForRename = selected
    ? siblingNames(tree, parentFolder?.id ?? null, selected.id)
    : new Set<string>();

  const edit = useInlineEdit({
    value: selected?.name ?? '',
    onCommit: (draft) => {
      if (!selected) return false;
      const problem = validateName(draft, takenForRename);
      if (problem) return false;
      const nextName = draft.trim();
      setTree((prev) => updateNodeName(prev, selected.id, nextName));
      announce(`Renamed ${selected.name} to ${nextName}`);
    },
  });

  const renameError = edit.editing ? validateName(edit.draft, takenForRename) : null;

  const selectNode = (id: string) => {
    if (edit.editing) edit.cancel();
    setSelectedId(id);
  };

  const ensureExpanded = (folderIds: readonly string[]) => {
    setExpanded((prev) => {
      const merged = new Set(prev);
      for (const id of folderIds) merged.add(id);
      return [...merged];
    });
  };

  const handleTreeResize = (next: number) => {
    if (next > 0) setLastSidebarWidth(next);
    setSidebarWidth(next);
  };

  const toggleSidebar = () => {
    setSidebarWidth(sidebarWidth === 0 ? lastSidebarWidth : 0);
  };

  const syncContextTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const item = target.closest('[data-node-id]');
    const nodeId = item?.getAttribute('data-node-id');
    if (nodeId && nodeId !== selectedId) {
      selectNode(nodeId);
    }
  };

  const handleContextMenu = (event: MouseEvent<HTMLElement>) => {
    syncContextTarget(event.target);
  };

  const handleContextKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const isContextKey =
      event.key === 'ContextMenu' ||
      (event.key === 'F10' && event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey);
    if (isContextKey) {
      syncContextTarget(event.target);
    }
  };

  const openNewFileDialog = (fromMenu = false) => {
    if (edit.editing) edit.cancel();
    setNewFileFromMenu(fromMenu);
    setNewFileRestore(null);
    setNewFileSession((n) => n + 1);
    setNewFileName('');
    setNewFileErrors({});
    setNewFileOpen(true);
  };

  const handleCreateFile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetParentId = targetFolder?.id ?? null;
    const taken = siblingNames(tree, targetParentId);
    const problem = validateName(newFileName, taken);
    if (problem) {
      if (newFileErrors.filename === problem) newFileInputRef.current?.focus();
      setNewFileErrors({ filename: problem });
      return;
    }
    const trimmed = newFileName.trim();
    const newId = `n-custom-${nextIdCounter.current++}`;
    const created: FileNode = {
      id: newId,
      name: trimmed,
      kind: 'file',
      language: languageForName(trimmed),
      content: `export const fileName = '${trimmed}';\n`,
    };
    setTree((prev) => addFileToFolder(prev, targetParentId, created));
    if (targetParentId) ensureExpanded([targetParentId]);
    setSelectedId(newId);
    setNewFileRestore('heading');
    setNewFileOpen(false);
    setNewFileName('');
    setNewFileErrors({});
    announce(
      targetFolder
        ? `Created ${trimmed} in ${targetFolder.name}`
        : `Created ${trimmed} in workspace root`,
    );
  };

  const openDeleteDialog = (fromMenu = false) => {
    if (!selected) return;
    if (edit.editing) edit.cancel();
    setDeleteFromMenu(fromMenu);
    setDeleteRestore(null);
    setDeleteOpen(true);
  };

  const confirmDelete = () => {
    if (!selected) return;
    const remainingTree = removeNodeById(tree, selected.id);
    const siblings = parentFolder ? parentFolder.children : tree;
    const idx = siblings.findIndex((item) => item.id === selected.id);
    const remainingSiblings = siblings.filter((item) => item.id !== selected.id);
    const nextSelected =
      remainingSiblings[idx]?.id ?? remainingSiblings[idx - 1]?.id ?? parentFolder?.id ?? null;

    setTree(remainingTree);
    setExpanded((prev) => prev.filter((id) => id !== selected.id));
    setSelectedId(nextSelected);
    setDeleteRestore(remainingTree.length > 0 ? 'heading' : 'reset');
    setDeleteOpen(false);
    announce(
      nextSelected
        ? `Deleted ${selected.name}.`
        : `Deleted ${selected.name}. Workspace is empty.`,
    );
  };

  const handleResetWorkspace = () => {
    if (edit.editing) edit.cancel();
    setTree(INITIAL_TREE);
    setExpanded([...INITIAL_EXPANDED]);
    setSelectedId('n-button-tsx');
    announce('Restored sample workspace files');
  };

  const deleteDescendants =
    selected?.kind === 'folder' ? countDescendants(selected) : 0;

  return (
    <Stack.Root className={styles.workspace} gap="condensed">
      <Stack.Root direction="row" align="center" justify="between" gap="condensed" wrap>
        <Button.Root
          ref={sidebarToggleRef}
          variant="secondary"
          aria-expanded={sidebarWidth > 0}
          aria-controls={sidebarId}
          onClick={toggleSidebar}
        >
          <Button.Icon>
            <PanelLeft />
          </Button.Icon>
          {sidebarWidth > 0 ? 'Hide explorer' : 'Show explorer'}
        </Button.Root>
        <Text.Root variant="label" tone="muted">
          Right-click or press Shift+F10 on any tree item, or use the item actions menu.
        </Text.Root>
      </Stack.Root>

      <Splitter.Root
        className={styles.frame}
        value={sidebarWidth}
        onValueChange={handleTreeResize}
        min={160}
        max={360}
        collapsible
      >
        <Splitter.Panel id={sidebarId}>
          <Menu.Root>
            <div className={styles.pane}>
              <div className={styles.paneHeader}>
                <Text.Root as="h3" weight="medium">
                  Workspace
                </Text.Root>
                <Menu.Trigger
                  ref={menuTriggerRef}
                  variant="ghost"
                  aria-label={selected ? `Actions for ${selected.name}` : 'Workspace actions'}
                >
                  <Button.Icon>
                    <Ellipsis />
                  </Button.Icon>
                </Menu.Trigger>
              </div>
              <ScrollArea.Root className={styles.paneScroll} aria-label="Workspace tree scroll area">
                <Menu.ContextTrigger
                  className={styles.treeWrap}
                  onContextMenu={handleContextMenu}
                  onKeyDown={handleContextKeyDown}
                >
                  {tree.length === 0 ? (
                    <EmptyState.Root>
                      <EmptyState.Title as="h3">No files</EmptyState.Title>
                      <EmptyState.Description>Restore the sample tree or create a file.</EmptyState.Description>
                      <EmptyState.Actions>
                        <Button.Root ref={resetButtonRef} variant="secondary" onClick={handleResetWorkspace}>
                          <Button.Icon>
                            <RotateCcw />
                          </Button.Icon>
                          Restore sample files
                        </Button.Root>
                      </EmptyState.Actions>
                    </EmptyState.Root>
                  ) : (
                    <Tree.Root
                      aria-label="Workspace files"
                      expanded={expanded}
                      onExpandedChange={setExpanded}
                      value={selectedId}
                      onValueChange={selectNode}
                    >
                      <TreeBranch nodes={tree} expanded={expanded} />
                    </Tree.Root>
                  )}
                </Menu.ContextTrigger>
              </ScrollArea.Root>
              <Menu.Content>
                <Menu.Item onSelect={() => openNewFileDialog(true)}>
                  <Menu.ItemIcon>
                    <FilePlus />
                  </Menu.ItemIcon>
                  New file
                </Menu.Item>
                <Menu.Item disabled={!selected} onSelect={() => edit.start()}>
                  <Menu.ItemIcon>
                    <Pencil />
                  </Menu.ItemIcon>
                  Rename
                </Menu.Item>
                <Menu.Separator />
                <Menu.Item disabled={!selected} onSelect={() => openDeleteDialog(true)}>
                  <Menu.ItemIcon>
                    <Trash2 />
                  </Menu.ItemIcon>
                  Delete
                </Menu.Item>
              </Menu.Content>
            </div>
          </Menu.Root>
        </Splitter.Panel>

        <Splitter.Handle aria-label="Resize workspace explorer and preview panes" />

        <Splitter.Panel>
          <div className={styles.pane}>
            <div className={styles.paneHeader}>
              {trail.length > 0 ? (
                <Breadcrumbs.Root aria-label="Current path">
                  {trail.map((segment, index) => {
                    const isLast = index === trail.length - 1;
                    if (isLast) {
                      return (
                        <Breadcrumbs.Item key={segment.id} current>
                          {segment.name}
                        </Breadcrumbs.Item>
                      );
                    }
                    return (
                      <Breadcrumbs.Item key={segment.id}>
                        <Link.Root
                          href={`#${segment.id}`}
                          onClick={(event: MouseEvent) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            ensureExpanded(trail.slice(0, index + 1).map((node) => node.id));
                            selectNode(segment.id);
                          }}
                        >
                          {segment.name}
                        </Link.Root>
                      </Breadcrumbs.Item>
                    );
                  })}
                </Breadcrumbs.Root>
              ) : (
                <Text.Root variant="label">
                  Workspace root
                </Text.Root>
              )}

              <Toolbar.Root aria-label="Selected item actions">
                <Button.Root variant="ghost" onClick={() => openNewFileDialog(false)}>
                  <Button.Icon>
                    <FilePlus />
                  </Button.Icon>
                  New file
                </Button.Root>
                <Button.Root
                  variant="ghost"
                  aria-disabled={!selected || undefined}
                  onClick={() => {
                    if (selected) openDeleteDialog(false);
                  }}
                >
                  <Button.Icon>
                    <Trash2 />
                  </Button.Icon>
                  Delete
                </Button.Root>
              </Toolbar.Root>
            </div>

            <ScrollArea.Root className={styles.paneScroll} aria-label="File preview">
              <div className={styles.detailBody}>
                {!selected ? (
                  <EmptyState.Root>
                    <EmptyState.Title as="h3">Nothing selected</EmptyState.Title>
                    <EmptyState.Description>
                      Pick a file or folder from the tree to inspect its contents.
                    </EmptyState.Description>
                  </EmptyState.Root>
                ) : (
                  <>
                    <Stack.Root direction="row" align="center" justify="between" gap="condensed" wrap>
                      {edit.editing ? (
                        <Stack.Root {...edit.getGroupProps()} gap="condensed">
                          <Stack.Root direction="row" gap="condensed" align="center">
                            <Field.Root
                              aria-label="Item name"
                              invalid={Boolean(renameError)}
                              aria-describedby={renameError ? renameErrorId : undefined}
                            >
                              <Field.TextInput {...edit.getInputProps()} />
                            </Field.Root>
                            <Button.Root variant="ghost" aria-label="Save name" onClick={edit.commit}>
                              <Button.Icon>
                                <Check />
                              </Button.Icon>
                            </Button.Root>
                            <Button.Root variant="ghost" aria-label="Cancel rename" onClick={edit.cancel}>
                              <Button.Icon>
                                <X />
                              </Button.Icon>
                            </Button.Root>
                          </Stack.Root>
                          {renameError ? (
                            <ErrorMessage.Root id={renameErrorId}>{renameError}</ErrorMessage.Root>
                          ) : null}
                        </Stack.Root>
                      ) : (
                        <Stack.Root direction="row" align="center" gap="condensed" wrap>
                          <Text.Root
                            ref={detailHeadingRef}
                            id={titleId}
                            as="h3"
                            weight="medium"
                            tabIndex={-1}
                            className={styles.titleHeading}
                          >
                            {selected.name}
                          </Text.Root>
                          <Button.Root
                            {...edit.getTriggerProps()}
                            variant="ghost"
                            aria-label="Rename"
                            aria-describedby={titleId}
                          >
                            <Button.Icon>
                              <Pencil />
                            </Button.Icon>
                          </Button.Root>
                        </Stack.Root>
                      )}

                      <Stack.Root direction="row" align="center" gap="condensed" wrap>
                        {selected.kind === 'file' ? (
                          <>
                            <Badge.Root tone="neutral">{selected.language}</Badge.Root>
                            <Badge.Root tone="info">
                              {`${selected.content.split('\n').length} lines`}
                            </Badge.Root>
                          </>
                        ) : (
                          <Badge.Root tone="neutral">
                            {`${selected.children.length} ${selected.children.length === 1 ? 'item' : 'items'}`}
                          </Badge.Root>
                        )}
                      </Stack.Root>
                    </Stack.Root>

                    {selected.kind === 'file' ? (
                      <CodeBlock.Root
                        tabIndex={0}
                        role="region"
                        aria-label={`Contents of ${selected.name}`}
                        className={styles.code}
                      >
                        <code>{selected.content}</code>
                      </CodeBlock.Root>
                    ) : selected.children.length === 0 ? (
                      <EmptyState.Root>
                        <EmptyState.Title as="h3">Empty folder</EmptyState.Title>
                        <EmptyState.Description>
                          Create a file here to populate this directory.
                        </EmptyState.Description>
                      </EmptyState.Root>
                    ) : (
                      <ul className={styles.childList} aria-label={`Contents of ${selected.name}`}>
                        {selected.children.map((child) => (
                          <li key={child.id}>
                            <button
                              type="button"
                              className={styles.childButton}
                              onClick={() => {
                                ensureExpanded([selected.id]);
                                selectNode(child.id);
                              }}
                            >
                              <span className={styles.childLabel}>
                                {child.kind === 'folder' ? (
                                  <Folder aria-hidden="true" />
                                ) : (
                                  <FileGlyph name={child.name} />
                                )}
                                <Text.Root as="span" weight="medium">
                                  {child.name}
                                </Text.Root>
                              </span>
                              <Badge.Root tone="neutral">
                                {child.kind === 'folder'
                                  ? `${child.children.length} ${child.children.length === 1 ? 'item' : 'items'}`
                                  : child.language}
                              </Badge.Root>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </ScrollArea.Root>
          </div>
        </Splitter.Panel>
      </Splitter.Root>

      <Dialog.Root
        open={newFileOpen}
        onOpenChange={(open) => {
          if (!open) {
            setNewFileRestore(null);
            setNewFileOpen(false);
          }
        }}
        initialFocusRef={newFileInputRef}
        restoreFocusRef={
          newFileRestore === 'heading'
            ? detailHeadingRef
            : newFileFromMenu
              ? menuTriggerRef
              : undefined
        }
      >
        <Dialog.Title>
          {targetFolder ? `New file in ${targetFolder.name}` : 'New file in workspace'}
        </Dialog.Title>
        <Form.Root key={newFileSession} errors={newFileErrors} onSubmit={handleCreateFile}>
          <Dialog.Body>
            <Field.Group>
              <Label.Root htmlFor={newFileInputId}>File name</Label.Root>
              <Field.Root id={newFileInputId} name="filename">
                <Field.TextInput
                  ref={newFileInputRef}
                  required
                  placeholder="Badge.tsx"
                  value={newFileName}
                  onValueChange={(value) => {
                    setNewFileName(value);
                    if (newFileErrors.filename) setNewFileErrors({});
                  }}
                />
              </Field.Root>
              <ErrorMessage.Root />
            </Field.Group>
          </Dialog.Body>
          <Dialog.Footer>
            <Dialog.Close>Cancel</Dialog.Close>
            <Button.Root type="submit">Create file</Button.Root>
          </Dialog.Footer>
        </Form.Root>
      </Dialog.Root>

      <Dialog.Root
        role="alertdialog"
        open={deleteOpen && selected !== null}
        restoreFocusRef={
          deleteRestore === 'heading'
            ? detailHeadingRef
            : deleteRestore === 'reset'
              ? sidebarWidth > 0
                ? resetButtonRef
                : sidebarToggleRef
              : deleteFromMenu
                ? menuTriggerRef
                : undefined
        }
        onOpenChange={(open) => {
          if (!open) {
            setDeleteRestore(null);
            setDeleteOpen(false);
          }
        }}
      >
        <Dialog.Title>{selected ? `Delete ${selected.name}?` : 'Delete item?'}</Dialog.Title>
        <Dialog.Description>
          {selected?.kind === 'folder' && deleteDescendants > 0
            ? `This removes ${selected.name} and ${deleteDescendants} nested ${deleteDescendants === 1 ? 'item' : 'items'} from the workspace.`
            : selected
              ? `This removes ${selected.name} from the workspace.`
              : 'This removes the selected item.'}
        </Dialog.Description>
        <Dialog.Footer>
          <Dialog.Close>Cancel</Dialog.Close>
          <Button.Root onClick={confirmDelete}>Delete</Button.Root>
        </Dialog.Footer>
      </Dialog.Root>
    </Stack.Root>
  );
}
