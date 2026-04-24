const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── POST /bfhl ───────────────────────────────────────────────────────────────
app.post('/bfhl', (req, res) => {
  try {
    const { data } = req.body;
    if (!data || !Array.isArray(data)) {
      return res.status(400).json({ error: '"data" must be an array of strings.' });
    }
    res.json(processData(data));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ─── Core Processing Logic ───────────────────────────────────────────────────
function processData(data) {
  const invalidEntries = [];
  const validEdges = [];
  const seenEdges = new Set();
  const duplicateEdgesSet = new Set();

  // 1. Validate & de-duplicate
  for (const raw of data) {
    const trimmed = (typeof raw === 'string' ? raw : String(raw)).trim();
    const m = trimmed.match(/^([A-Z])->([A-Z])$/);

    if (!m || m[1] === m[2]) {               // invalid or self-loop
      invalidEntries.push(trimmed);
      continue;
    }

    const key = `${m[1]}->${m[2]}`;
    if (seenEdges.has(key)) {
      duplicateEdgesSet.add(key);
    } else {
      seenEdges.add(key);
      validEdges.push({ parent: m[1], child: m[2], key });
    }
  }

  // 2. Multi-parent filter (first parent wins)
  const childOf = {};            // child → parent
  const childrenOf = {};         // parent → [children]
  const keptEdges = [];

  for (const e of validEdges) {
    if (childOf[e.child] !== undefined) continue;   // silently discard
    childOf[e.child] = e.parent;
    (childrenOf[e.parent] ??= []).push(e.child);
    keptEdges.push(e);
  }

  // 3. Collect nodes that appear in kept edges
  const nodeSet = new Set();
  for (const e of keptEdges) { nodeSet.add(e.parent); nodeSet.add(e.child); }

  // 4. Union-Find for connected components
  const uf = {};
  const ufRank = {};
  for (const n of nodeSet) { uf[n] = n; ufRank[n] = 0; }

  function find(x) { return uf[x] === x ? x : (uf[x] = find(uf[x])); }
  function union(a, b) {
    const pa = find(a), pb = find(b);
    if (pa === pb) return;
    if (ufRank[pa] < ufRank[pb]) uf[pa] = pb;
    else if (ufRank[pa] > ufRank[pb]) uf[pb] = pa;
    else { uf[pb] = pa; ufRank[pa]++; }
  }
  for (const e of keptEdges) union(e.parent, e.child);

  // Group nodes by component, preserving input order
  const compOrder = [];          // ordered list of component representatives
  const compMap = {};            // representative → [nodes]
  for (const e of keptEdges) {
    for (const n of [e.parent, e.child]) {
      const rep = find(n);
      if (!compMap[rep]) { compMap[rep] = new Set(); compOrder.push(rep); }
      compMap[rep].add(n);
    }
  }

  // 5. Build hierarchies
  const hierarchies = [];
  for (const rep of compOrder) {
    const nodes = [...compMap[rep]];
    const roots = nodes.filter(n => childOf[n] === undefined);

    if (roots.length === 0) {
      // Pure cycle – all nodes are children
      const root = nodes.sort()[0];
      hierarchies.push({ root, tree: {}, has_cycle: true });
    } else {
      const root = roots.sort()[0];
      const tree = {};
      tree[root] = buildSubtree(root, childrenOf);
      hierarchies.push({ root, tree, depth: calcDepth(root, childrenOf) });
    }
  }

  // 6. Summary
  const trees = hierarchies.filter(h => !h.has_cycle);
  const cycles = hierarchies.filter(h => h.has_cycle);

  let largestRoot = '';
  let maxDepth = 0;
  for (const t of trees) {
    if (t.depth > maxDepth || (t.depth === maxDepth && t.root < largestRoot)) {
      maxDepth = t.depth;
      largestRoot = t.root;
    }
  }

  return {
    user_id: 'shabeeliqbalth_01052004',
    email_id: 'shabeeliqbal0@gmail.com',
    college_roll_number: 'RA2311026010924',
    hierarchies,
    invalid_entries: invalidEntries,
    duplicate_edges: [...duplicateEdgesSet],
    summary: {
      total_trees: trees.length,
      total_cycles: cycles.length,
      largest_tree_root: largestRoot
    }
  };
}

function buildSubtree(node, childrenOf) {
  const obj = {};
  for (const c of (childrenOf[node] || []).sort()) {
    obj[c] = buildSubtree(c, childrenOf);
  }
  return obj;
}

function calcDepth(node, childrenOf) {
  const kids = childrenOf[node] || [];
  if (kids.length === 0) return 1;
  return 1 + Math.max(...kids.map(k => calcDepth(k, childrenOf)));
}

// ─── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));

module.exports = app;
