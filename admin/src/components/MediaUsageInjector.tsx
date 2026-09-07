import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileUsageSectionStandalone } from './FileUsageSectionStandalone';
import { findAssetDetailsDialog, getOrCreateMount } from '../utils/assetDialog';

export function MediaUsageInjector() {
  const [injection, setInjection] = useState<{
    fileId: number;
    mountEl: HTMLElement;
  } | null>(null);

  useEffect(() => {
    let cur: {
      dialog: Element | null;
      fileId: number | null;
      mountEl: HTMLElement | null;
    } = { dialog: null, fileId: null, mountEl: null };
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    function process() {
      const target = findAssetDetailsDialog(document, window.location.search);

      if (!target) {
        cur.mountEl?.remove();
        cur = { dialog: null, fileId: null, mountEl: null };
        setInjection(null);
        return;
      }

      const { dialog, form, fileId } = target;

      if (
        dialog === cur.dialog &&
        fileId === cur.fileId &&
        cur.mountEl &&
        dialog.contains(cur.mountEl)
      ) {
        return;
      }

      if (cur.mountEl && cur.dialog !== dialog) cur.mountEl.remove();

      const mountEl = getOrCreateMount(dialog, form);

      cur = { dialog, fileId, mountEl };
      setInjection({ fileId, mountEl });
    }

    function debouncedProcess() {
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(process, 60);
    }

    const observer = new MutationObserver(debouncedProcess);
    observer.observe(document.body, { childList: true, subtree: true });
    process();

    return () => {
      observer.disconnect();
      if (debounceTimer !== null) clearTimeout(debounceTimer);
      cur.mountEl?.remove();
    };
  }, []);

  if (!injection) return null;

  return createPortal(
    <FileUsageSectionStandalone fileId={injection.fileId} />,
    injection.mountEl
  );
}
