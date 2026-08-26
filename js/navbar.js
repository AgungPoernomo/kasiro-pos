/**
 * Kasiro POS - Floating Top Navbar Component
 */

export function renderNavbar(activePage = 'dashboard') {
  const container = document.getElementById('navbar-container');
  if (!container) return;

  const currentPage = activePage.toLowerCase();

  const navHTML = `
    <nav class="fixed top-4 left-1/2 -translate-x-1/2 z-50
                bg-white/80 backdrop-blur-md border border-white/60 shadow-xl rounded-full
                px-4 py-2.5 flex items-center gap-3 md:gap-6 transition-all duration-300">
      
      <!-- Brand Logo -->
      <a href="index.html" class="flex items-center gap-2.5 group pr-2 border-r border-slate-200/80">
        <img src="assets/kasiro-logo.svg" alt="Kasiro Logo" class="w-8 h-8 group-hover:scale-105 transition-transform duration-200" />
        <span class="brand-font text-xl font-extrabold text-gradient tracking-tight hidden sm:inline-block">Kasiro</span>
      </a>

      <!-- Navigation Links -->
      <div class="flex items-center gap-1 sm:gap-2">
        <!-- Dashboard / Kasir -->
        <a href="index.html" 
           class="flex items-center gap-2 px-3.5 py-2 rounded-full text-xs md:text-sm font-semibold transition-all duration-200 ${
             currentPage === 'dashboard'
               ? 'bg-gradient-kasiro text-white shadow-md shadow-indigo-500/20 scale-[1.02]'
               : 'text-slate-600 hover:text-indigo-600 hover:bg-slate-100/70'
           }">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"></path>
          </svg>
          <span class="hidden sm:inline">Kasir</span>
        </a>

        <!-- Data Produk -->
        <a href="produk.html" 
           class="flex items-center gap-2 px-3.5 py-2 rounded-full text-xs md:text-sm font-semibold transition-all duration-200 ${
             currentPage === 'produk'
               ? 'bg-gradient-kasiro text-white shadow-md shadow-indigo-500/20 scale-[1.02]'
               : 'text-slate-600 hover:text-indigo-600 hover:bg-slate-100/70'
           }">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path>
          </svg>
          <span class="hidden sm:inline">Data Produk</span>
        </a>

        <!-- Rekapitulasi -->
        <a href="rekapitulasi.html" 
           class="flex items-center gap-2 px-3.5 py-2 rounded-full text-xs md:text-sm font-semibold transition-all duration-200 ${
             currentPage === 'rekapitulasi'
               ? 'bg-gradient-kasiro text-white shadow-md shadow-indigo-500/20 scale-[1.02]'
               : 'text-slate-600 hover:text-indigo-600 hover:bg-slate-100/70'
           }">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
          </svg>
          <span class="hidden sm:inline">Rekapitulasi</span>
        </a>
      </div>
    </nav>
  `;

  container.innerHTML = navHTML;
}
