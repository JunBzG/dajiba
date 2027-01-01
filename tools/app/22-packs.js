/* ==================================================================
   22-packs.js — V2.4.0 课程包存储、IndexedDB、SHA-256 与来源判定
      · 用户安装包（官方/社区/本地）保存在 IndexedDB；旧 qmb_banks_v1 迁移
      · 预装课程仍来自 bundle；卸载状态与覆盖包分开记录
      · 来源由安装渠道/Registry 决定，不读取包内自声明 origin/official
      · SHA-256 只做完整性/清单/去重，不做官方认证、不做签名、不钉死版本哈希
   ================================================================== */
const PACKS_DB = 'qmb_packs_v1';
const PACKS_STORE = 'packs';
const PACKS_FALLBACK = 'qmb_packs_fallback';
const OLD_BANKS_KEY = 'qmb_banks_v1';
const OLD_BANKS_BACKUP = 'qmb_banks_v1_backup';
const PACK_ORIGIN_LABEL = {
  bundled: '预装',
  'official-pack': '官方包',
  community: '社区',
  local: '本地',
  backup: '本地',
  unknown: '仅有存档',
};

let PACK_RECORDS = [];
let PACK_DB = null;
let PACK_DB_OK = false;
let PACK_DB_FAILED = false;
let PACK_MIGRATED_OLD = false;
let PACK_FLUSH = Promise.resolve();
let PACK_WRITE_CHAIN = Promise.resolve();

/* ---------------- SHA-256（同步、UTF-8），用于包清单与完整性 ---------------- */
function utf8Bytes(str){
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const out = [];
  for (let i = 0; i < str.length; i++){
    let cp = str.charCodeAt(i);
    if (cp >= 0xD800 && cp <= 0xDBFF && i + 1 < str.length){
      const lo = str.charCodeAt(i + 1);
      if (lo >= 0xDC00 && lo <= 0xDFFF){ cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00); i++; }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xC0 | (cp >> 6), 0x80 | (cp & 0x3F));
    else if (cp < 0x10000) out.push(0xE0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    else out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
  }
  return new Uint8Array(out);
}
function sha256HexBytes(bytes){
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const len = bytes.length;
  const total = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[len] = 0x80;
  // 64 位大端 bit 长度；JS 位运算只支持 32 位，高 32 位单独处理
  const highBits = Math.floor(len / 0x20000000); // 2^32 bits / 8 = 2^29 bytes
  const lowBits = (len * 8) >>> 0;
  buf[total - 8] = (highBits >>> 24) & 0xFF;
  buf[total - 7] = (highBits >>> 16) & 0xFF;
  buf[total - 6] = (highBits >>> 8) & 0xFF;
  buf[total - 5] = highBits & 0xFF;
  buf[total - 4] = (lowBits >>> 24) & 0xFF;
  buf[total - 3] = (lowBits >>> 16) & 0xFF;
  buf[total - 2] = (lowBits >>> 8) & 0xFF;
  buf[total - 1] = lowBits & 0xFF;
  const W = new Array(64);
  for (let off = 0; off < total; off += 64){
    for (let i = 0; i < 16; i++){
      W[i] = ((buf[off + i * 4] << 24) | (buf[off + i * 4 + 1] << 16) | (buf[off + i * 4 + 2] << 8) | buf[off + i * 4 + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++){
      const s0 = (((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^ ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^ (W[i - 15] >>> 3)) >>> 0;
      const s1 = (((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^ ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^ (W[i - 2] >>> 10)) >>> 0;
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++){
      const S1 = (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = (((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map(x => ('00000000' + x.toString(16)).slice(-8)).join('');
}
function sha256Hex(str){ return sha256HexBytes(utf8Bytes(String(str))); }
function stableStringify(v){
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  if (typeof v === 'object'){
    const keys = Object.keys(v).filter(k => v[k] !== undefined).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }
  return 'null';
}
function packCanonicalBody(pack){
  const body = {};
  Object.keys(pack || {}).forEach(k => { if (k !== 'sha256') body[k] = pack[k]; });
  return body;
}
function packSha256(pack){ return sha256Hex(stableStringify(packCanonicalBody(pack))); }
function packSizeOf(pack){ return utf8Bytes(JSON.stringify(packCanonicalBody(pack))).length; }
function packShaValid(v){ return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v); }

/* ---------------- IndexedDB 基础 ---------------- */
function idbOpen(){
  return new Promise(resolve => {
    if (typeof indexedDB === 'undefined'){ resolve(false); return; }
    let req;
    try{ req = indexedDB.open(PACKS_DB, 1); }
    catch(e){ resolve(false); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PACKS_STORE)) db.createObjectStore(PACKS_STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => { PACK_DB = req.result; PACK_DB_OK = true; resolve(true); };
    req.onerror = () => { PACK_DB_FAILED = true; resolve(false); };
    req.onblocked = () => { PACK_DB_FAILED = true; resolve(false); };
  });
}
function idbGetAllPacks(){
  return new Promise(resolve => {
    if (!PACK_DB_OK || !PACK_DB){ resolve([]); return; }
    try{
      const tx = PACK_DB.transaction(PACKS_STORE, 'readonly');
      const req = tx.objectStore(PACKS_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    }catch(e){ resolve([]); }
  });
}
function idbPutPack(rec){
  return new Promise(resolve => {
    if (!PACK_DB_OK || !PACK_DB){ resolve(false); return; }
    try{
      const tx = PACK_DB.transaction(PACKS_STORE, 'readwrite');
      tx.objectStore(PACKS_STORE).put(rec);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    }catch(e){ resolve(false); }
  });
}
function idbDeletePack(id){
  return new Promise(resolve => {
    if (!PACK_DB_OK || !PACK_DB){ resolve(true); return; }
    try{
      const tx = PACK_DB.transaction(PACKS_STORE, 'readwrite');
      tx.objectStore(PACKS_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    }catch(e){ resolve(false); }
  });
}

/* ---------------- 记录归一化 / 旧包转换 ---------------- */
function normalizePackRecord(rec){
  if (!rec || typeof rec !== 'object') return null;
  const course = rec.course;
  if (!course || typeof course !== 'object' || Array.isArray(course)) return null;
  const id = String(course.id || rec.id || '');
  if (!id || !Array.isArray(rec.questions)) return null;
  const knowledge = (rec.knowledge && typeof rec.knowledge === 'object' && !Array.isArray(rec.knowledge)) ? rec.knowledge
    : ((course.knowledge && typeof course.knowledge === 'object' && !Array.isArray(course.knowledge)) ? course.knowledge : {});
  return {
    id,
    origin: ['official-pack', 'community', 'local', 'backup'].includes(rec.origin) ? rec.origin : 'local',
    packVersion: String(rec.packVersion || course.version || '1.0.0'),
    updatedAt: String(rec.updatedAt || course.updatedAt || ''),
    author: String(rec.author || course.author || ''),
    authorUrl: String(rec.authorUrl || course.authorUrl || ''),
    license: String(rec.license || course.license || ''),
    credits: String(rec.credits || course.credits || ''),
    homepage: String(rec.homepage || course.homepage || ''),
    changelog: String(rec.changelog || course.changelog || course.desc || ''),
    minAppVersion: String(rec.minAppVersion || course.minAppVersion || '2.4.0'),
    packFormatVersion: Number(rec.packFormatVersion || course.packFormatVersion || 2),
    formatVersion: Number(rec.formatVersion || 2),
    sha256: packShaValid(rec.sha256) ? rec.sha256 : '',
    size: Number(rec.size) || 0,
    installedAt: Number(rec.installedAt || Date.now()),
    sourceUrl: String(rec.sourceUrl || ''),
    registryId: String(rec.registryId || ''),
    course,
    questions: rec.questions,
    knowledge,
  };
}
function packObjToRecord(obj, opts){
  opts = opts || {};
  const rawCourse = obj.course || {};
  const course = Object.assign({}, rawCourse);
  const knowledge = obj.knowledge && typeof obj.knowledge === 'object' ? obj.knowledge
    : ((rawCourse.knowledge && typeof rawCourse.knowledge === 'object') ? rawCourse.knowledge : {});
  if (!course.knowledge && Object.keys(knowledge).length) course.knowledge = knowledge;
  return normalizePackRecord({
    id: rawCourse.id,
    origin: opts.origin || 'local',
    packVersion: obj.packVersion || rawCourse.version || '1.0.0',
    updatedAt: obj.updatedAt || rawCourse.updatedAt || '',
    author: obj.author || rawCourse.author || '',
    authorUrl: obj.authorUrl || rawCourse.authorUrl || '',
    license: obj.license || rawCourse.license || '',
    credits: obj.credits || rawCourse.credits || '',
    homepage: obj.homepage || rawCourse.homepage || '',
    changelog: obj.changelog || rawCourse.changelog || '',
    minAppVersion: obj.minAppVersion || rawCourse.minAppVersion || '',
    packFormatVersion: obj.packFormatVersion || rawCourse.packFormatVersion || 2,
    formatVersion: obj.formatVersion || 2,
    sha256: opts.sha256 || packSha256(obj),
    size: opts.size || packSizeOf(obj),
    installedAt: Date.now(),
    sourceUrl: opts.sourceUrl || '',
    registryId: opts.registryId || '',
    course,
    questions: obj.questions,
    knowledge,
  });
}
function legacyBankToPack(p){
  // 旧 qmb_banks_v1 的记录：{format, formatVersion:1, course, questions, importedAt}
  const obj = { format: 'qmb-bank', formatVersion: 1, course: p.course, questions: p.questions };
  const rec = packObjToRecord(obj, { origin: 'local', packVersion: '1.0.0', updatedAt: '', sourceUrl: '' });
  if (rec) rec.legacyMigrated = true;
  return rec;
}
function packRecordToObject(rec){
  const course = Object.assign({}, rec.course);
  if (!course.knowledge && rec.knowledge && Object.keys(rec.knowledge).length) course.knowledge = rec.knowledge;
  const pack = {
    format: 'qmb-bank',
    formatVersion: Number(rec.formatVersion) || 2,
    packVersion: rec.packVersion || '1.0.0',
    updatedAt: rec.updatedAt || '',
    author: rec.author || '',
    authorUrl: rec.authorUrl || '',
    license: rec.license || '',
    homepage: rec.homepage || '',
    credits: rec.credits || '',
    changelog: rec.changelog || '',
    minAppVersion: rec.minAppVersion || '',
    packFormatVersion: Number(rec.packFormatVersion) || 2,
    course,
    questions: rec.questions,
  };
  pack.sha256 = packSha256(pack);
  return pack;
}
function packObjectForCourse(c){
  if (!c) return null;
  const rec = packRecordOf(c.id);
  if (rec) return packRecordToObject(rec);
  if (c.origin === 'bundled'){
    const b = bundledPackFor(c.id);
    if (b) return b;
  }
  return courseToPack(c);
}
function stripRuntimeQuestionFields(q){
  const out = {};
  Object.keys(q || {}).forEach(k => { if (k !== 'isCode') out[k] = q[k]; });
  return out;
}
function courseToPack(c, knowledgeOverride){
  if (!c) return null;
  const meta = {};
  ['id','name','short','icon','color','desc','credits','author','authorUrl','license','homepage','order','updatedAt','version','minAppVersion','packFormatVersion','changelog','exam','dirs','idAliases','propositions'].forEach(k => {
    if (c[k] !== undefined) meta[k] = c[k];
  });
  meta.knowledge = (knowledgeOverride && typeof knowledgeOverride === 'object') ? knowledgeOverride : (knowledgeFor(c) || {});
  const pack = {
    format: 'qmb-bank',
    formatVersion: 2,
    packVersion: c.version || '1.0.0',
    updatedAt: c.updatedAt || '',
    author: c.author || '',
    authorUrl: c.authorUrl || '',
    license: c.license || '',
    homepage: c.homepage || '',
    credits: c.credits || '',
    changelog: c.changelog || '',
    minAppVersion: c.minAppVersion || APP_VERSION,
    packFormatVersion: Number(c.packFormatVersion) || 2,
    course: meta,
    questions: (c.qs || []).map(stripRuntimeQuestionFields),
  };
  pack.sha256 = packSha256(pack);
  return pack;
}

/* ---------------- 旧 localStorage 包迁移 ---------------- */
function readOldBanks(){
  try{
    const raw = safeGet(OLD_BANKS_KEY);
    if (!raw) return [];
    const obj = JSON.parse(raw);
    const arr = Array.isArray(obj && obj.packages) ? obj.packages : (Array.isArray(obj) ? obj : []);
    return arr.filter(p => p && p.course && typeof p.course === 'object' && Array.isArray(p.questions));
  }catch(e){ return []; }
}
function fallbackRead(){
  try{
    const raw = safeGet(PACKS_FALLBACK);
    if (!raw) return [];
    const obj = JSON.parse(raw);
    return Array.isArray(obj && obj.packages) ? obj.packages : [];
  }catch(e){ return []; }
}
function fallbackWrite(){
  const raw = JSON.stringify({ v: 1, packages: PACK_RECORDS });
  const ok = safeSet(PACKS_FALLBACK, raw);
  if (!ok && typeof notify === 'function') notify('本地存储空间不足：课程包未能完整保存', 'error', { duration: 4000 });
  return ok;
}

/* ---------------- 启动加载 + 迁移 ---------------- */
async function initPackStore(){
  const ok = await idbOpen();
  if (ok){
    const recs = await idbGetAllPacks();
    PACK_RECORDS = recs.map(normalizePackRecord).filter(Boolean);
    // 旧 qmb_banks_v1：首次升级迁移到 IndexedDB；旧键保持原样并写备份键
    const old = readOldBanks();
    if (old.length){
      let changed = 0;
      old.forEach(p => {
        const rec = legacyBankToPack(p);
        if (!rec) return;
        if (!PACK_RECORDS.some(r => r.id === rec.id)){
          PACK_RECORDS.push(rec);
          changed++;
        }
      });
      if (changed){
        PACK_MIGRATED_OLD = true;
        try{ safeSet(OLD_BANKS_BACKUP, safeGet(OLD_BANKS_KEY)); }catch(e){}
        for (const rec of PACK_RECORDS) await idbPutPack(rec);
      }
    }
  } else {
    // IndexedDB 不可用：保留本地回退存储；旧包也转入回退
    PACK_RECORDS = fallbackRead().map(normalizePackRecord).filter(Boolean);
    const old = readOldBanks();
    if (old.length){
      old.forEach(p => {
        const rec = legacyBankToPack(p);
        if (rec && !PACK_RECORDS.some(r => r.id === rec.id)) PACK_RECORDS.push(rec);
      });
      PACK_MIGRATED_OLD = true;
      fallbackWrite();
    }
  }
  PACK_RECORDS.sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

function flushPacks(){
  return PACK_WRITE_CHAIN.catch(() => {});
}
function persistPackRecord(rec, remove){
  PACK_WRITE_CHAIN = PACK_WRITE_CHAIN.then(async () => {
    if (PACK_DB_OK){
      let ok = false;
      try{ ok = remove ? await idbDeletePack(rec.id) : await idbPutPack(rec); }catch(e){ ok = false; }
      if (ok) return true;
      // IDB 写入失败：切换回退存储并提示
      PACK_DB_OK = false;
      PACK_DB_FAILED = true;
      if (typeof notify === 'function') notify('IndexedDB 写入失败，已回退到本地存储', 'warn', { duration: 3500 });
    }
    return fallbackWrite();
  }).catch(() => {});
  return PACK_WRITE_CHAIN;
}
function setPackRecords(list){
  PACK_RECORDS = list.map(normalizePackRecord).filter(Boolean);
  PACK_RECORDS.sort((a, b) => String(a.id).localeCompare(String(b.id)));
}
function packRecordOf(id){ return PACK_RECORDS.find(r => r.id === id) || null; }
function packIds(){ return PACK_RECORDS.map(r => r.id); }
function isOfficialOrigin(origin){ return origin === 'official-pack'; }
function originLabelForCourse(c){
  if (!c) return '';
  if (c.bundled && c.overridden) return '覆盖内置';
  if (c.origin === 'bundled') return '预装';
  if (c.origin === 'official-pack') return '官方包';
  if (c.origin === 'community') return '社区';
  if (c.origin === 'local') return '本地';
  return c.origin || '';
}
function originBadgeForCourse(c){
  if (!c) return '';
  const lb = originLabelForCourse(c);
  const cls = c.bundled && c.overridden ? 'warn' : (c.origin === 'bundled' ? 'brand' : (c.origin === 'official-pack' ? 'ok' : 'neutral'));
  return '<span class="badge ' + cls + ' origin-badge" data-origin="' + esc(c.origin || '') + '" data-bundled="' + (c.bundled ? '1' : '0') + '" data-overridden="' + (c.overridden ? '1' : '0') + '">' + esc(lb) + '</span>';
}

/* ---------------- 课程安装 / 卸载 / 恢复（纯数据操作；UI 流程在 85-catalog.js） ---------------- */
function bundledPackFor(id){
  const b = BUILTIN.find(x => x.id === id);
  if (!b) return null;
  const c = normalizeCourse(b, { origin: 'bundled', bundled: true });
  return courseToPack(c, BUILTIN_KNOWLEDGE[id] || {});
}
function appendCourseOrder(id){
  if (!S.set.courseOrder || !Array.isArray(S.set.courseOrder)) S.set.courseOrder = [];
  if (S.set.courseOrder.indexOf(id) < 0) S.set.courseOrder.push(id);
}
function removeFromCourseOrder(id){
  if (!Array.isArray(S.set.courseOrder)) return;
  S.set.courseOrder = S.set.courseOrder.filter(x => x !== id);
}
function removeFromRemovedBundled(id){
  S.set.removedBundled = (Array.isArray(S.set.removedBundled) ? S.set.removedBundled : []).filter(x => x !== id);
}
function addToRemovedBundled(id){
  const ids = Array.isArray(S.set.removedBundled) ? S.set.removedBundled : [];
  if (ids.indexOf(id) < 0) S.set.removedBundled = ids.concat([id]);
}
function manifestFromPack(pack, extra){
  const course = pack.course || {};
  extra = extra || {};
  return {
    id: course.id || extra.id,
    title: course.name || course.id || extra.id,
    version: pack.packVersion || course.version || extra.version || '',
    origin: extra.origin || pack.origin || 'unknown',
    sha256: pack.sha256 || extra.sha256 || '',
    updatedAt: pack.updatedAt || course.updatedAt || '',
    author: pack.author || course.author || '',
    authorUrl: pack.authorUrl || course.authorUrl || '',
    license: pack.license || course.license || '',
    download: extra.download || '',
  };
}
function manifestForCourse(c){
  if (!c) return null;
  const rec = packRecordOf(c.id);
  if (rec){
    const pack = packRecordToObject(rec);
    return manifestFromPack(pack, { origin: rec.origin, download: rec.sourceUrl || '' });
  }
  if (c.origin === 'bundled'){
    const pack = bundledPackFor(c.id);
    if (pack) return manifestFromPack(pack, { origin: 'bundled' });
  }
  const pack = courseToPack(c);
  if (pack) return manifestFromPack(pack, { origin: c.origin || 'local' });
  return null;
}
function upsertGhostManifest(manifest){
  if (!manifest || !manifest.id) return;
  S.packs = Array.isArray(S.packs) ? S.packs : [];
  S.packs = S.packs.filter(p => p && p.id !== manifest.id).concat([manifest]);
}
function removeGhostManifest(id){
  S.packs = (Array.isArray(S.packs) ? S.packs : []).filter(p => p && p.id !== id);
}
function refreshAfterInstallChange(){
  buildCatalog();
  applyCourseOrder();
  // 当前课程被删/无课程时自动切到新第一门；有课程时不自动切换
  const before = S.course;
  syncCurrentCourse();
  if (before !== S.course) clearRoundsOnScopeChange();
  ensureDefaultLists();
  if (typeof ensureExamState === 'function') ensureExamState();
  save(true);
}
/** 安装/更新一个课程包（obj 已经校验）。来源由调用渠道传入，不信任包内自声明。 */
function installPackObject(obj, opts){
  opts = opts || {};
  const v = validateBankPackage(obj);
  if (!v.ok) return Object.assign({}, v, { installed: false });
  const origin = ['official-pack', 'community', 'local', 'backup'].includes(opts.origin) ? opts.origin : 'local';
  const rec = packObjToRecord(obj, {
    origin,
    sourceUrl: opts.sourceUrl || '',
    registryId: opts.registryId || '',
    sha256: packSha256(obj),
    size: opts.size || packSizeOf(obj),
  });
  if (!rec) return Object.assign({}, v, { ok: false, errors: ['课程包无法生成安装记录'], installed: false });
  const actualSha = packSha256(obj);
  if (opts.expectedSha && opts.verifySha && actualSha !== opts.expectedSha){
    return Object.assign({}, v, { ok: false, errors: ['课程包完整性校验失败：SHA-256 与 Registry 不一致，未安装'], installed: false, integrity: true });
  }
  const cid = rec.id;
  const bundled = BUILTIN.find(b => b.id === cid);
  const bundledPack = bundled ? bundledPackFor(cid) : null;
  const sameAsBundled = !!(bundledPack && actualSha === bundledPack.sha256);
  if (sameAsBundled){
    // 手工/备份/在线拿到的内容与预装完全一致：按预装恢复，不生成覆盖包
    const hadOverride = !!packRecordOf(cid);
    if (hadOverride){
      setPackRecords(PACK_RECORDS.filter(r => r.id !== cid));
      persistPackRecord({ id: cid }, true);
    }
    removeFromRemovedBundled(cid);
    removeGhostManifest(cid);
    appendCourseOrder(cid);
    refreshAfterInstallChange();
    return Object.assign({}, v, { ok: true, installed: true, restoredBundled: true, replacedBundled: !!bundled, alreadyBundled: !hadOverride, origin: 'bundled', record: null });
  }
  const existing = packRecordOf(cid);
  // 同 id 同内容重复安装：只更新记录与来源，不重复追加
  const sameExisting = !!(existing && existing.sha256 === actualSha);
  setPackRecords(PACK_RECORDS.filter(r => r.id !== cid).concat([Object.assign({}, rec, {
    origin,
    sha256: actualSha,
    size: opts.size || rec.size || packSizeOf(obj),
    installedAt: existing ? existing.installedAt : rec.installedAt,
    sourceUrl: opts.sourceUrl || '',
    registryId: opts.registryId || '',
  })]));
  persistPackRecord(PACK_RECORDS.find(r => r.id === cid));
  removeFromRemovedBundled(cid);
  removeGhostManifest(cid);
  appendCourseOrder(cid);
  refreshAfterInstallChange();
  return Object.assign({}, v, {
    ok: true, installed: true, replacedBundled: !!bundled, overridden: !!bundled,
    updated: !!existing && !sameExisting, alreadyInstalled: sameExisting,
    origin: bundled ? 'override' : origin, record: packRecordOf(cid),
  });
}
/** 卸载课程：移除安装记录/标记预装已卸载；进度、错题、收藏、笔记、列表、日志全部保留。 */
function uninstallCourse(id){
  const c = COURSE_MAP[id];
  if (!c) return false;
  const bundled = BUILTIN.some(b => b.id === id);
  const manifest = manifestForCourse(c);
  const rec = packRecordOf(id);
  if (rec){
    setPackRecords(PACK_RECORDS.filter(r => r.id !== id));
    persistPackRecord({ id }, true);
  }
  if (bundled) addToRemovedBundled(id);
  removeFromCourseOrder(id);
  if (manifest && (S.progress || S.fav || S.lists || S.exam || S.examDynamic || S.history || S.historyDynamic)) upsertGhostManifest(manifest);
  buildCatalog();
  applyCourseOrder();
  const wasCurrent = S.course === id;
  if (wasCurrent){
    S.course = COURSES[0] ? COURSES[0].id : '';
    clearRoundsOnScopeChange();
    // 当前课程被卸载：取消该课程当前模考会话（保留历史报告）
    const pending = typeof readExamSession === 'function' ? readExamSession() : null;
    if (pending && pending.course === id && typeof clearExamSession === 'function') clearExamSession();
    if (state) { state.examReport = null; if (state.search) state.search.picked = {}; }
  }
  ensureDefaultLists();
  if (typeof ensureExamState === 'function' && S.course) ensureExamState();
  save(true);
  return true;
}
/** 恢复预装：移除同 id 覆盖包，重新启用 bundle 课程；已有进度按题号恢复。 */
function restoreBundledCourse(id){
  if (!BUILTIN.some(b => b.id === id)) return false;
  if (packRecordOf(id)){
    setPackRecords(PACK_RECORDS.filter(r => r.id !== id));
    persistPackRecord({ id }, true);
  }
  removeFromRemovedBundled(id);
  removeGhostManifest(id);
  appendCourseOrder(id);
  refreshAfterInstallChange();
  return true;
}
/** 仅移除覆盖包、恢复内置（与“恢复预装”相同的数据路径；保留当前排序位置）。 */
function removeOverrideRestoreBundled(id){ return restoreBundledCourse(id); }
