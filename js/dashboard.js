/**
 * Kasiro POS - Dashboard Kasir Module
 */

import { StorageService } from './firebase-config.js';
import { formatRupiah, formatDate, generateTransactionCode, showToast, confirmAction } from './utils.js';

let allProducts = [];
let cartMap = new Map(); // key: productId, value: { id, kode, nama, harga, satuan, stok, qty, subtotal }
let currentPayAmount = 0;
let currentTransactionData = null;

export function initDashboard() {
  setupStorageBadge();
  setupSearchAndFilter();
  setupCartListeners();
  setupReceiptModalListeners();

  // Subscribe to Products realtime stream
  StorageService.subscribeProducts((products) => {
    allProducts = products;
    renderProducts();
    updateCartStockValidation();
  });
}

function setupStorageBadge() {
  const badge = document.getElementById('storage-status-badge');
  if (!badge) return;

  StorageService.onStatusChange((status, message) => {
    if (status === 'cloud') {
      badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200";
      badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span> Cloud Firestore`;
    } else {
      let label = message || 'Local Engine';
      badge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200";
      badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span> ${label}`;
    }
  });
}

function setupSearchAndFilter() {
  const searchInput = document.getElementById('search-product');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      renderProducts();
    });
  }
}

function renderProducts() {
  const grid = document.getElementById('product-grid');
  const countBadge = document.getElementById('product-count-badge');
  const searchInput = document.getElementById('search-product');
  
  if (!grid) return;

  const query = searchInput ? searchInput.value.toLowerCase().trim() : '';

  const filteredProducts = allProducts.filter(p => {
    return p.nama.toLowerCase().includes(query) || p.kode.toLowerCase().includes(query);
  });

  if (countBadge) {
    countBadge.textContent = filteredProducts.length;
  }

  if (filteredProducts.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full text-center py-12 bg-white rounded-2xl border border-slate-200/80">
        <div class="w-12 h-12 mx-auto text-slate-300 mb-2">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
        </div>
        <p class="text-sm font-semibold text-slate-600">Tidak ada produk ditemukan</p>
        <p class="text-xs text-slate-400 mt-1">Coba kata kunci lain atau tambahkan produk baru</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filteredProducts.map(p => {
    const isOutOfStock = p.stok <= 0;
    
    let stockBadgeClass = "bg-emerald-50 text-emerald-700 border-emerald-200";
    let stockLabel = `Stok: ${p.stok} ${p.satuan}`;
    
    if (p.stok <= 0) {
      stockBadgeClass = "bg-rose-50 text-rose-600 border-rose-200";
      stockLabel = "Stok Habis";
    } else if (p.stok <= 10) {
      stockBadgeClass = "bg-amber-50 text-amber-700 border-amber-200";
      stockLabel = `Stok Sisa: ${p.stok} ${p.satuan}`;
    }

    return `
      <div data-id="${p.id}" class="product-card bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm flex flex-col justify-between cursor-pointer select-none ${isOutOfStock ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''}">
        <div>
          <div class="flex items-center justify-between gap-1 mb-2">
            <span class="text-[10px] font-bold text-slate-400 tracking-wider uppercase font-mono">${p.kode}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${stockBadgeClass}">
              ${stockLabel}
            </span>
          </div>
          <h4 class="font-bold text-slate-800 text-sm line-clamp-2 leading-snug">${p.nama}</h4>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
          <span class="font-extrabold text-indigo-600 text-sm">${formatRupiah(p.harga)}</span>
          <button type="button" class="btn-add-item w-8 h-8 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-600 hover:text-white flex items-center justify-center transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"></path></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach click handlers to product cards
  grid.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', () => {
      const prodId = card.getAttribute('data-id');
      const prod = allProducts.find(p => p.id === prodId);
      if (prod && prod.stok > 0) {
        addToCart(prod);
      }
    });
  });
}

function addToCart(product) {
  const existing = cartMap.get(product.id);
  const currentQty = existing ? existing.qty : 0;

  if (currentQty + 1 > product.stok) {
    showToast(`Batas stok tercapai (${product.stok} ${product.satuan})`, 'warning');
    return;
  }

  if (existing) {
    existing.qty += 1;
    existing.subtotal = existing.qty * existing.harga;
  } else {
    cartMap.set(product.id, {
      id: product.id,
      kode: product.kode,
      nama: product.nama,
      harga: product.harga,
      satuan: product.satuan,
      stok: product.stok,
      qty: 1,
      subtotal: product.harga
    });
  }

  renderCart();
}

function updateCartQty(productId, delta) {
  const item = cartMap.get(productId);
  if (!item) return;

  const newQty = item.qty + delta;
  if (newQty <= 0) {
    cartMap.delete(productId);
  } else {
    const prod = allProducts.find(p => p.id === productId);
    const maxStock = prod ? prod.stok : item.stok;

    if (newQty > maxStock) {
      showToast(`Stok hanya tersedia ${maxStock} ${item.satuan}`, 'warning');
      return;
    }
    item.qty = newQty;
    item.subtotal = item.qty * item.harga;
  }

  renderCart();
}

function removeFromCart(productId) {
  cartMap.delete(productId);
  renderCart();
}

function clearCart() {
  cartMap.clear();
  renderCart();
}

function updateCartStockValidation() {
  let modified = false;
  for (const [id, item] of cartMap.entries()) {
    const prod = allProducts.find(p => p.id === id);
    if (!prod || prod.stok <= 0) {
      cartMap.delete(id);
      modified = true;
    } else if (item.qty > prod.stok) {
      item.qty = prod.stok;
      item.subtotal = item.qty * item.harga;
      modified = true;
    }
  }
  if (modified) renderCart();
}

function renderCart() {
  const container = document.getElementById('cart-items-list');
  const countText = document.getElementById('cart-item-count');
  const subtotalEl = document.getElementById('cart-subtotal');
  const totalEl = document.getElementById('cart-total');
  const btnClear = document.getElementById('btn-clear-cart');

  if (!container) return;

  const items = Array.from(cartMap.values());
  const totalItemsCount = items.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);

  if (countText) countText.textContent = `${totalItemsCount} Item`;
  if (subtotalEl) subtotalEl.textContent = formatRupiah(totalAmount);
  if (totalEl) totalEl.textContent = formatRupiah(totalAmount);

  if (btnClear) {
    if (items.length > 0) btnClear.classList.remove('hidden');
    else btnClear.classList.add('hidden');
  }

  if (items.length === 0) {
    container.innerHTML = `
      <div class="text-center py-12 px-4">
        <div class="w-16 h-16 mx-auto mb-3 text-slate-300 bg-slate-50 rounded-full flex items-center justify-center">
          <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"></path></svg>
        </div>
        <p class="text-sm font-semibold text-slate-500">Keranjang masih kosong</p>
        <p class="text-xs text-slate-400 mt-1">Pilih item dari katalog di sebelah kiri</p>
      </div>
    `;
  } else {
    container.innerHTML = items.map(item => `
      <div class="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl flex items-center justify-between gap-3">
        <div class="flex-1 min-w-0">
          <h5 class="text-xs font-bold text-slate-800 truncate">${item.nama}</h5>
          <p class="text-[11px] font-semibold text-indigo-600 mt-0.5">${formatRupiah(item.harga)} / ${item.satuan}</p>
        </div>

        <div class="flex items-center gap-2">
          <!-- Qty Adjuster -->
          <div class="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-sm">
            <button type="button" data-action="minus" data-id="${item.id}" class="btn-qty w-6 h-6 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 font-bold transition-colors">
              -
            </button>
            <span class="w-7 text-center text-xs font-extrabold text-slate-900">${item.qty}</span>
            <button type="button" data-action="plus" data-id="${item.id}" class="btn-qty w-6 h-6 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600 font-bold transition-colors">
              +
            </button>
          </div>

          <span class="w-16 text-right text-xs font-bold text-slate-900 font-mono">${formatRupiah(item.subtotal)}</span>

          <button type="button" data-action="remove" data-id="${item.id}" class="btn-remove text-slate-400 hover:text-rose-600 p-1 rounded-lg transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
          </button>
        </div>
      </div>
    `).join('');

    // Attach listeners for Qty adjustments & deletion
    container.querySelectorAll('.btn-qty').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = btn.getAttribute('data-action');
        const id = btn.getAttribute('data-id');
        updateCartQty(id, action === 'plus' ? 1 : -1);
      });
    });

    container.querySelectorAll('.btn-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        removeFromCart(id);
      });
    });
  }

  calculatePayment();
}

function setupCartListeners() {
  const payInput = document.getElementById('input-pay-amount');
  const btnClear = document.getElementById('btn-clear-cart');
  const btnCheckout = document.getElementById('btn-checkout');

  if (payInput) {
    payInput.addEventListener('input', (e) => {
      currentPayAmount = parseFloat(e.target.value) || 0;
      calculatePayment();
    });
  }

  // Quick Pay Presets Buttons
  document.querySelectorAll('.btn-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const preset = btn.getAttribute('data-preset');
      const items = Array.from(cartMap.values());
      const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);

      if (preset === 'pas') {
        currentPayAmount = totalAmount;
      } else {
        currentPayAmount = parseFloat(preset) || 0;
      }

      if (payInput) payInput.value = currentPayAmount > 0 ? currentPayAmount : '';
      calculatePayment();
    });
  });

  if (btnClear) {
    btnClear.addEventListener('click', async () => {
      const res = await confirmAction('Kosongkan Keranjang?', 'Semua item yang dipilih akan dihapus dari keranjang.');
      if (res.isConfirmed) {
        clearCart();
      }
    });
  }

  if (btnCheckout) {
    btnCheckout.addEventListener('click', handleCheckout);
  }
}

function calculatePayment() {
  const items = Array.from(cartMap.values());
  const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);
  const changeEl = document.getElementById('cart-change');
  const btnCheckout = document.getElementById('btn-checkout');

  const change = currentPayAmount - totalAmount;

  if (changeEl) {
    if (items.length > 0 && currentPayAmount >= totalAmount) {
      changeEl.textContent = formatRupiah(change);
      changeEl.className = "text-base font-extrabold text-emerald-700";
    } else {
      changeEl.textContent = "Rp 0";
      changeEl.className = "text-base font-extrabold text-slate-400";
    }
  }

  if (btnCheckout) {
    const isValid = items.length > 0 && currentPayAmount >= totalAmount && totalAmount > 0;
    btnCheckout.disabled = !isValid;
    if (isValid) {
      btnCheckout.className = "w-full py-3.5 px-6 rounded-2xl bg-gradient-kasiro text-white font-extrabold text-base tracking-wide shadow-lg shadow-indigo-500/25 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer";
    } else {
      btnCheckout.className = "w-full py-3.5 px-6 rounded-2xl bg-slate-200 text-slate-400 font-extrabold text-base tracking-wide shadow-none transition-all duration-200 flex items-center justify-center gap-2 cursor-not-allowed";
    }
  }
}

async function handleCheckout() {
  const items = Array.from(cartMap.values());
  const totalAmount = items.reduce((sum, item) => sum + item.subtotal, 0);

  if (items.length === 0) return;
  if (currentPayAmount < totalAmount) {
    showToast('Uang pembayaran kurang!', 'error');
    return;
  }

  const btnCheckout = document.getElementById('btn-checkout');
  btnCheckout.disabled = true;
  btnCheckout.textContent = 'Memproses Transaksi...';

  const transactionCode = generateTransactionCode();
  const transactionData = {
    kodeTransaksi: transactionCode,
    items: items.map(i => ({
      id: i.id,
      kodeProduk: i.kode,
      namaProduk: i.nama,
      hargaSatuan: i.harga,
      qty: i.qty,
      subtotal: i.subtotal
    })),
    totalBelanja: totalAmount,
    bayar: currentPayAmount,
    kembalian: currentPayAmount - totalAmount
  };

  try {
    await StorageService.processCheckout(transactionData);
    currentTransactionData = transactionData;
    showReceiptModal(transactionData);
    
    // Reset state
    cartMap.clear();
    currentPayAmount = 0;
    const payInput = document.getElementById('input-pay-amount');
    if (payInput) payInput.value = '';
    renderCart();

    showToast('Transaksi Berhasil Disimpan!', 'success');
  } catch (err) {
    console.error("Checkout Failure:", err);
    showToast(err.message || 'Gagal memproses transaksi', 'error');
  } finally {
    btnCheckout.textContent = 'Bayar & Selesaikan Transaksi';
    calculatePayment();
  }
}

function showReceiptModal(trx) {
  const modal = document.getElementById('modal-receipt');
  if (!modal) return;

  document.getElementById('receipt-code').textContent = trx.kodeTransaksi;
  document.getElementById('receipt-date').textContent = formatDate(new Date());
  document.getElementById('receipt-total').textContent = formatRupiah(trx.totalBelanja);
  document.getElementById('receipt-pay').textContent = formatRupiah(trx.bayar);
  document.getElementById('receipt-change').textContent = formatRupiah(trx.kembalian);

  const container = document.getElementById('receipt-items-container');
  if (container) {
    container.innerHTML = trx.items.map(item => `
      <div class="flex justify-between items-start text-xs">
        <div>
          <span class="font-bold text-slate-800">${item.namaProduk}</span>
          <div class="text-[11px] text-slate-500">${item.qty} x ${formatRupiah(item.hargaSatuan)}</div>
        </div>
        <span class="font-bold text-slate-900 font-mono">${formatRupiah(item.subtotal)}</span>
      </div>
    `).join('');
  }

  modal.classList.remove('hidden');
}

function setupReceiptModalListeners() {
  const modal = document.getElementById('modal-receipt');
  const btnClose = document.getElementById('btn-close-modal');
  const btnNewTrx = document.getElementById('btn-new-transaction');
  const btnPrint = document.getElementById('btn-print-receipt');

  const closeModal = () => {
    if (modal) modal.classList.add('hidden');
  };

  if (btnClose) btnClose.addEventListener('click', closeModal);
  if (btnNewTrx) btnNewTrx.addEventListener('click', closeModal);

  if (btnPrint) {
    btnPrint.addEventListener('click', () => {
      window.print();
    });
  }
}
