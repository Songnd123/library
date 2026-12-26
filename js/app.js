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
    page: 1,
  };

  const el = {
    container: document.getElementById('booksContainer'),
    pagination: document.getElementById('pagination'),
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

  function toGoogleSheetXlsxUrl(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return '';
    const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match) {
      return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
    }
    return '';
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

  function formatSheetDate(rawVal) {
    const val = String(rawVal ?? '').trim();
    if (!val) return '';
    // Handle Excel/Google Sheets numeric date serial (e.g. 46382 -> 26/12/2026)
    if (/^\d{5}(\.\d+)?$/.test(val)) {
      const serial = Math.floor(Number(val));
      const ms = (serial - 25569) * 86400 * 1000;
      const d = new Date(ms);
      if (!Number.isNaN(d.getTime())) {
        const dd = String(d.getUTCDate()).padStart(2, '0');
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const yyyy = d.getUTCFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    }
    return val;
  }

  function parseDateTimestamp(dateStr) {
    if (!dateStr) return 0;
    const dmy = dateStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
    }
    const ts = Date.parse(dateStr);
    return Number.isNaN(ts) ? 0 : ts;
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
    const dateIdx = findIdx(['date', 'ngày thêm', 'ngay them', 'ngày'], 4);
    const pageIdx = findIdx(['page', 'số trang', 'so trang', 'trang'], 5);

    return rows
      .slice(1)
      .map((cols) => ({
        title: cols[titleIdx] || '',
        author: cols[authorIdx] || '',
        cover: cols[coverIdx] || '',
        status: normalizeStatus(cols[statusIdx]),
        date: formatSheetDate(cols[dateIdx]),
        page: String(cols[pageIdx] ?? '').trim(),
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
    return [...list].sort((a, b) => parseDateTimestamp(b.date) - parseDateTimestamp(a.date));
  }

  function renderStats() {
    const total = state.books.length;
    const reading = state.books.filter((b) => b.status === 'reading').length;
    const completed = state.books.filter((b) => b.status === 'completed').length;

    el.statTotal.textContent = `Tổng số: ${total} cuốn`;
    el.statReading.textContent = `Đang đọc: ${reading}`;
    el.statCompleted.textContent = `Đã đọc: ${completed}`;
  }

  function getGridColumns() {
    const width = el.container.clientWidth || window.innerWidth - 84;
    const minCard = window.innerWidth <= 640 ? 145 : 165;
    const gap = window.innerWidth <= 640 ? 12 : 14;
    return Math.max(1, Math.floor((width + gap) / (minCard + gap)));
  }

  function getPageSize() {
    if (state.view === 'list') return 8;
    return getGridColumns() * 2;
  }

  function renderPagination(totalItems, pageSize) {
    const totalPages = Math.ceil(totalItems / pageSize);
    if (totalPages <= 1) {
      el.pagination.innerHTML = '';
      return;
    }

    let html = `<button class="page-btn" data-page="${state.page - 1}" ${state.page <= 1 ? 'disabled' : ''}>&larr; Trước</button>`;
    for (let p = 1; p <= totalPages; p += 1) {
      html += `<button class="page-btn ${p === state.page ? 'active' : ''}" data-page="${p}">${p}</button>`;
    }
    html += `<button class="page-btn" data-page="${state.page + 1}" ${state.page >= totalPages ? 'disabled' : ''}>Sau &rarr;</button>`;

    el.pagination.innerHTML = html;
    el.pagination.querySelectorAll('[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.getAttribute('data-page'));
        if (nextPage >= 1 && nextPage <= totalPages && nextPage !== state.page) {
          state.page = nextPage;
          renderBooks();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  }

  function renderBooks() {
    const books = getFilteredBooks();
    el.container.className = state.view === 'list' ? 'books-container list-view' : 'books-container';
    el.container.innerHTML = '';

    if (books.length === 0) {
      el.pagination.innerHTML = '';
      const isFileProtocol = window.location.protocol === 'file:';
      el.container.innerHTML = isFileProtocol && state.books.length === 0
        ? '<div class="empty-state">Trình duyệt chặn tải Google Sheet khi mở trực tiếp bằng <code>file://</code> (CORS). Hãy mở trên <b>GitHub Pages</b> hoặc chạy <code>python3 -m http.server 8000</code> rồi vào <code>http://localhost:8000</code>.</div>'
        : '<div class="empty-state">Không tìm thấy cuốn sách nào phù hợp.</div>';
      return;
    }

    const pageSize = getPageSize();
    const totalPages = Math.ceil(books.length / pageSize);
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;

    const start = (state.page - 1) * pageSize;
    const visibleBooks = books.slice(start, start + pageSize);

    visibleBooks.forEach((book) => {
      const card = document.createElement('article');
      card.className = 'book-card';

      const statusKey = book.status || 'unread';
      const statusLabel = STATUS_LABELS[statusKey] || 'Chưa đọc';
      const pageLabel = book.page ? `Trang ${book.page}` : '';

      card.innerHTML = `
        <div class="cover-stage">${buildCoverBox(book)}</div>
        <div class="card-info">
          <h3 class="book-title">${escapeHtml(book.title)}</h3>
          <p class="book-author">${escapeHtml(book.author || 'Chưa rõ tác giả')}</p>
          ${pageLabel ? `<span class="book-page">${escapeHtml(pageLabel)}</span>` : ''}
          <div class="book-footer-meta">
            <span class="status-chip status-${escapeHtml(statusKey)}">
              <span class="dot"></span>${escapeHtml(statusLabel)}
            </span>
            ${book.date ? `<span class="book-date">${escapeHtml(book.date)}</span>` : ''}
          </div>
        </div>
        <div class="book-hover-popover" aria-hidden="true">
          <div class="popover-stage">
            <div class="popover-blur-bg">${buildCoverBox(book)}</div>
            ${buildCoverBox(book)}
          </div>
          <div class="popover-body">
            <div class="popover-title">${escapeHtml(book.title)}</div>
            <div class="popover-author">${escapeHtml(book.author || 'Chưa rõ tác giả')}</div>
            ${pageLabel ? `<div class="book-page">${escapeHtml(pageLabel)}</div>` : ''}
            <div class="popover-meta-line">
              <span class="status-chip status-${escapeHtml(statusKey)}">
                <span class="dot"></span>${escapeHtml(statusLabel)}
              </span>
              ${book.date ? `<span class="book-date">${escapeHtml(book.date)}</span>` : ''}
            </div>
          </div>
        </div>
      `;

      card.addEventListener('click', () => openPreview(book));
      el.container.appendChild(card);
    });

    renderPagination(books.length, pageSize);
  }

  function openPreview(book) {
    const statusKey = book.status || 'unread';
    const statusLabel = STATUS_LABELS[statusKey] || 'Chưa đọc';

    el.previewCoverStage.innerHTML = buildCoverBox(book);
    el.previewTitle.textContent = book.title || '';
    el.previewAuthor.textContent = book.author || '';
    el.previewMetaRow.innerHTML = `
      <span class="status-chip status-${escapeHtml(statusKey)}"><span class="dot"></span>${escapeHtml(statusLabel)}</span>
      ${book.page ? `<span class="book-page">Trang ${escapeHtml(book.page)}</span>` : ''}
      ${book.date ? `<span class="book-date">Ngày thêm: ${escapeHtml(book.date)}</span>` : ''}
    `;

    el.previewModal.classList.add('open');
  }

  function closePreview() {
    el.previewModal.classList.remove('open');
  }

  function bindEvents() {
    el.searchInput.addEventListener('input', (e) => {
      state.query = e.target.value;
      state.page = 1;
      renderBooks();
    });

    el.statusPills.querySelectorAll('.pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.statusPills.querySelectorAll('.pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.status = btn.getAttribute('data-status');
        state.page = 1;
        renderBooks();
      });
    });

    el.sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      renderBooks();
    });

    el.gridViewBtn.addEventListener('click', () => {
      state.view = 'grid';
      state.page = 1;
      el.gridViewBtn.classList.add('active');
      el.listViewBtn.classList.remove('active');
      renderBooks();
    });

    el.listViewBtn.addEventListener('click', () => {
      state.view = 'list';
      state.page = 1;
      el.listViewBtn.classList.add('active');
      el.gridViewBtn.classList.remove('active');
      renderBooks();
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => renderBooks(), 150);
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

  async function loadFromGoogleSheetXlsx(xlsxUrl) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('JSZip not loaded');
    }
    const res = await fetch(xlsxUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = await res.arrayBuffer();
    const zip = await window.JSZip.loadAsync(buffer);

    const readXml = async (path) => {
      const file = zip.file(path);
      if (!file) return null;
      const text = await file.async('text');
      return new DOMParser().parseFromString(text, 'application/xml');
    };

    const getMimeType = (path) => {
      const lower = path.toLowerCase();
      if (lower.endsWith('.png')) return 'image/png';
      if (lower.endsWith('.webp')) return 'image/webp';
      if (lower.endsWith('.gif')) return 'image/gif';
      return 'image/jpeg';
    };

    const mediaUrls = {};
    const mediaFiles = Object.keys(zip.files).filter((p) => p.startsWith('xl/media/'));
    await Promise.all(
      mediaFiles.map(async (path) => {
        const blob = await zip.file(path).async('blob');
        const typedBlob = new Blob([blob], { type: getMimeType(path) });
        mediaUrls[path] = URL.createObjectURL(typedBlob);
      })
    );

    // 1. Parse sharedStrings
    const sharedStrings = [];
    const ssDoc = await readXml('xl/sharedStrings.xml');
    if (ssDoc) {
      ssDoc.querySelectorAll('si').forEach((si) => {
        const parts = Array.from(si.querySelectorAll('t')).map((t) => t.textContent || '');
        sharedStrings.push(parts.join(''));
      });
    }

    // 2. Map richData in-cell images (vm attribute -> media path)
    const vmToMediaUrl = {};
    const metaDoc = await readXml('xl/metadata.xml');
    const rvDoc = await readXml('xl/richData/rdrichvalue.xml');
    const rvRelDoc = await readXml('xl/richData/richValueRel.xml');
    const rvRelsDoc = await readXml('xl/richData/_rels/richValueRel.xml.rels');

    if (metaDoc && rvDoc && rvRelDoc && rvRelsDoc) {
      const rIdToMedia = {};
      rvRelsDoc.querySelectorAll('Relationship').forEach((rel) => {
        const id = rel.getAttribute('Id');
        const target = (rel.getAttribute('Target') || '').replace(/^\.\.\//, 'xl/');
        if (id && mediaUrls[target]) rIdToMedia[id] = mediaUrls[target];
      });

      const relIndexToMedia = [];
      rvRelDoc.querySelectorAll('rel').forEach((rel) => {
        const rId = rel.getAttribute('r:id') || rel.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        relIndexToMedia.push(rIdToMedia[rId] || '');
      });

      const rvIndexToMedia = [];
      rvDoc.querySelectorAll('rv').forEach((rv) => {
        const vEls = rv.querySelectorAll('v');
        let url = '';
        vEls.forEach((v) => {
          const idx = Number(v.textContent);
          if (!Number.isNaN(idx) && relIndexToMedia[idx]) {
            url = relIndexToMedia[idx];
          }
        });
        rvIndexToMedia.push(url);
      });

      const valueMetaBlocks = metaDoc.querySelectorAll('valueMetadata bk rc');
      valueMetaBlocks.forEach((rc, idx) => {
        const vIdx = Number(rc.getAttribute('v'));
        if (!Number.isNaN(vIdx) && rvIndexToMedia[vIdx]) {
          vmToMediaUrl[String(idx + 1)] = rvIndexToMedia[vIdx];
        }
      });
    }

    // 3. Map floating drawing images (row,col -> mediaUrl)
    const coordToMediaUrl = {};
    const drawingDoc = await readXml('xl/drawings/drawing1.xml');
    const drawingRelsDoc = await readXml('xl/drawings/_rels/drawing1.xml.rels');
    if (drawingDoc && drawingRelsDoc) {
      const dRIdToMedia = {};
      drawingRelsDoc.querySelectorAll('Relationship').forEach((rel) => {
        const id = rel.getAttribute('Id');
        const target = (rel.getAttribute('Target') || '').replace(/^\.\.\//, 'xl/');
        if (id && mediaUrls[target]) dRIdToMedia[id] = mediaUrls[target];
      });

      drawingDoc.querySelectorAll('twoCellAnchor, oneCellAnchor').forEach((anchor) => {
        const from = anchor.querySelector('from');
        const blip = anchor.querySelector('blip');
        if (!from || !blip) return;
        const col = Number(from.querySelector('col')?.textContent);
        const row = Number(from.querySelector('row')?.textContent);
        const rId = blip.getAttribute('r:embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
        if (!Number.isNaN(col) && !Number.isNaN(row) && dRIdToMedia[rId]) {
          coordToMediaUrl[`${row}:${col}`] = dRIdToMedia[rId];
        }
      });
    }

    // 4. Parse sheet1.xml cells
    const sheetDoc = await readXml('xl/worksheets/sheet1.xml');
    if (!sheetDoc) return [];

    const colLettersToIndex = (letters) => {
      let col = 0;
      for (let i = 0; i < letters.length; i += 1) {
        col = col * 26 + (letters.charCodeAt(i) - 64);
      }
      return col - 1;
    };

    const gridRows = [];
    sheetDoc.querySelectorAll('sheetData > row').forEach((rowEl) => {
      const rIdx = Number(rowEl.getAttribute('r')) - 1;
      if (Number.isNaN(rIdx) || rIdx < 0) return;
      if (!gridRows[rIdx]) gridRows[rIdx] = [];

      rowEl.querySelectorAll('c').forEach((cEl) => {
        const ref = cEl.getAttribute('r') || '';
        const colMatch = ref.match(/^([A-Z]+)/);
        if (!colMatch) return;
        const cIdx = colLettersToIndex(colMatch[1]);

        const vm = cEl.getAttribute('vm');
        if (vm && vmToMediaUrl[vm]) {
          gridRows[rIdx][cIdx] = vmToMediaUrl[vm];
          return;
        }

        const coordKey = `${rIdx}:${cIdx}`;
        if (coordToMediaUrl[coordKey]) {
          gridRows[rIdx][cIdx] = coordToMediaUrl[coordKey];
          return;
        }

        const type = cEl.getAttribute('t');
        const vText = cEl.querySelector('v')?.textContent || '';
        const inlineText = cEl.querySelector('is t')?.textContent || '';
        if (type === 's') {
          gridRows[rIdx][cIdx] = sharedStrings[Number(vText)] || '';
        } else if (type === 'inlineStr') {
          gridRows[rIdx][cIdx] = inlineText;
        } else {
          gridRows[rIdx][cIdx] = vText;
        }
      });
    });

    // Attach any floating drawing images that weren't matched to an existing cell
    Object.entries(coordToMediaUrl).forEach(([key, url]) => {
      const [rStr, cStr] = key.split(':');
      const rIdx = Number(rStr);
      const cIdx = Number(cStr);
      if (gridRows[rIdx] && !gridRows[rIdx][cIdx]) {
        gridRows[rIdx][cIdx] = url;
      }
    });

    const compactRows = gridRows.filter((r) => Array.isArray(r) && r.some((cell) => (cell || '').trim() !== ''));
    return mapCsvRowsToBooks(compactRows);
  }

  async function init() {
    bindEvents();

    const rawSheetUrl = window.LIBRARY_CONFIG?.sheetCsvUrl;
    const xlsxUrl = toGoogleSheetXlsxUrl(rawSheetUrl);
    if (xlsxUrl) {
      try {
        state.books = await loadFromGoogleSheetXlsx(xlsxUrl);
      } catch (err) {
        console.warn('Không tải được Google Sheet XLSX, thử CSV:', err);
      }
    }

    const sheetUrl = toGoogleSheetCsvUrl(rawSheetUrl);
    if (state.books.length === 0 && sheetUrl) {
      try {
        state.books = await loadFromCsvUrl(sheetUrl);
      } catch (err) {
        console.warn('Không tải được Google Sheet CSV:', err);
      }
    }

    renderStats();
    renderBooks();
  }

  init();
})();
