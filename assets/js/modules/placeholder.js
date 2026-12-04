import { escapeHTML } from '../helpers.js';

export async function render(container, context) {
  const isAssets = context.page === 'assets';
  const title = isAssets ? 'Asset RT' : 'Struktur Organisasi';
  const description = isAssets
    ? 'Modul inventaris aset akan diaktifkan setelah format pendataan aset disepakati.'
    : 'Modul struktur organisasi akan diaktifkan setelah susunan pengurus dan periode jabatan tersedia.';
  container.innerHTML = `
    <div class="page-head"><div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description)}</p></div></div>
    <section class="panel"><div class="empty-state"><div class="empty-icon">${isAssets ? '▣' : '♧'}</div><p>Modul ini belum diaktifkan. Data spreadsheet yang ada tidak akan diubah oleh halaman ini.</p></div></section>
  `;
}
