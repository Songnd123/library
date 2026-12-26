(() => {
  'use strict';

  const COVER_THEMES = ['t-red', 't-navy', 't-amber', 't-mint', 't-cream', 't-slate'];
  const STATUS_LABELS = {
    completed: 'Đã đọc',
    reading: 'Đang đọc',
    unread: 'Chưa đọc',
  };

  const state = {
    books: [],
    status: 'all',
    sort: 'default',
    query: '',
    view: 'grid',
  };

  const el = {
    container: document.getElementById('booksContainer'),
    searchInput: document.getElementById('searchInput'),
    statusPills: document.getElementById('statusPills'),
    sortSelect: document.getElementById('sortSelect'),
    gridViewBtn: document.getElementById('gridViewBtn'),
    listViewBtn: document.getElementById('listViewBtn'),
    themeToggle: document.getElementById('themeToggle'),
    statTotal: document.getElementById('statTotal'),
    statReading: document.getElementById('statReading'),
    statCompleted: document.getElementById('statCompleted'),
    previewModal: document.getElementById('previewModal'),
    previewClose: document.getElementById('previewClose'),
    previewCoverStage: document.getElementById('previewCoverStage'),
    previewTitle: document.getElementById('previewTitle'),
    previewAuthor: document.getElementById('previewAuthor'),
    previewMetaRow: document.getElementById('previewMetaRow'),
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hashString(str) {
    let h = 0;
    for (let i = 0; i < str.length; i += 1) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return h;
  }

  function resolveCoverUrl(rawCover) {
    const val = (rawCover || '').trim();
    if (!val) return '';

    // Convert Google Drive share links to direct image URLs
    const driveFileMatch = val.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (driveFileMatch) {
      return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
    }
    const driveIdMatch = val.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
    if (driveIdMatch) {
      return `https://lh3.googleusercontent.com/d/${driveIdMatch[1]}`;
    }

    // If user only puts a filename (e.g. "dac-nhan-tam.jpg"), look inside covers/
    if (!val.startsWith('http://') && !val.startsWith('https://') && !val.startsWith('data:') && !val.includes('/')) {
      return `covers/${val}`;
    }

    return val;
  }

  function buildCoverBox(book) {
    const coverUrl = resolveCoverUrl(book.cover);
    if (coverUrl) {
      return `
        <div class="cover-box">
          <img class="cover-img" src="${escapeHtml(coverUrl)}" alt="${escapeHtml(book.title)}" loading="lazy" />
        </div>
      `;
    }
    const theme = COVER_THEMES[hashString(book.title || 'Book') % COVER_THEMES.length];
    return `
      <div class="cover-box">
        <div class="proc-cover ${theme}">
          <span class="proc-title">${escapeHtml(book.title)}</span>
          <span class="proc-author">${escapeHtml(book.author || '')}</span>
        </div>
      </div>
    `;
  }

  function toGoogleSheetCsvUrl(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return '';
    if (url.includes('output=csv') || url.includes('tqx=out:csv') || url.endsWith('.csv')) {
      return url;
    }
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      const gidMatch = url.match(/[?&#]gid=(\d+)/);
      const gidParam = gidMatch ? `&gid=${gidMatch[1]}` : '';
      return `https://docs.google.com/spreadsheets/d/${match[1]}/gviz/tq?tqx=out:csv${gidParam}`;
    }
    return url;
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        row.push(field.trim());
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length > 0) {
      row.push(field.trim());
      if (row.some((c) => c !== '')) rows.push(row);
    }
    return rows;
  }

  function normalizeStatus(val) {
    const s = (val || '').trim().toLowerCase();
    if (s === 'completed' || s === 'đã đọc' || s === 'da doc') return 'completed';
    if (s === 'reading' || s === 'đang đọc' || s === 'dang doc') return 'reading';
    return 'unread';
  }

  function mapCsvRowsToBooks(rows) {
    if (rows.length < 2) return [];
    const headers = rows[0].map((h) => h.toLowerCase().trim());

    const findIdx = (candidates, fallback) => {
      const idx = headers.findIndex((h) => candidates.some((c) => h.includes(c)));
      return idx !== -1 ? idx : fallback;
    };

    const titleIdx = findIdx(['title', 'tên sách', 'ten sach', 'sách'], 0);
    const authorIdx = findIdx(['author', 'tác giả', 'tac gia'], 1);
    const coverIdx = findIdx(['cover', 'ảnh bìa', 'anh bia', 'image', 'hình'], 2);
    const statusIdx = findIdx(['status', 'trạng thái', 'trang thai'], 3);

    return rows
      .slice(1)
      .map((cols) => ({
        title: cols[titleIdx] || '',
        author: cols[authorIdx] || '',
        cover: cols[coverIdx] || '',
        status: normalizeStatus(cols[statusIdx]),
      }))
      .filter((b) => b.title);
  }

  function getFilteredBooks() {
    const q = state.query.trim().toLowerCase();
    const list = state.books.filter((book) => {
      if (state.status !== 'all' && (book.status || 'unread') !== state.status) return false;
      if (!q) return true;
      return `${book.title || ''} ${book.author || ''}`.toLowerCase().includes(q);
    });

    if (state.sort === 'title') {
      return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'vi'));
    }
    return list;
  }

  function renderStats() {
    const total = state.books.length;
    const reading = state.books.filter((b) => b.status === 'reading').length;
    const completed = state.books.filter((b) => b.status === 'completed').length;

    el.statTotal.textContent = `Tổng số: ${total} cuốn`;
    el.statReading.textContent = `Đang đọc: ${reading}`;
    el.statCompleted.textContent = `Đã đọc: ${completed}`;
  }

  function renderBooks() {
    const books = getFilteredBooks();
    el.container.className = state.view === 'list' ? 'books-container list-view' : 'books-container';
    el.container.innerHTML = '';

    if (books.length === 0) {
      el.container.innerHTML = '<div class="empty-state">Không tìm thấy cuốn sách nào phù hợp.</div>';
      return;
    }

    books.forEach((book) => {
      const card = document.createElement('article');
      card.className = 'book-card';

      const statusKey = book.status || 'unread';
      const statusLabel = STATUS_LABELS[statusKey] || 'Chưa đọc';

      card.innerHTML = `
        <div class="cover-stage">${buildCoverBox(book)}</div>
        <div class="card-info">
          <h3 class="book-title">${escapeHtml(book.title)}</h3>
          <p class="book-author">${escapeHtml(book.author || 'Chưa rõ tác giả')}</p>
          <div class="book-footer-meta">
            <span class="status-chip status-${escapeHtml(statusKey)}">
              <span class="dot"></span>${escapeHtml(statusLabel)}
            </span>
          </div>
        </div>
      `;

      card.addEventListener('click', () => openPreview(book));
      el.container.appendChild(card);
    });
  }

  function openPreview(book) {
    const statusKey = book.status || 'unread';
    const statusLabel = STATUS_LABELS[statusKey] || 'Chưa đọc';

    el.previewCoverStage.innerHTML = buildCoverBox(book);
    el.previewTitle.textContent = book.title || '';
    el.previewAuthor.textContent = book.author || '';
    el.previewMetaRow.innerHTML = `
      <span class="status-chip status-${escapeHtml(statusKey)}"><span class="dot"></span>${escapeHtml(statusLabel)}</span>
    `;

    el.previewModal.classList.add('open');
  }

  function closePreview() {
    el.previewModal.classList.remove('open');
  }

  function bindEvents() {
    el.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      renderBooks();
    });

    el.statusPills.querySelectorAll('.pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.statusPills.querySelectorAll('.pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.status = btn.getAttribute('data-status');
        renderBooks();
      });
    });

    el.sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderBooks();
    });

    el.gridViewBtn.addEventListener('click', () => {
      state.view = 'grid';
      el.gridViewBtn.classList.add('active');
      el.listViewBtn.classList.remove('active');
      renderBooks();
    });

    el.listViewBtn.addEventListener('click', () => {
      state.view = 'list';
      el.listViewBtn.classList.add('active');
      el.gridViewBtn.classList.remove('active');
      renderBooks();
    });

    el.themeToggle.addEventListener('click', () => {
      document.body.classList.toggle('dark');
    });

    el.previewClose.addEventListener('click', closePreview);
    el.previewModal.addEventListener('click', (e) => {
      if (e.target === el.previewModal) closePreview();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePreview();
    });
  }

  async function loadFromCsvUrl(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.trim().startsWith('<')) {
      throw new Error('Sheet is private or returned HTML instead of CSV');
    }
    const rows = parseCsv(text);
    return mapCsvRowsToBooks(rows);
  }

  async function init() {
    bindEvents();

    const sheetUrl = toGoogleSheetCsvUrl(window.LIBRARY_CONFIG?.sheetCsvUrl);
    if (sheetUrl) {
      try {
        state.books = await loadFromCsvUrl(sheetUrl);
      } catch (err) {
        console.warn('Không tải được Google Sheet CSV, chuyển sang nguồn dự phòng:', err);
      }
    }

    if (state.books.length === 0) {
      try {
        state.books = await loadFromCsvUrl('data/books.csv');
      } catch {
        // Fallback when opened directly via file:// without a local server
        if (Array.isArray(window.LIBRARY_BOOKS)) {
          state.books = window.LIBRARY_BOOKS.map((b) => ({
            title: b.title || '',
            author: b.author || '',
            cover: b.cover || '',
            status: normalizeStatus(b.status),
          }));
        }
      }
    }

    renderStats();
    renderBooks();
  }

  init();
})();
