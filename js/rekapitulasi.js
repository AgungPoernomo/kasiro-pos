/**
 * Kasiro POS - Rekapitulasi & Report Analytics Module
 */

import { StorageService } from './firebase-config.js';
import { formatRupiah, formatDate, showToast } from './utils.js';

let allTransactions = [];
let currentFilterPeriod = 'all'; // 'today', 'week', 'month', 'all', 'custom'
let trendChartInstance = null;
let pieChartInstance = null;

export function initRekapitulasi() {
  setupFilterListeners();
  setupReceiptSearchAndModal();
  setupExportPDF();

  // Subscribe to Realtime Transactions
  StorageService.subscribeTransactions((transactions) => {
    allTransactions = transactions;
    updateAnalytics();
  });
}

function setupReceiptSearchAndModal() {
  const searchInput = document.getElementById('search-receipt');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      updateAnalytics();
    });
  }

  setupReceiptModalListeners();
}

function setupFilterListeners() {
  const periodBtns = document.querySelectorAll('.btn-period-filter');
  const startDateInput = document.getElementById('filter-start-date');
  const endDateInput = document.getElementById('filter-end-date');

  periodBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      periodBtns.forEach(b => {
        b.className = "btn-period-filter px-3 py-1.5 rounded-xl text-slate-600 hover:text-slate-900 transition-all";
      });
      btn.className = "btn-period-filter px-3 py-1.5 rounded-xl bg-white text-slate-900 shadow-sm font-bold transition-all";

      currentFilterPeriod = btn.getAttribute('data-period');
      if (startDateInput) startDateInput.value = '';
      if (endDateInput) endDateInput.value = '';

      updateAnalytics();
    });
  });

  const handleDateInputChange = () => {
    if (startDateInput.value || endDateInput.value) {
      periodBtns.forEach(b => {
        b.className = "btn-period-filter px-3 py-1.5 rounded-xl text-slate-600 hover:text-slate-900 transition-all";
      });
      currentFilterPeriod = 'custom';
      updateAnalytics();
    }
  };

  if (startDateInput) startDateInput.addEventListener('change', handleDateInputChange);
  if (endDateInput) endDateInput.addEventListener('change', handleDateInputChange);
}

function getFilteredTransactions() {
  if (allTransactions.length === 0) return [];

  const now = new Date();
  const searchInput = document.getElementById('search-receipt');
  const searchQuery = searchInput ? searchInput.value.toLowerCase().trim() : '';

  let filtered = allTransactions;

  if (currentFilterPeriod === 'today') {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    filtered = allTransactions.filter(t => {
      const d = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
      return d >= startOfToday;
    });
  } else if (currentFilterPeriod === 'week') {
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - 7);
    filtered = allTransactions.filter(t => {
      const d = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
      return d >= startOfWeek;
    });
  } else if (currentFilterPeriod === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    filtered = allTransactions.filter(t => {
      const d = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
      return d >= startOfMonth;
    });
  } else if (currentFilterPeriod === 'custom') {
    const startVal = document.getElementById('filter-start-date')?.value;
    const endVal = document.getElementById('filter-end-date')?.value;

    const start = startVal ? new Date(startVal) : new Date(0);
    const end = endVal ? new Date(endVal) : new Date(8640000000000000);
    if (endVal) end.setHours(23, 59, 59, 999);

    filtered = allTransactions.filter(t => {
      const d = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
      return d >= start && d <= end;
    });
  }

  // Filter by receipt search query (Kode TRX or Product Items)
  if (searchQuery) {
    filtered = filtered.filter(t => {
      const codeMatch = t.kodeTransaksi && t.kodeTransaksi.toLowerCase().includes(searchQuery);
      const itemMatch = t.items && Array.isArray(t.items) && t.items.some(item => 
        item.namaProduk && item.namaProduk.toLowerCase().includes(searchQuery)
      );
      return codeMatch || itemMatch;
    });
  }

  return filtered;
}

function updateAnalytics() {
  const filtered = getFilteredTransactions();

  // 1. Calculate Metrics
  const totalRevenue = filtered.reduce((sum, t) => sum + (t.totalBelanja || 0), 0);
  const totalTransactionsCount = filtered.length;
  const avgTransaction = totalTransactionsCount > 0 ? Math.round(totalRevenue / totalTransactionsCount) : 0;

  // Aggregate product sales
  const productSalesMap = new Map(); // kode -> { kode, nama, totalQty, totalIncome }
  
  filtered.forEach(t => {
    if (t.items && Array.isArray(t.items)) {
      t.items.forEach(item => {
        const existing = productSalesMap.get(item.kodeProduk) || {
          kode: item.kodeProduk,
          nama: item.namaProduk,
          totalQty: 0,
          totalIncome: 0
        };
        existing.totalQty += item.qty;
        existing.totalIncome += item.subtotal;
        productSalesMap.set(item.kodeProduk, existing);
      });
    }
  });

  const soldProductsList = Array.from(productSalesMap.values()).sort((a, b) => b.totalQty - a.totalQty);
  const topProduct = soldProductsList.length > 0 ? soldProductsList[0] : null;

  // Update UI Metric Cards
  document.getElementById('metric-revenue').textContent = formatRupiah(totalRevenue);
  document.getElementById('metric-transactions').textContent = totalTransactionsCount;
  document.getElementById('metric-avg-transaction').textContent = formatRupiah(avgTransaction);

  const topProductEl = document.getElementById('metric-top-product');
  const topProductQtyEl = document.getElementById('metric-top-product-qty');

  if (topProduct) {
    if (topProductEl) topProductEl.textContent = topProduct.nama;
    if (topProductQtyEl) topProductQtyEl.textContent = `${topProduct.totalQty} Unit Terjual`;
  } else {
    if (topProductEl) topProductEl.textContent = '-';
    if (topProductQtyEl) topProductQtyEl.textContent = '0 Terjual';
  }

  // Render Visual Charts & Tables
  renderCharts(filtered, soldProductsList);
  renderTables(filtered, soldProductsList);
}

function renderCharts(transactions, soldProducts) {
  // Chart 1: Sales Trend Chart (Group by Day)
  const salesByDate = new Map();
  transactions.forEach(t => {
    const d = t.tanggal?.toDate ? t.tanggal.toDate() : new Date(t.tanggal);
    const dateKey = `${d.getDate()}/${d.getMonth()+1}`;
    salesByDate.set(dateKey, (salesByDate.get(dateKey) || 0) + t.totalBelanja);
  });

  const trendLabels = Array.from(salesByDate.keys()).reverse();
  const trendData = Array.from(salesByDate.values()).reverse();

  const ctxTrend = document.getElementById('chart-sales-trend')?.getContext('2d');
  if (ctxTrend) {
    if (trendChartInstance) trendChartInstance.destroy();
    
    trendChartInstance = new Chart(ctxTrend, {
      type: 'line',
      data: {
        labels: trendLabels.length > 0 ? trendLabels : ['-'],
        datasets: [{
          label: 'Pendapatan (Rp)',
          data: trendData.length > 0 ? trendData : [0],
          borderColor: '#4f46e5',
          backgroundColor: 'rgba(79, 70, 229, 0.1)',
          fill: true,
          tension: 0.35,
          borderWidth: 3,
          pointRadius: 4,
          pointBackgroundColor: '#10b981'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (val) => 'Rp ' + (val / 1000) + 'k'
            }
          }
        }
      }
    });
  }

  // Chart 2: Top 5 Sold Products Pie/Doughnut Chart
  const top5Products = soldProducts.slice(0, 5);
  const pieLabels = top5Products.map(p => p.nama);
  const pieData = top5Products.map(p => p.totalQty);

  const ctxPie = document.getElementById('chart-products-pie')?.getContext('2d');
  if (ctxPie) {
    if (pieChartInstance) pieChartInstance.destroy();

    pieChartInstance = new Chart(ctxPie, {
      type: 'doughnut',
      data: {
        labels: pieLabels.length > 0 ? pieLabels : ['Belum ada data'],
        datasets: [{
          data: pieData.length > 0 ? pieData : [1],
          backgroundColor: [
            '#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'
          ],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, font: { size: 11 } }
          }
        }
      }
    });
  }
}

function renderTables(transactions, soldProducts) {
  // Update Receipt Count Badge
  const countBadge = document.getElementById('receipt-count-badge');
  if (countBadge) {
    countBadge.textContent = transactions.length;
  }

  // 1. Render Sold Products Summary Table
  const tbodySold = document.getElementById('table-sold-products');
  if (tbodySold) {
    if (soldProducts.length === 0) {
      tbodySold.innerHTML = `<tr><td colspan="4" class="text-center py-6 text-slate-400">Tidak ada penjualan pada periode ini</td></tr>`;
    } else {
      tbodySold.innerHTML = soldProducts.map(p => `
        <tr class="hover:bg-slate-50 transition-colors">
          <td class="py-2.5 px-3 font-mono font-bold text-indigo-600">${p.kode}</td>
          <td class="py-2.5 px-3 font-semibold text-slate-800">${p.nama}</td>
          <td class="py-2.5 px-3 text-center font-bold text-slate-900">${p.totalQty}</td>
          <td class="py-2.5 px-3 text-right font-extrabold text-emerald-600">${formatRupiah(p.totalIncome)}</td>
        </tr>
      `).join('');
    }
  }

  // 2. Render Transaction History Log Table (Riwayat Struk Keluar)
  const tbodyTrx = document.getElementById('table-transactions-history');
  if (tbodyTrx) {
    if (transactions.length === 0) {
      tbodyTrx.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400">Tidak ada histori transaksi/struk</td></tr>`;
    } else {
      tbodyTrx.innerHTML = transactions.map(t => {
        const trxId = t.id || t.kodeTransaksi;
        const itemSummary = t.items ? t.items.map(i => `${i.qty}x ${i.namaProduk}`).join(', ') : '-';
        return `
          <tr class="hover:bg-slate-50 transition-colors">
            <td class="py-2.5 px-3 font-mono font-bold text-xs text-slate-800">${t.kodeTransaksi}</td>
            <td class="py-2.5 px-3 text-slate-500 text-xs">${formatDate(t.tanggal)}</td>
            <td class="py-2.5 px-3 text-slate-600 text-xs max-w-[140px] truncate" title="${itemSummary}">${itemSummary}</td>
            <td class="py-2.5 px-3 text-right font-extrabold text-indigo-600 text-xs">${formatRupiah(t.totalBelanja)}</td>
            <td class="py-2.5 px-3 text-center">
              <button type="button" data-id="${trxId}" class="btn-view-receipt inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-all shadow-sm shadow-indigo-500/20 cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                <span>Lihat Struk</span>
              </button>
            </td>
          </tr>
        `;
      }).join('');

      // Attach click listeners for "Lihat Struk" buttons
      tbodyTrx.querySelectorAll('.btn-view-receipt').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const trx = allTransactions.find(t => (t.id && String(t.id) === String(id)) || String(t.kodeTransaksi) === String(id));
          if (trx) {
            showReceiptModal(trx);
          } else {
            showToast('Detail transaksi tidak ditemukan', 'error');
          }
        });
      });
    }
  }
}

function showReceiptModal(trx) {
  const modal = document.getElementById('modal-receipt');
  if (!modal) return;

  const codeEl = document.getElementById('receipt-code');
  const dateEl = document.getElementById('receipt-date');
  const totalEl = document.getElementById('receipt-total');
  const payEl = document.getElementById('receipt-pay');
  const changeEl = document.getElementById('receipt-change');

  if (codeEl) codeEl.textContent = trx.kodeTransaksi || '-';
  if (dateEl) dateEl.textContent = formatDate(trx.tanggal);
  if (totalEl) totalEl.textContent = formatRupiah(trx.totalBelanja || 0);
  if (payEl) payEl.textContent = formatRupiah(trx.bayar || trx.totalBelanja || 0);
  if (changeEl) changeEl.textContent = formatRupiah(trx.kembalian || 0);

  const container = document.getElementById('receipt-items-container');
  if (container) {
    if (trx.items && Array.isArray(trx.items) && trx.items.length > 0) {
      container.innerHTML = trx.items.map(item => `
        <div class="flex justify-between items-start text-xs">
          <div>
            <span class="font-bold text-slate-800">${item.namaProduk}</span>
            <div class="text-[11px] text-slate-500">${item.qty} x ${formatRupiah(item.hargaSatuan)}</div>
          </div>
          <span class="font-bold text-slate-900 font-mono">${formatRupiah(item.subtotal)}</span>
        </div>
      `).join('');
    } else {
      container.innerHTML = `<div class="text-xs text-slate-400 text-center py-2">Rincian item tidak tersedia</div>`;
    }
  }

  modal.classList.remove('hidden');
}

function setupReceiptModalListeners() {
  const modal = document.getElementById('modal-receipt');
  const btnClose = document.getElementById('btn-close-modal');
  const btnCloseBottom = document.getElementById('btn-close-modal-bottom');
  const btnPrint = document.getElementById('btn-print-receipt');

  const closeModal = () => {
    if (modal) modal.classList.add('hidden');
  };

  if (btnClose) btnClose.addEventListener('click', closeModal);
  if (btnCloseBottom) btnCloseBottom.addEventListener('click', closeModal);

  if (btnPrint) {
    btnPrint.addEventListener('click', () => {
      window.print();
    });
  }
}

function setupExportPDF() {
  const btnExport = document.getElementById('btn-export-pdf');
  if (!btnExport) return;

  btnExport.addEventListener('click', () => {
    const filtered = getFilteredTransactions();
    if (filtered.length === 0) {
      showToast('Tidak ada data transaksi untuk di-export!', 'warning');
      return;
    }

    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('p', 'mm', 'a4');

      // Title & Header
      doc.setFillColor(79, 70, 229); // Indigo
      doc.rect(0, 0, 210, 28, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('KASIRO POS — LAPORAN PENJUALAN', 14, 18);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(`Dicetak pada: ${formatDate(new Date())}`, 140, 18);

      // Period Info & Metrics Box
      doc.setTextColor(30, 41, 59);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text(`Periode Laporan: ${currentFilterPeriod.toUpperCase()}`, 14, 38);

      const totalRevenue = filtered.reduce((sum, t) => sum + (t.totalBelanja || 0), 0);
      const totalTrans = filtered.length;

      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, 42, 182, 22, 3, 3, 'F');

      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(`Total Omzet: ${formatRupiah(totalRevenue)}`, 20, 55);
      doc.text(`Total Transaksi: ${totalTrans} Nota`, 110, 55);

      // Table 1: Rincian Produk Terjual
      const productSalesMap = new Map();
      filtered.forEach(t => {
        if (t.items && Array.isArray(t.items)) {
          t.items.forEach(item => {
            const existing = productSalesMap.get(item.kodeProduk) || {
              kode: item.kodeProduk,
              nama: item.namaProduk,
              qty: 0,
              total: 0
            };
            existing.qty += item.qty;
            existing.total += item.subtotal;
            productSalesMap.set(item.kodeProduk, existing);
          });
        }
      });

      const soldRows = Array.from(productSalesMap.values()).map(p => [
        p.kode, p.nama, p.qty.toString(), formatRupiah(p.total)
      ]);

      doc.text('Summary Penjualan Produk', 14, 73);

      doc.autoTable({
        startY: 76,
        head: [['Kode Produk', 'Nama Produk', 'Qty Terjual', 'Total Omzet']],
        body: soldRows,
        theme: 'striped',
        headStyles: { fillStyle: 'F', fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 9 }
      });

      // Table 2: Histori Transaksi Detail
      const finalY = doc.lastAutoTable.finalY + 12;
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('Daftar Histori Transaksi', 14, finalY);

      const trxRows = filtered.map(t => [
        t.kodeTransaksi,
        formatDate(t.tanggal),
        t.items ? t.items.map(i => `${i.qty}x ${i.namaProduk}`).join(', ') : '-',
        formatRupiah(t.totalBelanja)
      ]);

      doc.autoTable({
        startY: finalY + 3,
        head: [['Kode TRX', 'Tanggal & Waktu', 'Rincian Item', 'Total']],
        body: trxRows,
        theme: 'grid',
        headStyles: { fillStyle: 'F', fillColor: [16, 185, 129], textColor: 255, fontStyle: 'bold' },
        styles: { fontSize: 8 }
      });

      // Save PDF
      doc.save(`Kasiro-Laporan-Penjualan-${Date.now()}.pdf`);
      showToast('Laporan PDF berhasil di-download!', 'success');

    } catch (err) {
      console.error("Export PDF error:", err);
      showToast('Gagal men-generate PDF', 'error');
    }
  });
}
