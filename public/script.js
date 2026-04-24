/* ═══════════════════════════════════════════════════════════════════════════
   BFHL Node Analyzer — Frontend Logic
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
  const $ = id => document.getElementById(id);

  const nodeInput   = $('nodeInput');
  const submitBtn   = $('submitBtn');
  const clearBtn    = $('clearBtn');
  const exampleBtn  = $('exampleBtn');
  const errorMsg    = $('errorMsg');
  const resultsEl   = $('results');

  const EXAMPLE = 'A->B, A->C, B->D, C->E, E->F, X->Y, Y->Z, Z->X, P->Q, Q->R, G->H, G->H, G->I, hello, 1->2, A->';

  // API base URL – use current origin when served from the same server
  const API_BASE = window.location.origin;

  // ── Event listeners ──────────────────────────────────────────────────────
  submitBtn.addEventListener('click', handleSubmit);
  clearBtn.addEventListener('click', () => { nodeInput.value = ''; hideResults(); hideError(); });
  exampleBtn.addEventListener('click', () => { nodeInput.value = EXAMPLE; hideError(); });
  nodeInput.addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) handleSubmit(); });

  // ── Submit handler ───────────────────────────────────────────────────────
  async function handleSubmit() {
    hideError();
    const raw = nodeInput.value.trim();
    if (!raw) return showError('Please enter at least one node edge.');

    // Parse input – accept comma-separated or JSON array
    let data;
    if (raw.startsWith('[')) {
      try { data = JSON.parse(raw); } catch { return showError('Invalid JSON array.'); }
    } else {
      data = raw.split(',').map(s => s.trim()).filter(Boolean);
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/bfhl`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Server returned ${res.status}`);
      }
      const json = await res.json();
      renderResults(json);
    } catch (err) {
      showError(err.message || 'Failed to reach the API.');
    } finally {
      setLoading(false);
    }
  }

  // ── Render results ───────────────────────────────────────────────────────
  function renderResults(json) {
    resultsEl.hidden = false;

    // Summary strip
    const s = json.summary || {};
    $('summaryStrip').innerHTML = `
      ${stat(s.total_trees ?? 0, 'Trees')}
      ${stat(s.total_cycles ?? 0, 'Cycles')}
      ${stat(s.largest_tree_root || '–', 'Largest Root')}
      ${stat((json.invalid_entries || []).length, 'Invalid')}
      ${stat((json.duplicate_edges || []).length, 'Duplicates')}
    `;

    // Hierarchies
    const hierEl = $('hierarchies');
    hierEl.innerHTML = '';
    (json.hierarchies || []).forEach((h, i) => {
      const isCycle = !!h.has_cycle;
      const card = document.createElement('div');
      card.className = 'hier-card';
      card.style.animationDelay = `${i * 80}ms`;
      card.innerHTML = `
        <div class="hier-header">
          <div class="hier-root">
            <span class="root-badge ${isCycle ? 'cycle-badge' : 'tree-badge'}">${h.root}</span>
            <div>
              <div style="font-weight:600">Root: ${h.root}</div>
              <div class="hier-meta">${isCycle ? 'Cyclic group' : `Depth ${h.depth}`}</div>
            </div>
          </div>
          <div class="hier-tags">
            ${isCycle
              ? '<span class="tag tag-cycle">Cycle</span>'
              : `<span class="tag tag-tree">Tree</span><span class="tag tag-depth">Depth ${h.depth}</span>`
            }
          </div>
        </div>
        <div class="hier-body">${isCycle ? cyclePlaceholder() : renderTree(h.tree)}</div>
      `;
      hierEl.appendChild(card);
    });

    // Invalid entries
    $('invalidCard').innerHTML = `
      <h3><span class="dot dot-red"></span>Invalid Entries</h3>
      <div class="chip-list">${chipList(json.invalid_entries)}</div>
    `;

    // Duplicate edges
    $('duplicateCard').innerHTML = `
      <h3><span class="dot dot-yellow"></span>Duplicate Edges</h3>
      <div class="chip-list">${chipList(json.duplicate_edges)}</div>
    `;

    // Raw JSON
    $('rawJson').textContent = JSON.stringify(json, null, 2);

    // Scroll into view
    resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ── Tree rendering (recursive) ──────────────────────────────────────────
  function renderTree(obj) {
    if (!obj || typeof obj !== 'object') return '';
    const keys = Object.keys(obj);
    if (keys.length === 0) return '';

    let html = '';
    for (const key of keys) {
      const children = obj[key];
      const childKeys = Object.keys(children || {});
      html += `<div class="tree-node"><span class="node-label">${key}</span></div>`;
      if (childKeys.length > 0) {
        html += `<div class="tree-branch">${renderTree(children)}</div>`;
      }
    }
    return html;
  }

  function cyclePlaceholder() {
    return `<div class="cycle-placeholder">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6"/><path d="M2.5 22v-6h6"/><path d="M21.5 8A10 10 0 0 0 5.6 5.6"/><path d="M2.5 16a10 10 0 0 0 15.9 2.4"/></svg>
      <span>Cycle detected — no tree structure available</span>
    </div>`;
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  function stat(value, label) {
    return `<div class="stat-item"><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`;
  }

  function chipList(arr) {
    if (!arr || arr.length === 0) return '<span class="chip-empty">None</span>';
    return arr.map(v => `<span class="chip">${escHtml(v)}</span>`).join('');
  }

  function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function showError(msg) { errorMsg.textContent = msg; errorMsg.hidden = false; }
  function hideError() { errorMsg.hidden = true; }
  function hideResults() { resultsEl.hidden = true; }
  function setLoading(on) {
    submitBtn.disabled = on;
    submitBtn.querySelector('.btn-text').textContent = on ? 'Analyzing…' : 'Analyze';
    submitBtn.querySelector('.btn-loader').hidden = !on;
  }
})();
