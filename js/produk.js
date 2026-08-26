/**
 * Kasiro POS - Master Data Produk Module
 */

import { StorageService } from './firebase-config.js';
import { formatRupiah, generateProductCode, showToast, confirmAction } from './utils.js';

let allProducts = [];
let editingProductId = null;

export function initProduk() {
  setupSearchListener();
  setupModalListeners();
  setupFormSubmit();

  // Subscribe to Products realtime stream
  StorageService.subscribeProducts((products) => {
    allProducts = products;
    renderStats();
    renderProductsTable();
  });
}

function setupSearchListener() {
  const searchInput = document.getElementById('search-produk-list');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      renderProductsTable();
    });
  }
}

function renderStats() {
  const totalEl = document.getElementById('stat-total-products');
  const lowStockEl = document.getElementById('stat-low-stock');
  const totalValEl = document.getElementById('stat-total-value');

  const totalProducts = allProducts.length;
  const lowStockCount = allProducts.filter(p => p.stok <= 10).length;
  const totalValue = allProducts.reduce((sum, p) => sum + (p.harga * p.stok), 0);

  if (totalEl) totalEl.textContent = totalProducts;
  if (lowStockEl) lowStockEl.textContent = lowStockCount;
  if (totalValEl) totalValEl.textContent = formatRupiah(totalValue);
}

function renderProductsTable() {
  const tbody = document.getElementById('table-products-body');
  const searchInput = document.getElementById('search-produk-list');
  if (!tbody) return;

  const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

  const filtered = allProducts.filter(p => {
    return p.nama.toLowerCase().includes(query) || p.kode.toLowerCase().includes(query);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-12 text-slate-400">
          <div class="w-12 h-12 mx-auto mb-2 text-slate-300">
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path></svg>
          </div>
          <p class="text-sm font-semibold text-slate-600">Tidak ada produk ditemukan</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(p => {
    let stockBadgeClass = "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (p.stok <= 0) {
      stockBadgeClass = "bg-rose-50 text-rose-600 border-rose-200";
    } else if (p.stok <= 10) {
      stockBadgeClass = "bg-amber-50 text-amber-700 border-amber-200";
    }

    return `
      <tr class="hover:bg-slate-50/80 transition-colors">
        <td class="py-3.5 px-4 font-mono font-bold text-xs text-indigo-600">${p.kode}</td>
        <td class="py-3.5 px-4 font-semibold text-slate-800">${p.nama}</td>
        <td class="py-3.5 px-4 font-bold text-slate-900">${formatRupiah(p.harga)}</td>
        <td class="py-3.5 px-4 text-slate-500 text-xs">${p.satuan || 'pcs'}</td>
        <td class="py-3.5 px-4">
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${stockBadgeClass}">
            ${p.stok} ${p.satuan || 'pcs'}
          </span>
        </td>
        <td class="py-3.5 px-4 text-center">
          <div class="flex items-center justify-center gap-2">
            <!-- Edit Button -->
            <button data-id="${p.id}" class="btn-edit-product p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white transition-colors" title="Edit Produk">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
            </button>
            
            <!-- Delete Button -->
            <button data-id="${p.id}" data-name="${p.nama}" class="btn-delete-product p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition-colors" title="Hapus Produk">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // Attach Action Handlers
  tbody.querySelectorAll('.btn-edit-product').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const prod = allProducts.find(p => p.id === id);
      if (prod) openFormModal(prod);
    });
  });

  tbody.querySelectorAll('.btn-delete-product').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-id');
      const name = btn.getAttribute('data-name');
      
      const res = await confirmAction(
        'Hapus Produk?',
        `Apakah Anda yakin ingin menghapus "${name}"? Tindakan ini tidak dapat dibatalkan.`
      );

      if (res.isConfirmed) {
        try {
          await StorageService.deleteProduct(id);
          showToast(`Produk "${name}" berhasil dihapus`, 'success');
        } catch (err) {
          showToast('Gagal menghapus produk', 'error');
        }
      }
    });
  });
}

function setupModalListeners() {
  const modal = document.getElementById('modal-product-form');
  const btnOpen = document.getElementById('btn-open-add-modal');
  const btnClose = document.getElementById('btn-close-product-modal');
  const btnCancel = document.getElementById('btn-cancel-product-modal');
  const btnAutoCode = document.getElementById('btn-generate-code');

  if (btnOpen) btnOpen.addEventListener('click', () => openFormModal(null));
  if (btnClose) btnClose.addEventListener('click', closeFormModal);
  if (btnCancel) btnCancel.addEventListener('click', closeFormModal);

  if (btnAutoCode) {
    btnAutoCode.addEventListener('click', () => {
      const autoCode = generateProductCode(allProducts);
      document.getElementById('input-kode').value = autoCode;
    });
  }
}

function openFormModal(product = null) {
  const modal = document.getElementById('modal-product-form');
  const title = document.getElementById('modal-form-title');
  const form = document.getElementById('form-product');

  if (!modal || !form) return;

  form.reset();

  if (product) {
    editingProductId = product.id;
    title.textContent = 'Edit Data Produk';
    document.getElementById('input-product-id').value = product.id;
    document.getElementById('input-kode').value = product.kode;
    document.getElementById('input-nama').value = product.nama;
    document.getElementById('input-harga').value = product.harga;
    document.getElementById('input-satuan').value = product.satuan || 'pcs';
    document.getElementById('input-stok').value = product.stok;
  } else {
    editingProductId = null;
    title.textContent = 'Tambah Produk Baru';
    document.getElementById('input-product-id').value = '';
    document.getElementById('input-kode').value = generateProductCode(allProducts);
    document.getElementById('input-satuan').value = 'pcs';
  }

  modal.classList.remove('hidden');
}

function closeFormModal() {
  const modal = document.getElementById('modal-product-form');
  if (modal) modal.classList.add('hidden');
  editingProductId = null;
}

function setupFormSubmit() {
  const form = document.getElementById('form-product');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const kode = document.getElementById('input-kode').value.trim();
    const nama = document.getElementById('input-nama').value.trim();
    const harga = parseFloat(document.getElementById('input-harga').value);
    const satuan = document.getElementById('input-satuan').value.trim() || 'pcs';
    const stok = parseInt(document.getElementById('input-stok').value, 10);

    // Validate Kode uniqueness
    const duplicate = allProducts.find(p => p.kode.toLowerCase() === kode.toLowerCase() && p.id !== editingProductId);
    if (duplicate) {
      showToast(`Kode produk "${kode}" sudah digunakan oleh "${duplicate.nama}"`, 'warning');
      return;
    }

    const payload = { kode, nama, harga, satuan, stok };
    const btnSave = document.getElementById('btn-save-product');
    btnSave.disabled = true;

    try {
      if (editingProductId) {
        await StorageService.updateProduct(editingProductId, payload);
        showToast('Data produk berhasil diperbarui!', 'success');
      } else {
        await StorageService.addProduct(payload);
        showToast('Produk baru berhasil ditambahkan!', 'success');
      }
      closeFormModal();
    } catch (err) {
      console.error(err);
      showToast('Gagal menyimpan data produk', 'error');
    } finally {
      btnSave.disabled = false;
    }
  });
}
