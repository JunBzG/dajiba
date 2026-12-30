/* ---------------------------------------------------------------
   数据模型：题型 / kind / 得分点
   由 tools/build.py 在 app.js 之前拼接，仍然是单文件全局脚本。
   --------------------------------------------------------------- */
const TYPE_LABEL = {
  single: '单选', multi: '多选', judge: '判断',
  fill: '填空', calc: '计算', short: '综合'
};
const TYPE_ORDER = ['single', 'multi', 'judge', 'fill', 'calc', 'short'];
const KIND_LABEL = { short: '简答', material: '材料', essay: '论述', proof: '证明' };

function typeOptions(course){
  const base = typesOf(course);
  const kinds = { short: 0, material: 0, essay: 0, proof: 0 };
  course.qs.forEach(q => {
    if (q.type === 'short') kinds[q.kind || 'short'] = (kinds[q.kind || 'short'] || 0) + 1;
  });
  const hasKind = kinds.material + kinds.essay + kinds.short + kinds.proof > 0 && course.qs.some(q => q.type === 'short' && q.kind);
  if (!hasKind) return base.map(t => ({ ...t, label: TYPE_LABEL[t.k] }));
  return base.filter(t => t.k !== 'short')
    .concat(['short', 'material', 'essay', 'proof'].filter(k => kinds[k]).map(k => ({ k, n: kinds[k], label: KIND_LABEL[k] })));
}
function typesOf(course){
  const seen = {};
  course.qs.forEach(q => { seen[q.type] = (seen[q.type] || 0) + 1; });
  return TYPE_ORDER.filter(t => seen[t]).map(t => ({ k: t, n: seen[t] }));
}
function customTypes(c){
  const hasKind = c.qs.some(q => q.type === 'short' && q.kind);
  const base = [
    { key: 'single', type: 'single', label: '单选', pts: 1 },
    { key: 'multi', type: 'multi', label: '多选', pts: 3 },
    { key: 'judge', type: 'judge', label: '判断', pts: 1 },
    { key: 'fill', type: 'fill', label: '填空', pts: 1 },
    { key: 'calc', type: 'calc', label: '计算', pts: 3 },
  ];
  if (hasKind){
    const defs = [
      { key: 'short', type: 'short', kind: 'short', label: '简答', pts: 2 },
      { key: 'material', type: 'short', kind: 'material', label: '材料', pts: 5 },
      { key: 'essay', type: 'short', kind: 'essay', label: '论述', pts: 10 },
      { key: 'proof', type: 'short', kind: 'proof', label: '证明', pts: 6 },
    ];
    return base.concat(defs.filter(d => c.qs.some(q => q.type === 'short' && (q.kind || 'short') === d.kind)));
  }
  return base.concat([{ key: 'short', type: 'short', label: '综合', pts: 3 }]);
}
function pointList(q){ return Array.isArray(q && q.points) ? q.points : []; }
function pointCoverage(q, sel){
  const pts = pointList(q);
  const total = pts.reduce((a, p) => a + (Number(p.weight) || 1), 0);
  if (!total) return 0;
  const got = pts.reduce((a, p, i) => a + ((sel || []).indexOf(i) >= 0 ? (Number(p.weight) || 1) : 0), 0);
  return Math.max(0, Math.min(1, got / total));
}
function pointStars(pct){
  const n = Math.max(0, Math.min(3, Math.round(pct * 3)));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}
