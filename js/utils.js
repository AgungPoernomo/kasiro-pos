/**
 * Kasiro POS - Utility Helper Functions
 */

// Format Number to Indonesian Rupiah (e.g., Rp 15.000)
export function formatRupiah(number) {
  const amount = parseFloat(number) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
}

// Format Date String or Timestamp to Readable Indonesian Date
export function formatDate(dateInput, includeTime = true) {
  if (!dateInput) return '-';
  const date = dateInput.toDate ? dateInput.toDate() : new Date(dateInput);
  
  const options = {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime && { hour: '2-digit', minute: '2-digit' })
  };

  return new Intl.DateTimeFormat('id-ID', options).format(date);
}

// Generate Unique Transaction Code: TRX-YYYYMMDD-XXXX
export function generateTransactionCode() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `TRX-${dateStr}-${randomNum}`;
}

// Generate Unique Product Code: BRG-XXX
export function generateProductCode(existingProducts = []) {
  const existingCodes = existingProducts.map(p => p.kode);
  let counter = existingProducts.length + 1;
  let code = `BRG-${String(counter).padStart(3, '0')}`;
  
  while (existingCodes.includes(code)) {
    counter++;
    code = `BRG-${String(counter).padStart(3, '0')}`;
  }
  return code;
}

// SweetAlert2 / Toastify Toast Helpers
export function showToast(message, icon = 'success') {
  if (window.Swal) {
    const Toast = window.Swal.mixin({
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2500,
      timerProgressBar: true,
      didOpen: (toast) => {
        toast.addEventListener('mouseenter', window.Swal.stopTimer);
        toast.addEventListener('mouseleave', window.Swal.resumeTimer);
      }
    });
    Toast.fire({
      icon: icon,
      title: message
    });
  } else {
    alert(message);
  }
}

export function confirmAction(title, text, confirmButtonText = 'Ya, Lanjutkan') {
  if (window.Swal) {
    return window.Swal.fire({
      title: title,
      text: text,
      icon: 'warning',
      showCancelButton: true,
      confirmColor: '#4f46e5',
      cancelColor: '#64748b',
      confirmButtonText: confirmButtonText,
      cancelButtonText: 'Batal',
      customClass: {
        popup: 'rounded-2xl shadow-xl'
      }
    });
  }
  return Promise.resolve({ isConfirmed: confirm(text ? `${title}\n${text}` : title) });
}
