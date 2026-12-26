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
    previewShelf: document.getElementById('previewShelf'),
    previewMetaRow: document.getElementById('previewMetaRow'),
    previewDesc: document.getElementById('previewDesc'),
    previewTags: document.getElementById('previewTags'),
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

  function buildCoverBox(book) {
    if (book.cover) {
      return `
        <div class="cover-box">
          <img class="cover-img" src="${escapeHtml(book.cover)}" alt="${escapeHtml(book.title)}" loading="lazy" />
        </div>
      `;
    }
    const theme = COVER_THEMES[hashString(book.title || 'Book') % COVER_THEMES.length];
    return `
      <div class="cover-box">
        <div class="proc-cover ${theme}">
          <span class="proc-cat">${escapeHtml(book.category || 'Sách')}</span>
          <span class="proc-title">${escapeHtml(book.title)}</span>
          <span class="proc-author">${escapeHtml(book.author || '')}</span>
        </div>
      </div>
    `;
  }

  function renderStars(rating) {
    const num = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    if (!num) return '';
    return `<span class="stars" aria-label="${num} sao">${'★'.repeat(num)}${'☆'.repeat(5 - num)}</span>`;
  }

  function getFilteredBooks() {
    const q = state.query.trim().toLowerCase();
    const list = state.books.filter((book) => {
      if (state.status !== 'all' && (book.status || 'unread') !== state.status) return false;
      if (!q) return true;
      const hay = [book.title, book.author, book.category, book.shelf, ...(book.tags || [])]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    if (state.sort === 'title') {
      return [...list].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'vi'));
    }
    if (state.sort === 'rating') {
      return [...list].sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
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
      const starsHtml = renderStars(book.rating);

      card.innerHTML = `
        <div class="cover-stage">${buildCoverBox(book)}</div>
        <div class="card-info">
          <h3 class="book-title">${escapeHtml(book.title)}</h3>
          <p class="book-author">${escapeHtml(book.author || 'Chưa rõ tác giả')}</p>
          ${book.category ? `<span class="book-cat-chip">${escapeHtml(book.category)}</span>` : ''}
          ${book.shelf ? `<span class="book-shelf-loc">&#128205; ${escapeHtml(book.shelf)}</span>` : ''}
          <div class="book-footer-meta">
            <span class="status-chip status-${escapeHtml(statusKey)}">
              <span class="dot"></span>${escapeHtml(statusLabel)}
            </span>
            ${starsHtml}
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
    el.previewShelf.innerHTML = book.shelf ? `&#128205; ${escapeHtml(book.shelf)}` : '';
    el.previewMetaRow.innerHTML = `
      <span class="status-chip status-${escapeHtml(statusKey)}"><span class="dot"></span>${escapeHtml(statusLabel)}</span>
      ${book.rating ? renderStars(book.rating) : ''}
    `;
    el.previewDesc.textContent = book.description || '';
    el.previewTags.innerHTML = (book.tags || [])
      .map((t) => `<span class="preview-tag">${escapeHtml(t)}</span>`)
      .join('');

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

  async function init() {
    bindEvents();

    if (Array.isArray(window.LIBRARY_BOOKS)) {
      state.books = window.LIBRARY_BOOKS;
    } else {
      try {
        const res = await fetch('data/books.json');
        if (res.ok) state.books = await res.json();
      } catch (err) {
        console.warn('Could not load data/books.json:', err);
      }
    }

    renderStats();
    renderBooks();
  }

  init();
})();
