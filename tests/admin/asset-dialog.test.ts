// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import {
  findAssetDetailsDialog,
  getOrCreateMount,
  readAssetIdFromForm,
  readAssetIdFromUrl,
} from '../../admin/src/utils/assetDialog';

/**
 * The label Strapi's upload plugin renders for the asset id, per locale
 * (`modal.file-details.id`). The plugin used to detect the dialog by matching
 * the English string, which broke it in every other language.
 */
const ASSET_ID_LABELS: Record<string, string> = {
  en: 'Asset ID',
  fr: 'ID du média',
  de: 'Datei-ID',
  es: 'ID del medio',
  zh: '素材 ID',
  nl: 'Bestands-ID',
  pl: 'Identyfikator zasobu',
};

const SIZE_LABELS: Record<string, string> = {
  en: 'Size',
  fr: 'Taille',
  de: 'Größe',
  es: 'Tamaño',
  zh: '大小',
  nl: 'Grootte',
  pl: 'Rozmiar',
};

/** A label/value pair as Strapi's `ContextInfo` renders it. */
function block(label: string, value: string): string {
  return `<div class="grid-item"><div class="flex"><span>${label}</span><span>${value}</span></div></div>`;
}

/** Mirrors the DOM of Strapi's EditAssetDialog for an image asset. */
function renderAssetDialog(
  locale: string,
  assetId: string,
  { withPreview = true }: { withPreview?: boolean } = {}
): void {
  const preview = withPreview
    ? '<img src="/uploads/thumbnail_photo_abc123.png" alt="photo.png" />'
    : '<svg aria-label="report.pdf"></svg><span>No preview available</span>';

  document.body.innerHTML = `
    <div role="dialog">
      <div class="dialog-body">
        <div class="grid-row">
          <div class="preview-col">${preview}</div>
          <div class="form-col">
            <form novalidate>
              <div class="context-info">
                ${block(SIZE_LABELS[locale], '12.4KB')}
                ${block('Dimensions', '800✕600')}
                ${block('Date', '2026-09-07')}
                ${block('Extension', 'png')}
                ${block(ASSET_ID_LABELS[locale], assetId)}
              </div>
              <label>File name<input name="name" value="photo.png" /></label>
              <label>Alternative text<input name="alternativeText" value="" /></label>
              <label>Caption<input name="caption" value="" /></label>
            </form>
          </div>
        </div>
      </div>
    </div>`;
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('findAssetDetailsDialog', () => {
  it.each(Object.keys(ASSET_ID_LABELS))(
    'finds the dialog and reads the asset id in %s',
    (locale) => {
      renderAssetDialog(locale, '42');

      const found = findAssetDetailsDialog(document);

      expect(found).not.toBeNull();
      expect(found!.fileId).toBe(42);
      expect(found!.form.tagName).toBe('FORM');
    }
  );

  it('finds the dialog for an asset with no visual preview', () => {
    renderAssetDialog('fr', '7', { withPreview: false });

    expect(findAssetDetailsDialog(document)?.fileId).toBe(7);
  });

  it('prefers the id from the URL when the newer drawer supplies one', () => {
    renderAssetDialog('en', '42');

    expect(findAssetDetailsDialog(document, '?assetId=99')?.fileId).toBe(99);
  });

  it('returns null when no dialog is open', () => {
    expect(findAssetDetailsDialog(document)).toBeNull();
  });

  it('ignores the folder dialog, which also has an input[name="name"]', () => {
    document.body.innerHTML = `
      <div role="dialog">
        <form novalidate>
          <div class="context-info">
            ${block('Elements', '0 folders, 0 assets')}
            ${block('Creation Date', '2026-09-07')}
          </div>
          <label>Name<input name="name" value="My folder" /></label>
        </form>
      </div>`;

    expect(findAssetDetailsDialog(document)).toBeNull();
  });

  it('ignores a pending upload, which has no asset id yet', () => {
    document.body.innerHTML = `
      <div role="dialog">
        <div class="preview-col"><img src="blob:local" alt="new.png" /></div>
        <form novalidate>
          <div class="context-info">
            ${block('Size', '12.4KB')}
            ${block('Extension', 'png')}
            ${block('Asset ID', '')}
          </div>
          <label>File name<input name="name" value="new.png" /></label>
        </form>
      </div>`;

    expect(findAssetDetailsDialog(document)).toBeNull();
  });
});

describe('readAssetIdFromForm', () => {
  it('ignores integers that are not a metadata value', () => {
    document.body.innerHTML = `
      <form>
        <div><span></span><span>123</span></div>
        <input name="name" value="photo.png" />
      </form>`;

    expect(readAssetIdFromForm(document.querySelector('form')!)).toBeNull();
  });

  it('rejects zero and non-integer values', () => {
    document.body.innerHTML = `
      <form>
        <div><span>Asset ID</span><span>0</span></div>
        <div><span>Size</span><span>12.4KB</span></div>
      </form>`;

    expect(readAssetIdFromForm(document.querySelector('form')!)).toBeNull();
  });
});

describe('readAssetIdFromUrl', () => {
  it('reads a valid id', () => {
    expect(readAssetIdFromUrl('?assetId=15')).toBe(15);
  });

  it('ignores a missing or malformed id', () => {
    expect(readAssetIdFromUrl('')).toBeNull();
    expect(readAssetIdFromUrl('?page=2')).toBeNull();
    expect(readAssetIdFromUrl('?assetId=abc')).toBeNull();
  });
});

describe('getOrCreateMount', () => {
  it('mounts into the preview column, beside the form', () => {
    renderAssetDialog('de', '42');
    const { dialog, form } = findAssetDetailsDialog(document)!;

    const mount = getOrCreateMount(dialog, form);

    expect(mount.parentElement?.className).toBe('preview-col');
  });

  it('falls back to after the form when there is no preview media', () => {
    renderAssetDialog('de', '42', { withPreview: false });
    const { dialog, form } = findAssetDetailsDialog(document)!;

    const mount = getOrCreateMount(dialog, form);

    expect(mount.previousElementSibling).toBe(form);
  });

  it('reuses an existing mount instead of creating a second one', () => {
    renderAssetDialog('en', '42');
    const { dialog, form } = findAssetDetailsDialog(document)!;

    const first = getOrCreateMount(dialog, form);
    const second = getOrCreateMount(dialog, form);

    expect(second).toBe(first);
    expect(dialog.querySelectorAll('[data-mup]')).toHaveLength(1);
  });
});
