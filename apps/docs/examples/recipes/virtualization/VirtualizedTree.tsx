'use client';

import { Stack, Text, useAnnouncer } from '@tounsoo/todae';
import { ChevronDown, ChevronRight, FileText, Folder } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type UIEvent } from 'react';
import styles from './Virtualization.module.css';
import { computeWindow, scrollTopForIndex } from './windowing';

type TreeDataNode = {
  id: string;
  label: string;
  children?: readonly TreeDataNode[];
};

type FlatTreeNode = {
  id: string;
  label: string;
  parentId: string | null;
  level: number;
  setSize: number;
  posInSet: number;
  hasChildren: boolean;
  expanded: boolean;
};

const TREE_DATA: readonly TreeDataNode[] = Array.from({ length: 25 }, (_, folderIndex) => {
  const folderNum = String(folderIndex + 1).padStart(2, '0');
  return {
    id: `pkg-${folderNum}`,
    label: `pkg-${folderNum}`,
    children: Array.from({ length: 40 }, (_, fileIndex) => ({
      id: `pkg-${folderNum}/module-${String(fileIndex + 1).padStart(2, '0')}.ts`,
      label: `module-${String(fileIndex + 1).padStart(2, '0')}.ts`,
    })),
  };
});

const ROW_HEIGHT = 36;
const VIEWPORT_HEIGHT = 256;

function flattenVisible(
  nodes: readonly TreeDataNode[],
  expandedIds: ReadonlySet<string>,
  level = 1,
  parentId: string | null = null,
): FlatTreeNode[] {
  const result: FlatTreeNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    const hasChildren = Boolean(node.children?.length);
    const expanded = hasChildren && expandedIds.has(node.id);
    result.push({
      id: node.id,
      label: node.label,
      parentId,
      level,
      setSize: nodes.length,
      posInSet: i + 1,
      hasChildren,
      expanded,
    });
    if (expanded && node.children) {
      result.push(...flattenVisible(node.children, expandedIds, level + 1, node.id));
    }
  }
  return result;
}

export default function VirtualizedTree() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<string, HTMLLIElement>());
  const pendingFocusRef = useRef<string | null>(null);
  const announce = useAnnouncer();

  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set(['pkg-01', 'pkg-02']));
  const [selectedId, setSelectedId] = useState<string>('pkg-01');
  const [activeId, setActiveId] = useState<string>('pkg-01');
  const [scrollTop, setScrollTop] = useState(0);

  const flatNodes = useMemo(() => flattenVisible(TREE_DATA, expandedIds), [expandedIds]);

  const resolvedActiveId = flatNodes.some((node) => node.id === activeId) ? activeId : (flatNodes[0]?.id ?? '');

  const range = computeWindow({
    totalCount: flatNodes.length,
    itemHeight: ROW_HEIGHT,
    scrollTop,
    viewportHeight: VIEWPORT_HEIGHT,
  });

  const visible = flatNodes.slice(range.start, range.end);
  const tabStopId = visible.some((node) => node.id === resolvedActiveId) ? resolvedActiveId : (visible[0]?.id ?? '');

  useLayoutEffect(() => {
    const targetId = pendingFocusRef.current;
    if (!targetId) return;
    const node = itemRefs.current.get(targetId);
    if (node) {
      pendingFocusRef.current = null;
      node.focus({ preventScroll: true });
    }
  });

  const focusNodeAt = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(flatNodes.length - 1, nextIndex));
    const target = flatNodes[clamped];
    if (!target) return;
    const el = viewportRef.current;
    const height = el?.clientHeight || VIEWPORT_HEIGHT;
    const currentTop = el?.scrollTop ?? scrollTop;
    const nextTop = scrollTopForIndex({
      index: clamped,
      itemHeight: ROW_HEIGHT,
      scrollTop: currentTop,
      viewportHeight: height,
    });
    const unchanged = target.id === resolvedActiveId && nextTop === currentTop && nextTop === scrollTop;
    if (unchanged) {
      pendingFocusRef.current = null;
      const mounted = itemRefs.current.get(target.id);
      if (mounted && mounted !== document.activeElement) mounted.focus({ preventScroll: true });
      return;
    }
    if (el && el.scrollTop !== nextTop) el.scrollTop = nextTop;
    setScrollTop(nextTop);
    setActiveId(target.id);
    pendingFocusRef.current = target.id;
  };

  const setBranchOpen = (node: FlatTreeNode, open: boolean) => {
    setExpandedIds((prev) => {
      if (prev.has(node.id) === open) return prev;
      const next = new Set(prev);
      if (open) next.add(node.id);
      else next.delete(node.id);
      return next;
    });
    announce(`${node.label} ${open ? 'expanded' : 'collapsed'}`);
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    setScrollTop(event.currentTarget.scrollTop);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLLIElement>, node: FlatTreeNode, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusNodeAt(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusNodeAt(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusNodeAt(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusNodeAt(flatNodes.length - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (node.hasChildren && !node.expanded) setBranchOpen(node, true);
      else if (node.hasChildren && node.expanded && index + 1 < flatNodes.length) focusNodeAt(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (node.hasChildren && node.expanded) {
        setBranchOpen(node, false);
      } else if (node.parentId) {
        const parentIndex = flatNodes.findIndex((item) => item.id === node.parentId);
        if (parentIndex >= 0) focusNodeAt(parentIndex);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedId(node.id);
      if (node.hasChildren) setBranchOpen(node, !node.expanded);
    }
  };

  return (
    <Stack.Root gap="condensed">
      <Text.Root variant="label" tone="muted">
        {`${visible.length} of ${flatNodes.length} visible nodes mounted · Selected: ${selectedId}`}
      </Text.Root>
      <div ref={viewportRef} className={styles.treeViewport} onScroll={handleScroll}>
        <ul
          role="tree"
          aria-label="Workspace files"
          className={styles.treeList}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              pendingFocusRef.current = null;
            }
          }}
        >
          {range.topOffset > 0 && <li role="presentation" aria-hidden="true" style={{ blockSize: range.topOffset }} />}
          {visible.map((node, offset) => {
            const index = range.start + offset;
            const selected = node.id === selectedId;
            return (
              <li
                key={node.id}
                ref={(el) => {
                  if (el) itemRefs.current.set(node.id, el);
                  else itemRefs.current.delete(node.id);
                }}
                role="treeitem"
                tabIndex={node.id === tabStopId ? 0 : -1}
                aria-level={node.level}
                aria-setsize={node.setSize}
                aria-posinset={node.posInSet}
                aria-expanded={node.hasChildren ? node.expanded : undefined}
                aria-selected={selected}
                data-selected={selected ? '' : undefined}
                className={styles.treeItem}
                style={{ '--_level': node.level } as CSSProperties}
                onFocus={() => setActiveId(node.id)}
                onKeyDown={(event) => handleKeyDown(event, node, index)}
              >
                <div
                  className={styles.treeLabel}
                  onClick={() => {
                    setActiveId(node.id);
                    setSelectedId(node.id);
                    if (node.hasChildren) setBranchOpen(node, !node.expanded);
                  }}
                >
                  <span className={styles.treeChevron} aria-hidden="true">
                    {node.hasChildren ? node.expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} /> : null}
                  </span>
                  {node.hasChildren ? <Folder size={14} aria-hidden="true" /> : <FileText size={14} aria-hidden="true" />}
                  <span>{node.label}</span>
                </div>
              </li>
            );
          })}
          {range.bottomOffset > 0 && <li role="presentation" aria-hidden="true" style={{ blockSize: range.bottomOffset }} />}
        </ul>
      </div>
    </Stack.Root>
  );
}
