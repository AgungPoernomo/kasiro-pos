/**
 * Kasiro POS - Firebase & Storage Service Engine
 * Supports dual-mode: Realtime Cloud Firestore + Seamless Offline LocalStorage Fallback
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getFirestore,
  collection,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  runTransaction,
  serverTimestamp,
  query,
  orderBy
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// Default sample products for first initialization
const SAMPLE_PRODUCTS = [
  { kode: 'BRG-001', nama: 'Kopi Sachet Espressini', harga: 3500, satuan: 'pcs', stok: 150, createdAt: new Date().toISOString() },
  { kode: 'BRG-002', nama: 'Teh Botol Melati 450ml', harga: 6000, satuan: 'pcs', stok: 48, createdAt: new Date().toISOString() },
  { kode: 'BRG-003', nama: 'Mie Instan Goreng Premium', harga: 4000, satuan: 'pcs', stok: 120, createdAt: new Date().toISOString() },
  { kode: 'BRG-004', nama: 'Roti Tawar Gandum', harga: 16500, satuan: 'pack', stok: 25, createdAt: new Date().toISOString() },
  { kode: 'BRG-005', nama: 'Susu UHT Cokelat 250ml', harga: 7500, satuan: 'pcs', stok: 60, createdAt: new Date().toISOString() },
  { kode: 'BRG-006', nama: 'Air Mineral 600ml', harga: 3500, satuan: 'botol', stok: 200, createdAt: new Date().toISOString() }
];

// Optional Firebase Credentials configuration
// Replace with your project config if deploying live to Firebase Cloud Firestore
const firebaseConfig = {
  apiKey: "AIzaSyD2ugWhe0TcrX5kyRdLVgYyaIZbVcri_sk",
  authDomain: "kasiro-pos.firebaseapp.com",
  databaseURL: "https://kasiro-pos-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "kasiro-pos",
  storageBucket: "kasiro-pos.firebasestorage.app",
  messagingSenderId: "919392433864",
  appId: "1:919392433864:web:c309e8779ce8fe0cda97fd",
  measurementId: "G-Z9ERT5QJ0N"
};

let db = null;
let isFirebaseActive = false;
let statusListeners = [];
let firestoreSeeded = false;

function emitStatusChange(status, message = '') {
  statusListeners.forEach(cb => cb(status, message));
}

// Attempt Firebase Connection safely
try {
  if (firebaseConfig.apiKey && firebaseConfig.apiKey !== "YOUR_FIREBASE_API_KEY") {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    isFirebaseActive = true;
    console.log("Kasiro Engine: Cloud Firestore Configured");
  } else {
    console.log("Kasiro Engine: Running in High-Speed Local Storage Engine Mode");
  }
} catch (e) {
  console.warn("Firebase Init Error, falling back to LocalStorage Engine:", e);
  isFirebaseActive = false;
}

// Local Storage PubSub Helper for reactive updates
const listeners = {
  products: [],
  transactions: []
};

function notifyListeners(channel) {
  if (channel === 'products') {
    const products = getLocalProducts();
    listeners.products.forEach(cb => cb(products));
  } else if (channel === 'transactions') {
    const transactions = getLocalTransactions();
    listeners.transactions.forEach(cb => cb(transactions));
  }
}

// Local Storage Helpers
function getLocalProducts() {
  const data = localStorage.getItem('kasiro_products');
  if (!data) {
    localStorage.setItem('kasiro_products', JSON.stringify(SAMPLE_PRODUCTS));
    return SAMPLE_PRODUCTS.map((p, idx) => ({ id: `local_prod_${idx + 1}`, ...p }));
  }
  const parsed = JSON.parse(data);
  return parsed.map((p, idx) => ({ id: p.id || `local_prod_${idx + 1}`, ...p }));
}

function saveLocalProducts(products) {
  localStorage.setItem('kasiro_products', JSON.stringify(products));
  notifyListeners('products');
}

const SAMPLE_TRANSACTIONS = [
  {
    id: 'trans_sample_1',
    kodeTransaksi: 'TRX-20260827-0001',
    tanggal: new Date(Date.now() - 1800000).toISOString(),
    items: [
      { id: 'local_prod_1', kodeProduk: 'BRG-001', namaProduk: 'Kopi Sachet Espressini', hargaSatuan: 3500, qty: 2, subtotal: 7000 },
      { id: 'local_prod_2', kodeProduk: 'BRG-002', namaProduk: 'Teh Botol Melati 450ml', hargaSatuan: 6000, qty: 1, subtotal: 6000 }
    ],
    totalBelanja: 13000,
    bayar: 15000,
    kembalian: 2000
  },
  {
    id: 'trans_sample_2',
    kodeTransaksi: 'TRX-20260827-0002',
    tanggal: new Date(Date.now() - 7200000).toISOString(),
    items: [
      { id: 'local_prod_3', kodeProduk: 'BRG-003', namaProduk: 'Mie Instan Goreng Premium', hargaSatuan: 4000, qty: 3, subtotal: 12000 },
      { id: 'local_prod_5', kodeProduk: 'BRG-005', namaProduk: 'Susu UHT Cokelat 250ml', hargaSatuan: 7500, qty: 2, subtotal: 15000 }
    ],
    totalBelanja: 27000,
    bayar: 50000,
    kembalian: 23000
  }
];

function getLocalTransactions() {
  const data = localStorage.getItem('kasiro_transactions');
  if (!data) {
    localStorage.setItem('kasiro_transactions', JSON.stringify(SAMPLE_TRANSACTIONS));
    return SAMPLE_TRANSACTIONS;
  }
  return JSON.parse(data);
}

function saveLocalTransactions(transactions) {
  localStorage.setItem('kasiro_transactions', JSON.stringify(transactions));
  notifyListeners('transactions');
}

/**
 * StorageService - Unified Data Access Layer
 */
export const StorageService = {
  isCloudMode() {
    return isFirebaseActive;
  },

  onStatusChange(callback) {
    statusListeners.push(callback);
    // Initial notification
    callback(isFirebaseActive ? 'cloud' : 'local', '');
  },

  // Seed sample products to Firestore if collection is empty
  async seedSampleProductsToFirestore() {
    if (!isFirebaseActive || !db || firestoreSeeded) return;
    firestoreSeeded = true;
    try {
      for (const prod of SAMPLE_PRODUCTS) {
        await addDoc(collection(db, 'products'), {
          ...prod,
          createdAt: serverTimestamp()
        });
      }
      console.log("Kasiro Engine: Sample products seeded to Cloud Firestore");
    } catch (e) {
      console.warn("Kasiro Engine: Could not seed products to Firestore:", e);
    }
  },

  // 1. Subscribe Products (Realtime)
  subscribeProducts(callback) {
    if (isFirebaseActive && db) {
      const q = query(collection(db, 'products'), orderBy('kode', 'asc'));
      return onSnapshot(q, (snapshot) => {
        emitStatusChange('cloud', 'Cloud Firestore Active');
        
        // Auto-seed if brand new empty Firestore database
        if (snapshot.docs.length === 0 && !firestoreSeeded) {
          StorageService.seedSampleProductsToFirestore();
        }

        const products = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        callback(products);
      }, (err) => {
        console.error("Firestore Subscribe Products Error, falling back to Local Engine:", err);
        isFirebaseActive = false;
        
        let msg = err.code ? `Firestore Error: ${err.code}` : 'Cloud Error (Fallback to Local)';
        if (err.code === 'permission-denied') {
          msg = 'Firestore: Permission Denied (Cek Security Rules)';
        }
        emitStatusChange('local', msg);
        callback(getLocalProducts());
      });
    } else {
      emitStatusChange('local', 'Local Engine Active');
      listeners.products.push(callback);
      // Immediate initial emission
      setTimeout(() => callback(getLocalProducts()), 0);
      return () => {
        listeners.products = listeners.products.filter(cb => cb !== callback);
      };
    }
  },

  // 2. Add Product
  async addProduct(productData) {
    const cleanProduct = {
      kode: productData.kode.trim(),
      nama: productData.nama.trim(),
      harga: Number(productData.harga),
      satuan: productData.satuan.trim() || 'pcs',
      stok: Number(productData.stok),
      createdAt: isFirebaseActive ? serverTimestamp() : new Date().toISOString()
    };

    if (isFirebaseActive && db) {
      const docRef = await addDoc(collection(db, 'products'), cleanProduct);
      return docRef.id;
    } else {
      const products = getLocalProducts();
      const newDoc = { id: `local_prod_${Date.now()}`, ...cleanProduct };
      products.push(newDoc);
      saveLocalProducts(products);
      return newDoc.id;
    }
  },

  // 3. Update Product
  async updateProduct(id, productData) {
    const cleanData = {
      kode: productData.kode.trim(),
      nama: productData.nama.trim(),
      harga: Number(productData.harga),
      satuan: productData.satuan.trim(),
      stok: Number(productData.stok)
    };

    if (isFirebaseActive && db) {
      const productRef = doc(db, 'products', id);
      await updateDoc(productRef, cleanData);
    } else {
      const products = getLocalProducts();
      const index = products.findIndex(p => p.id === id);
      if (index !== -1) {
        products[index] = { ...products[index], ...cleanData };
        saveLocalProducts(products);
      }
    }
  },

  // 4. Delete Product
  async deleteProduct(id) {
    if (isFirebaseActive && db) {
      await deleteDoc(doc(db, 'products', id));
    } else {
      let products = getLocalProducts();
      products = products.filter(p => p.id !== id);
      saveLocalProducts(products);
    }
  },

  // 5. Process Checkout Transaction (Atomic Stock Reduction & Record Transaction)
  async processCheckout(transactionData) {
    // transactionData: { kodeTransaksi, items: [{id, kodeProduk, namaProduk, hargaSatuan, qty, subtotal}], totalBelanja, bayar, kembalian }

    if (isFirebaseActive && db) {
      // Use Firestore Transaction for concurrency safety
      await runTransaction(db, async (transaction) => {
        // Validate stock for all items
        for (const item of transactionData.items) {
          const prodRef = doc(db, 'products', item.id);
          const prodDoc = await transaction.get(prodRef);
          if (!prodDoc.exists()) {
            throw new Error(`Produk ${item.namaProduk} tidak ditemukan.`);
          }
          const currentStock = prodDoc.data().stok || 0;
          if (currentStock < item.qty) {
            throw new Error(`Stok ${item.namaProduk} tidak mencukupi (Tersisa: ${currentStock}).`);
          }
          transaction.update(prodRef, { stok: currentStock - item.qty });
        }

        // Add Transaction record
        const transRef = doc(collection(db, 'transactions'));
        transaction.set(transRef, {
          ...transactionData,
          tanggal: serverTimestamp()
        });
      });
    } else {
      // Local Storage transaction execution
      const products = getLocalProducts();

      // Stock check
      for (const item of transactionData.items) {
        const prod = products.find(p => p.id === item.id || p.kode === item.kodeProduk);
        if (!prod) throw new Error(`Produk ${item.namaProduk} tidak ditemukan.`);
        if (prod.stok < item.qty) throw new Error(`Stok ${item.namaProduk} tidak mencukupi (Tersisa: ${prod.stok}).`);
      }

      // Deduct stock
      for (const item of transactionData.items) {
        const prod = products.find(p => p.id === item.id || p.kode === item.kodeProduk);
        prod.stok -= item.qty;
      }
      saveLocalProducts(products);

      // Save transaction
      const transactions = getLocalTransactions();
      transactions.unshift({
        id: `trans_${Date.now()}`,
        ...transactionData,
        tanggal: new Date().toISOString()
      });
      saveLocalTransactions(transactions);
    }
  },

  // 6. Subscribe Transactions (Realtime)
  subscribeTransactions(callback) {
    if (isFirebaseActive && db) {
      const q = query(collection(db, 'transactions'), orderBy('tanggal', 'desc'));
      return onSnapshot(q, (snapshot) => {
        const transactions = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        callback(transactions);
      }, (err) => {
        console.error("Firestore Subscribe Transactions Error, using fallback:", err);
        callback(getLocalTransactions());
      });
    } else {
      listeners.transactions.push(callback);
      setTimeout(() => callback(getLocalTransactions()), 0);
      return () => {
        listeners.transactions = listeners.transactions.filter(cb => cb !== callback);
      };
    }
  }
};
