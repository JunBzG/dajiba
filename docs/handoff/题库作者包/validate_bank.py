#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""题库作者侧独立校验器（无仓库依赖，仅 Python 3 标准库）。

用法：
  # 完整课程包（qmb-bank，formatVersion 1 或 2；V2.4.0 默认 2）
  python3 validate_bank.py sample-bank.json --strict --stats

  # 课程目录（沿用旧作者包 / 交维护方入库）
  python3 validate_bank.py --course courses/math-analysis --strict --stats
  python3 validate_bank.py --course courses/math-analysis --files a.json b.json

  # 只校验元数据（不校验题目）
  python3 validate_bank.py course.meta.template.json --meta-only
  python3 validate_bank.py course.template.json --meta-only

  # sha256：计算 / 写回（完整包文件）
  python3 validate_bank.py sample-bank.json --sha256
  python3 validate_bank.py my-bank.json --write-sha

检查：format/formatVersion、包与课程元数据（版本/日期/URL/许可/sha 格式等）、course 基础字段/
dirs/blueprint/knowledge、题目必填字段、六种题型、ID/前缀/连续（课程目录模式）、题干重复、
要点/答案、fill 判分边界、图片/HTML/脚本/SVG/PDF 禁用字段与文本、< > 警告等。
sha256 仅做完整性提示：格式不对报错；与内容不一致只警告、不拒绝。
不检查：LaTeX 实际渲染、数学答案正确性、题意完整性（需人工/维护方验收）。
"""
import argparse
import datetime
import glob
import hashlib
import json
import os
import re
import sys
from urllib.parse import urlparse

PACK_FORMAT = 'qmb-bank'
MAX_PACK_BYTES = 3 * 1024 * 1024
MAX_QUESTIONS = 3000
TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}
KINDS = {'short', 'material', 'essay', 'proof'}
ID_RE = re.compile(r'^[a-z][a-z0-9]{0,3}-\d{3}$')          # 课程目录/内置作者约定：1–4 位前缀 + 3 位编号
PACK_ID_RE = re.compile(r'^[a-z][a-z0-9]{0,5}-\d{3,4}$')  # 完整包（与 App 导入一致）：1–6 位前缀 + 3–4 位编号
PH_RE = re.compile(r'\{\{(\d+)\}\}')
IMAGE_KEYS = {
    'image', 'images', 'img', 'svg', 'figure', 'figures', 'picture', 'photo',
    'png', 'jpg', 'jpeg', 'html', 'script', 'scripts', 'pdf', 'iframe', 'base64',
}
HTML_RE = re.compile(r'</?[a-zA-Z][^>]*>')
FORBIDDEN_RE = re.compile(
    r'<\s*(?:script|svg|iframe|img|style|object|embed)\b'
    r'|data:\s*(?:image|application/pdf|application/octet-stream)\s*[/;]'
    r'|javascript\s*:',
    re.I,
)
SYMBOL_HINTS = ('\\', '$', '∫', '∑', '√', 'π', 'lim', 'sin', 'cos', 'tan', 'ln', 'e^')
DATE_RE = re.compile(r'^\d{4}-\d{2}-\d{2}$')
# 与 App 的 PACK_VER_RE 对齐：X.Y 或 X.Y.Z，可带 -pre/+build 后缀
VERSION_RE = re.compile(r'^\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.-]+)?$')
HEX64_RE = re.compile(r'^[0-9a-fA-F]{64}$')
META_TEXT_MAX = 2000
SELF_CLAIM_KEYS = ('origin', 'official', 'isOfficial', 'is_official', 'verified', 'trusted', 'signature', 'signed')
PACK_META_URL_KEYS = ('authorUrl', 'homepage')
COURSE_META_URL_KEYS = ('authorUrl', 'homepage')


def is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def present(obj, key):
    return key in obj and obj[key] is not None


def _reject_json_constant(name):
    raise ValueError(f'JSON 不允许 {name}（非标准 JSON）')


def load_json(path, errs):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f, parse_constant=_reject_json_constant)
    except Exception as e:  # noqa: BLE001
        errs.append(f'{os.path.basename(path)}: JSON 解析失败：{e}')
        return None


def write_json(path, data):
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')


def canonical_sha256(obj):
    """去掉顶层 sha256 后，按 sort_keys + 紧凑分隔符序列化 UTF-8 再哈希。"""
    clone = dict(obj)
    clone.pop('sha256', None)
    raw = json.dumps(clone, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    return hashlib.sha256(raw).hexdigest()


def check_date(val, where, errs):
    if not isinstance(val, str) or not DATE_RE.match(val):
        errs.append(f'{where} 需为 YYYY-MM-DD 字符串（当前 {val!r}）')
        return
    try:
        datetime.date.fromisoformat(val)
    except ValueError:
        errs.append(f'{where} 不是有效日期：{val!r}')


def check_url(val, where, errs):
    if not isinstance(val, str) or not val.strip():
        errs.append(f'{where} 需为 http(s) URL 字符串（当前 {val!r}）')
        return
    try:
        u = urlparse(val.strip())
        if u.scheme in ('http', 'https') and u.netloc:
            return
    except Exception:  # noqa: BLE001
        pass
    errs.append(f'{where} 需为 http(s) URL（当前 {val!r}）')


def check_version(val, where, errs):
    if not isinstance(val, str) or not val.strip():
        errs.append(f'{where} 需为非空版本字符串（如 "1.0.0"）')
        return
    if not VERSION_RE.match(val):
        errs.append(f'{where} 需为版本号（如 "1.0.0" 或 "1.0"，可带 -pre/+build；当前 {val!r}）')


def check_text_field(val, where, errs, warns, hint='内容'):
    if not isinstance(val, str):
        errs.append(f'{where} 需为字符串（当前类型 {type(val).__name__}）')
        return
    if len(val) > META_TEXT_MAX:
        errs.append(f'{where} 过长（{len(val)} 字，上限 {META_TEXT_MAX} 字）')
    if not val.strip():
        warns.append(f'{where} 为空字符串，建议填写{hint}或省略该字段')


def check_url_field(meta, key, where, errs, url_keys):
    if key in url_keys and present(meta, key):
        check_url(meta[key], f'{where}.{key}', errs)


def check_self_claims(meta, where, warns):
    for k in SELF_CLAIM_KEYS:
        if k in meta:
            warns.append(
                f'{where}含自声明字段 {k!r}；来源由安装渠道/Registry 判定，包内 self-claim 不被采信'
                '（离线手工导入=本地/未验证）'
            )


def validate_pack_meta(meta, errs, warns):
    check_self_claims(meta, '包顶层', warns)
    if present(meta, 'packVersion'):
        check_version(meta['packVersion'], '包顶层 packVersion', errs)
    if present(meta, 'updatedAt'):
        check_date(meta['updatedAt'], '包顶层 updatedAt', errs)
    for k in ('author', 'license', 'credits'):
        if present(meta, k):
            check_text_field(meta[k], f'包顶层 {k}', errs, warns, '作者/许可/致谢信息')
    for k in PACK_META_URL_KEYS:
        if present(meta, k):
            check_url(meta[k], f'包顶层 {k}', errs)
    if present(meta, 'changelog'):
        cl = meta['changelog']
        if isinstance(cl, str):
            if len(cl) > META_TEXT_MAX:
                errs.append(f'包顶层 changelog 过长（{len(cl)} 字，上限 {META_TEXT_MAX} 字）')
            elif not cl.strip():
                warns.append('包顶层 changelog 为空字符串，建议填写更新摘要或省略该字段')
        elif isinstance(cl, dict):
            cl_len = len(json.dumps(cl, ensure_ascii=False))
            if cl_len > META_TEXT_MAX:
                errs.append(f'包顶层 changelog 序列化后过长（{cl_len} 字，上限 {META_TEXT_MAX} 字；建议用字符串）')
        else:
            errs.append('包顶层 changelog 需为字符串或对象（建议字符串）')
    if present(meta, 'minAppVersion'):
        check_version(meta['minAppVersion'], '包顶层 minAppVersion', errs)
    if present(meta, 'packFormatVersion'):
        pfv = meta['packFormatVersion']
        if not is_int(pfv) or pfv < 1:
            errs.append(f'包顶层 packFormatVersion 需为正整数（当前 V2.4.0 约定为 2；当前 {pfv!r}）')
        elif pfv > 2:
            errs.append(f'包顶层 packFormatVersion={pfv} 高于当前支持（最高 2）；请升级 App 后再使用')
        elif pfv != 2:
            warns.append(f'包顶层 packFormatVersion={pfv}；V2.4.0 当前格式为 2，旧格式可能不被新 App 的全部能力支持')
    if present(meta, 'sha256'):
        s = meta['sha256']
        if not isinstance(s, str) or not HEX64_RE.match(s):
            errs.append('包顶层 sha256 需为 64 位十六进制字符串（可选；仅完整性记录，不是官方认证）')


def validate_course_meta(meta, errs, warns):
    """校验 course 内 V2.4.0 新增的可选元数据；缺省不报错。"""
    check_self_claims(meta, 'course ', warns)
    if present(meta, 'updatedAt'):
        check_date(meta['updatedAt'], 'course.updatedAt', errs)
    if present(meta, 'version'):
        check_version(meta['version'], 'course.version', errs)
    for k in ('author', 'license', 'credits'):
        if present(meta, k):
            check_text_field(meta[k], f'course.{k}', errs, warns, '作者/许可/致谢信息')
    for k in COURSE_META_URL_KEYS:
        if present(meta, k):
            check_url(meta[k], f'course.{k}', errs)
    if present(meta, 'idAliases'):
        aliases = meta['idAliases']
        if not isinstance(aliases, dict):
            errs.append('course.idAliases 需为对象（旧题号 → 新题号）；不需要时请省略')
        else:
            for old, new in aliases.items():
                if not isinstance(old, str) or not old.strip() or not isinstance(new, str) or not new.strip():
                    errs.append(f'course.idAliases 的键和值都需为非空题号字符串（当前 {old!r} → {new!r}）')
                    continue
                if old == new:
                    errs.append(f'course.idAliases 不能自指：{old!r}')
                elif new in aliases:
                    errs.append(f'course.idAliases 不能链式映射：{old!r} → {new!r} → {aliases[new]!r}')
                if not PACK_ID_RE.match(old) or not PACK_ID_RE.match(new):
                    warns.append(f'course.idAliases 题号建议为 xx-001 形式（当前 {old!r} → {new!r}）')


def validate_course(meta, errs, warns):
    if not isinstance(meta, dict):
        errs.append('course.json 顶层必须是对象')
        return {}
    for k in ('id', 'name', 'dirs'):
        if not meta.get(k):
            errs.append(f'course.json 缺字段：{k}')
    cid = str(meta.get('id') or '')
    if cid and not re.match(r'^[a-z][a-z0-9-]{1,23}$', cid):
        warns.append(f'course.id {cid!r} 建议为 2–24 位小写字母/数字/连字符且以字母开头（导入包会强制）')
    if len(str(meta.get('name') or '')) > 40:
        warns.append('course.name 超过 40 字（导入包会强制）')
    dirs = meta.get('dirs') if isinstance(meta.get('dirs'), list) else []
    if not dirs:
        errs.append('course.dirs 至少要有 1 个方向')
    elif len(dirs) > 40:
        warns.append(f'course.dirs 有 {len(dirs)} 个，超过 40 个（导入包会强制）')
    dir_keys = {}
    for i, d in enumerate(dirs):
        if not isinstance(d, dict):
            errs.append(f'dirs[{i}] 不是对象'); continue
        k = str(d.get('k') or '')
        if not k:
            errs.append(f'dirs[{i}] 缺 k'); continue
        if k in dir_keys:
            errs.append(f'dirs 中 k 重复：{k}')
        if not re.match(r'^[a-z0-9]{1,12}$', k):
            warns.append(f'dirs[{i}].k={k!r} 建议为 1–12 位小写字母/数字（导入包会强制）')
        dir_keys[k] = d
        if not d.get('name'):
            warns.append(f'dirs[{i}] 缺 name')
        if d.get('color') and not re.match(r'^#[0-9a-fA-F]{3,8}$', str(d['color'])):
            warns.append(f'dirs[{i}] color 建议为 #RRGGBB')
    validate_course_meta(meta, errs, warns)
    exam = meta.get('exam')
    if exam is not None and not isinstance(exam, dict):
        errs.append('course.exam 必须是对象')
        exam = {}
    exam = exam or {}
    if exam.get('minutes') is not None and not (1 <= Number(exam['minutes']) <= 300):
        warns.append('exam.minutes 建议在 1–300 之间')
    if exam.get('revealMode') and exam['revealMode'] not in ('immediate', 'after'):
        warns.append('exam.revealMode 建议为 immediate 或 after')
    bp = exam.get('blueprint')
    if bp is not None and not isinstance(bp, list):
        errs.append('exam.blueprint 必须是数组')
        bp = []
    bp = bp or []
    for i, b in enumerate(bp):
        tag = f'blueprint[{i}]'
        if not isinstance(b, dict):
            errs.append(f'{tag} 不是对象'); continue
        if b.get('type') not in TYPES:
            errs.append(f'{tag}.type 非法：{b.get("type")!r}')
        if b.get('kind') is not None and b['kind'] not in KINDS:
            errs.append(f'{tag}.kind 非法：{b["kind"]!r}')
        n = b.get('n'); pts = b.get('pts')
        if not isinstance(n, int) or n <= 0:
            errs.append(f'{tag}.n 必须是正整数')
        if not isinstance(pts, (int, float)) or pts <= 0:
            errs.append(f'{tag}.pts 必须是正数')
        for fld in ('dirs', 'excludeDirs'):
            if b.get(fld) is not None:
                if not isinstance(b[fld], list) or any(x not in dir_keys for x in b[fld]):
                    errs.append(f'{tag}.{fld} 含未定义方向')
        if b.get('cap') is not None and (not isinstance(b['cap'], (int, float)) or b['cap'] <= 0):
            warns.append(f'{tag}.cap 建议为正数')
        if b.get('choose') is not None:
            ch = b['choose']
            if not isinstance(ch, dict) or not isinstance(ch.get('n'), int) or not isinstance(ch.get('from'), int) or ch['n'] <= 0 or ch['from'] < ch['n']:
                warns.append(f'{tag}.choose 建议为 {{"n":要选数,"from":候选数}} 且 from>=n')
    props = meta.get('propositions')
    if props is not None and not isinstance(props, dict):
        errs.append('course.propositions 必须是对象')
        props = {}
    return {'id': cid, 'dirs': set(dir_keys), 'exam': exam, 'blueprint': bp, 'propositions': props or {}}


def Number(v):
    try:
        return float(v)
    except Exception:  # noqa: BLE001
        return 0


def scan_forbidden_text(obj, tag, errs):
    """递归检查字符串里的脚本/内嵌图片/SVG/PDF 等禁止内容。"""
    if isinstance(obj, str):
        m = FORBIDDEN_RE.search(obj)
        if m:
            errs.append(
                f'{tag}: 含禁止内容 {m.group(0)!r}；作者包只收 JSON/文本/LaTeX，不支持 HTML/脚本/图片/SVG/原始 PDF'
            )
    elif isinstance(obj, dict):
        for v in obj.values():
            scan_forbidden_text(v, tag, errs)
    elif isinstance(obj, list):
        for v in obj:
            scan_forbidden_text(v, tag, errs)


def validate_dynamic_fill(q, tag, errs, warns):
    """V2.8 动态挖空：sentence + blankPool；静态 stem/blanks 仍是回退。"""
    if q.get('type') != 'fill':
        errs.append(f'{tag}: blankPool/sentence 只能用于 fill')
        return
    s = str(q.get('sentence') or '')
    if not s.strip():
        errs.append(f'{tag}: 动态填空题缺 sentence'); return
    pool = q.get('blankPool')
    if not isinstance(pool, list) or not pool:
        errs.append(f'{tag}: 动态填空题缺 blankPool'); return
    spans = []
    seen = set()
    for i, it in enumerate(pool):
        if not isinstance(it, dict) or not str(it.get('text') or '').strip():
            errs.append(f'{tag}: blankPool[{i}] 缺 text'); continue
        t = str(it.get('text')).strip()
        if t in seen:
            errs.append(f'{tag}: blankPool 文本重复：{t[:40]}'); continue
        seen.add(t)
        if s.count(t) != 1:
            errs.append(f'{tag}: blankPool 短语在 sentence 中出现 {s.count(t)} 次（必须恰好 1 次）：{t[:40]}')
        pos = s.find(t)
        if pos >= 0: spans.append((pos, pos + len(t), t))
        acc = it.get('accept')
        if not isinstance(acc, list) or not acc or not all(isinstance(x, str) and x.strip() for x in acc):
            errs.append(f'{tag}: blankPool[{i}].accept 必须是非空字符串数组')
    spans.sort()
    for a, b in zip(spans, spans[1:]):
        if b[0] < a[1]:
            errs.append(f'{tag}: blankPool 短语重叠：{a[2]!r} / {b[2]!r}')
    if len(pool) < 2:
        warns.append(f'{tag}: 动态填空题只有 1 个可挖空短语，普通模式无法做到 1–2 空变化')
    draw = q.get('draw')
    if draw is not None:
        if not isinstance(draw, dict):
            errs.append(f'{tag}: draw 必须是对象')
        else:
            bl = draw.get('blanks')
            if not isinstance(bl, list) or len(bl) != 2 or not all(isinstance(x, int) for x in bl) or bl[0] < 1 or bl[1] < bl[0]:
                errs.append(f'{tag}: draw.blanks 需为 [min,max] 且 min>=1')
            elif bl[1] > len(pool):
                warns.append(f'{tag}: draw.blanks 上限 {bl[1]} 大于 blankPool {len(pool)}，实际会截断')

def validate_dynamic_question(q, tag, meta, errs, warns):
    """V2.8 动态选项池：points/optionPool/draw/propositionId 的可选集校验。"""
    pid = q.get('propositionId')
    prop = None
    if pid:
        props = meta.get('propositions') if isinstance(meta, dict) else None
        prop = props.get(pid) if isinstance(props, dict) else None
        if not isinstance(prop, dict):
            errs.append(f'{tag}: propositionId={pid!r} 未在 course.propositions 中找到')
    pts = q.get('points')
    if not pts and prop: pts = prop.get('points')
    if not isinstance(pts, list) or not pts:
        errs.append(f'{tag}: 动态题需要 points 或可解析的 propositionId 命题卡')
    else:
        seen_pts = set()
        for pi, p in enumerate(pts):
            if not isinstance(p, dict) or not str(p.get('text') or '').strip():
                errs.append(f'{tag}: 动态 points[{pi}] 缺 text'); continue
            t = str(p.get('text'))
            if t in seen_pts:
                errs.append(f'{tag}: 动态 points 文本重复：{t[:50]}')
            seen_pts.add(t)
            if not str(p.get('why') or '').strip():
                warns.append(f'{tag}: 动态 points[{pi}] 缺 why（逐项解析会不完整）')
    pool = q.get('optionPool')
    if not isinstance(pool, dict):
        errs.append(f'{tag}: optionPool 必须是对象（wrong/confusing/irrelevant）')
    else:
        seen = set(str(p.get('text')) for p in (pts or []) if isinstance(p, dict))
        whys = [str(p.get('why') or '') for p in (pts or []) if isinstance(p, dict)]
        for cat in ('wrong', 'confusing', 'irrelevant'):
            arr = pool.get(cat)
            if not isinstance(arr, list):
                errs.append(f'{tag}: optionPool.{cat} 必须是数组')
                continue
            for ii, it in enumerate(arr):
                if not isinstance(it, dict) or not str(it.get('text') or '').strip():
                    errs.append(f'{tag}: optionPool.{cat}[{ii}] 缺 text'); continue
                t = str(it.get('text'))
                if t in seen:
                    errs.append(f'{tag}: optionPool.{cat}[{ii}] 与 points/其他池文本重复：{t[:50]}')
                seen.add(t)
                wy = str(it.get('why') or '')
                if not wy.strip():
                    errs.append(f'{tag}: optionPool.{cat}[{ii}] 缺 why')
                whys.append(wy)
        if pool.get('irrelevant') and not re.search(r'属于|包括|答案要点|要点|下列', str(q.get('stem') or '')):
            warns.append(f'{tag}: 使用了 irrelevant 池但题干未限定“属于本命题/答案要点”，可能产生歧义')
    for wy in whys:
        if re.search(r'(?<![A-Za-z])[A-J](?![A-Za-z])', wy):
            warns.append(f'{tag}: 选项 why 中出现选项字母引用，会随乱序/抽题错位：{wy[:40]}')
    draw = q.get('draw')
    if not isinstance(draw, dict):
        errs.append(f'{tag}: 动态题缺 draw 对象')
    else:
        def rng(key):
            v = draw.get(key)
            if not isinstance(v, list) or len(v) != 2 or not all(isinstance(x, int) for x in v):
                errs.append(f'{tag}: draw.{key} 需为两个整数 [min, max]'); return None
            if v[0] < 0 or v[1] < v[0]:
                errs.append(f'{tag}: draw.{key} 区间非法：{v}'); return None
            return v
        total = rng('total'); correct = rng('correct')
        for k in ('wrong', 'confusing', 'irrelevant'): rng(k)
        if total and total[1] > 10:
            errs.append(f'{tag}: draw.total 上限超过 10')
        if correct:
            if correct[0] < 1:
                errs.append(f'{tag}: draw.correct 下限不能小于 1')
            if q.get('type') == 'single' and correct != [1, 1]:
                warns.append(f'{tag}: single 题 draw.correct 建议为 [1,1]')
        if q.get('type') == 'multi' and correct and correct[1] < 1:
            errs.append(f'{tag}: 动态多选至少需要可抽 1 个正确项')

def validate_questions(data, path, meta, seen_ids, seen_stems, course_dir_keys, errs, warns, pack_mode=False):
    name = os.path.basename(path)
    if not isinstance(data, list):
        errs.append(f'{name}: 顶层必须是数组'); return 0
    for i, q in enumerate(data):
        if not isinstance(q, dict):
            errs.append(f'{name}[{i}]: 不是对象'); continue
        qid = str(q.get('id') or '')
        tag = f'{name}:{qid or ("#" + str(i))}'
        for k in ('id', 'topic', 'type', 'difficulty', 'stem', 'explain', 'source', 'tags'):
            if k not in q or q[k] in (None, '', []):
                errs.append(f'{tag}: 缺字段 {k}')
        if qid and not (PACK_ID_RE if pack_mode else ID_RE).match(qid):
            if pack_mode:
                errs.append(f'{tag}: id 需匹配 ^[a-z][a-z0-9]{{0,5}}-\\d{{3,4}}$（如 ma23-001；导入允许 3–4 位数字）')
            else:
                errs.append(f'{tag}: id 需匹配 ^[a-z][a-z0-9]{{0,3}}-\\d{{3}}$（如 ma23-001）')
        if qid in seen_ids:
            errs.append(f'{tag}: id 与 {seen_ids[qid]} 重复')
        elif qid:
            seen_ids[qid] = name
        if not isinstance(q.get('difficulty'), int) or not 1 <= q['difficulty'] <= 5:
            errs.append(f'{tag}: difficulty 必须是 1–5 的整数')
        if q.get('dir') and course_dir_keys and q['dir'] not in course_dir_keys:
            errs.append(f'{tag}: dir={q.get("dir")!r} 不在 course.json.dirs 中')
        typ = q.get('type')
        if typ not in TYPES:
            errs.append(f'{tag}: type 非法：{typ!r}')
        if q.get('kind') is not None and q['kind'] not in KINDS:
            errs.append(f'{tag}: kind 非法：{q["kind"]!r}（可用 short/material/essay/proof）')
        if q.get('kind') is not None and typ != 'short':
            warns.append(f'{tag}: kind 只对 short 生效，当前 type={typ}')
        if q.get('kind') == 'proof' and typ != 'short':
            errs.append(f'{tag}: 证明题必须 type="short", kind="proof"')

        opts = q.get('options') or []
        ans = q.get('answer') or []
        if typ == 'single':
            if not isinstance(opts, list) or not (4 <= len(opts) <= 10):
                errs.append(f'{tag}: 单选 options 必须 4–10 项')
            if not isinstance(ans, list) or len(ans) != 1:
                errs.append(f'{tag}: 单选 answer 必须恰好 1 项')
            elif isinstance(opts, list) and ans[0] not in 'ABCDEFGHIJ'[:len(opts)]:
                errs.append(f'{tag}: 单选答案 {ans[0]} 超出选项范围')
        elif typ == 'multi':
            if not isinstance(opts, list) or not (4 <= len(opts) <= 10):
                errs.append(f'{tag}: 多选 options 必须 4–10 项')
            if not isinstance(ans, list) or len(ans) < 1:
                errs.append(f'{tag}: 多选 answer 至少 1 项')
            elif len(set(ans)) != len(ans):
                errs.append(f'{tag}: 多选 answer 有重复')
            elif isinstance(opts, list) and any(a not in 'ABCDEFGHIJ'[:len(opts)] for a in ans):
                errs.append(f'{tag}: 多选答案超出选项范围')
        elif typ == 'judge':
            if ans not in (['T'], ['F']):
                errs.append(f'{tag}: 判断题 answer 必须为 ["T"] 或 ["F"]')
            if opts:
                warns.append(f'{tag}: 判断题不需要 options')
        elif typ == 'fill':
            blanks = q.get('blanks') or []
            if not isinstance(blanks, list) or not blanks:
                errs.append(f'{tag}: 填空题缺 blanks')
            else:
                for bi, b in enumerate(blanks):
                    if not isinstance(b, dict):
                        errs.append(f'{tag}: 第 {bi+1} 空不是对象'); continue
                    acc = b.get('accept') or []
                    if not isinstance(acc, list) or not acc or not all(isinstance(x, str) and x.strip() for x in acc):
                        errs.append(f'{tag}: 第 {bi+1} 空 accept 必须是非空字符串数组')
                    if any(any(h in str(x) for h in SYMBOL_HINTS) for x in acc):
                        warns.append(f'{tag}: fill 的答案含符号/表达式特征；fill 不做符号判分，请确认是否应改用 calc/short')
            phs = [int(m.group(1)) for m in PH_RE.finditer(str(q.get('stem') or ''))]
            if isinstance(blanks, list) and phs and phs != list(range(1, len(blanks) + 1)):
                errs.append(f'{tag}: 题干空位 {phs} 与 blanks 数量 {len(blanks)} 不匹配（应为 1..{len(blanks)}）')
            if opts:
                warns.append(f'{tag}: 填空题不需要 options')
        elif typ in ('calc', 'short'):
            if not str(q.get('answerText') or '').strip():
                errs.append(f'{tag}: {typ} 缺 answerText')
            if opts:
                warns.append(f'{tag}: {typ} 不需要 options')
        # points
        pts = q.get('points')
        if pts is not None:
            if not isinstance(pts, list):
                errs.append(f'{tag}: points 必须是数组')
            else:
                for pi, p in enumerate(pts):
                    if not isinstance(p, dict) or not str(p.get('text') or '').strip():
                        errs.append(f'{tag}: points[{pi}] 缺 text'); continue
                    w = p.get('weight', 1)
                    if not isinstance(w, (int, float)) or w <= 0:
                        errs.append(f'{tag}: points[{pi}].weight 必须是正数')
                    elif not isinstance(w, int):
                        warns.append(f'{tag}: points[{pi}].weight 建议用整数（当前 {w}）')
                    elif w > 4:
                        warns.append(f'{tag}: points[{pi}].weight={w} 偏大，建议 1–4')
        if typ in ('calc', 'short') and not pts:
            warns.append(f'{tag}: 主观题没有 points，将退化为“答对了/没答对”二选')
        if q.get('optionPool') or q.get('propositionId'):
            validate_dynamic_question(q, tag, meta, errs, warns)
        if q.get('blankPool') or q.get('sentence'):
            validate_dynamic_fill(q, tag, errs, warns)
        # forbidden images / embedded html/script/svg/pdf
        found_img = [k for k in q if str(k).lower() in IMAGE_KEYS]
        for k in found_img:
            errs.append(f'{tag}: 不支持图片/HTML/脚本/SVG/PDF 字段 "{k}"；必须图的题请跳过并列入报告')
        scan_forbidden_text(q, tag, errs)
        sdir = q.get('subquestions')
        if sdir and not q.get('material'):
            warns.append(f'{tag}: 非材料题不会渲染 subquestions；请把 (1)(2) 写进 stem 或拆题')
        for fld in ('stem', 'explain', 'answerText', 'material'):
            s = str(q.get(fld) or '')
            if fld == 'material' and not s: continue
            if '<' in s or '>' in s:
                warns.append(f'{tag}: {fld} 含 < 或 >，请改用 \\lt/\\gt 或文字')
            if fld in ('stem', 'explain') and HTML_RE.search(s):
                warns.append(f'{tag}: {fld} 疑似含 HTML 标签，首版不支持 HTML')
        # tags/source
        if not isinstance(q.get('tags'), list) or not q['tags']:
            errs.append(f'{tag}: tags 必须是非空数组')
        src = q.get('source')
        if not isinstance(src, dict) or not (src.get('ref') or src.get('url')):
            errs.append(f'{tag}: source 至少要有 ref 或 url')
        # duplicate stem (ignore whitespace)
        stem_key = re.sub(r'\s+', '', str(q.get('stem') or ''))
        if stem_key:
            if stem_key in seen_stems:
                errs.append(f'{tag}: 题干与 {seen_stems[stem_key]} 重复')
            else:
                seen_stems[stem_key] = tag
    # 课程目录模式：同一来源文件内前缀一致、编号 001..N 连续。
    # 完整包模式：一个包可能由多个来源文件合并，只要求包内 id 唯一（与 App 导入规则一致）。
    if not pack_mode:
        nums = []
        for q in data:
            if not isinstance(q, dict): continue
            m = re.match(r'^([a-z][a-z0-9]{0,3})-(\d{3})$', str(q.get('id') or ''))
            if m: nums.append((m.group(1), int(m.group(2))))
        if nums:
            prefixes = {p for p, _ in nums}
            if len(prefixes) > 1:
                errs.append(f'{name}: 同一文件内 id 前缀不一致：{sorted(prefixes)}（同文件前缀需一致）')
            else:
                ns = sorted(n for _, n in nums)
                if ns != list(range(1, len(ns) + 1)):
                    missing = sorted(set(range(1, max(ns) + 1)) - set(ns))
                    errs.append(f'{name}: id 编号需从 001 连续；缺 {missing[:10]}')
    return len(data)


def validate_knowledge_data(data, src, dir_keys, errs, warns):
    if data is None:
        return 0
    if not isinstance(data, dict):
        errs.append(f'{src}: 顶层必须是对象（key 为方向，value 为 {{title, subtitle, cards}}）')
        return 0
    n = 0
    for k, v in data.items():
        if dir_keys and k not in dir_keys:
            errs.append(f'{src}: 方向 key {k!r} 不在 course.json.dirs 中')
        if not isinstance(v, dict) or not isinstance(v.get('cards'), list):
            errs.append(f'{src}[{k}]: 需为对象且含 cards 数组')
            continue
        for ci, card in enumerate(v['cards']):
            if not isinstance(card, dict) or not str(card.get('title') or '').strip():
                errs.append(f'{src}[{k}].cards[{ci}]: 缺 title')
                continue
            n += 1
            for fld in ('points', 'mistakes'):
                if fld in card and not isinstance(card[fld], list):
                    errs.append(f'{src}[{k}].cards[{ci}].{fld} 必须是数组')
            # 知识卡支持 $...$/$$...$$ 公式与粗体/代码；仍不支持 HTML/图片/脚本
            def check_text(t, where):
                ts = str(t or '')
                if '<' in ts or '>' in ts:
                    warns.append(f'{where} 含 < 或 >；请改用 \\lt/\\gt 或文字（知识卡不做 HTML）')
                scan_forbidden_text(ts, where, errs)
            for fld in ('title', 'subtitle'):
                if str(v.get(fld) or '').strip():
                    check_text(v.get(fld), f'{src}[{k}].{fld}')
            check_text(card.get('title'), f'{src}[{k}].cards[{ci}].title')
            for fld in ('points', 'mistakes'):
                for pi, t in enumerate(card.get(fld) or []):
                    check_text(t, f'{src}[{k}].cards[{ci}].{fld}[{pi}]')
        if not (v.get('cards') or []):
            warns.append(f'{src}[{k}]: cards 为空')
    return n


def validate_knowledge(course_dir, meta, dir_keys, errs, warns):
    # 新：course.json 的 knowledge 字段；旧：knowledge.json（仅课程目录兼容回退）
    data = meta.get('knowledge')
    src = 'course.json 的 knowledge'
    legacy = os.path.join(course_dir, 'knowledge.json')
    if data is None and os.path.exists(legacy):
        data = load_json(legacy, errs)
        src = 'knowledge.json（旧格式，兼容读取；建议迁入 course.json 的 knowledge）'
        if data is not None:
            warns.append('检测到旧版 knowledge.json；已按兼容读取；作者包只使用 course.knowledge（见 knowledge.example.json）')
    return validate_knowledge_data(data, src, dir_keys, errs, warns)


def check_id_aliases(meta, qs, errs, warns):
    aliases = meta.get('idAliases')
    if not isinstance(aliases, dict) or not aliases:
        return
    ids = {str(q.get('id')) for q in qs if isinstance(q, dict) and q.get('id')}
    for old, new in aliases.items():
        if not isinstance(old, str) or not isinstance(new, str):
            continue
        if old in ids:
            warns.append(f'course.idAliases: 旧题号 {old!r} 仍存在于题目中；按约定旧题号不应再出现')
        if new not in ids:
            warns.append(f'course.idAliases: 目标题号 {new!r} 不在题目中')


def check_blueprint_capacity(meta, qs, errs, warns):
    bp = meta.get('blueprint') or []
    if not bp: return
    for i, b in enumerate(bp):
        if not isinstance(b, dict) or b.get('type') not in TYPES: continue
        pool = [q for q in qs if q.get('type') == b['type']
                and (not b.get('kind') or q.get('kind') == b.get('kind'))
                and (not b.get('dirs') or q.get('dir') in b['dirs'])
                and (not b.get('excludeDirs') or q.get('dir') not in b['excludeDirs'])]
        n = b.get('n')
        if isinstance(n, int) and n > 0 and len(pool) < n:
            warns.append(f'blueprint[{i}]（{b.get("sectionName") or b["type"]}）：需要 {n} 题，候选题只有 {len(pool)} 题；构建时会不足补齐')
    total = sum(float(b.get('pts') or 0) * int(b.get('n') or 0) for b in bp if isinstance(b, dict))
    if total and abs(total - 100) > 0.01:
        warns.append(f'当前 blueprint 名义总分 {total:g}（若卷面不是 100 分请忽略；请核对 section/cap/choose 规则）')


def validate_pack(data, path, size, meta_only, errs, warns, info):
    """校验完整 qmb-bank 包；返回汇总信息。"""
    out = {
        'meta': {'id': '', 'dirs': set(), 'exam': {}, 'blueprint': []},
        'qs': [], 'kn': 0, 'computed_sha': None, 'sha_match': None,
        'format_version': None, 'pack_version': None,
    }
    name = os.path.basename(path)
    if size > MAX_PACK_BYTES:
        errs.append(f'{name}: 文件 {size} 字节，超过单包上限 {MAX_PACK_BYTES} 字节（3 MB）')
    if not isinstance(data, dict):
        errs.append(f'{name}: 顶层必须是对象（qmb-bank 课程包）')
        return out
    if data.get('format') != PACK_FORMAT:
        errs.append(f'{name}: format 必须为 "{PACK_FORMAT}"（当前 {data.get("format")!r}）')
    fv = data.get('formatVersion')
    if not is_int(fv) or fv not in (1, 2):
        errs.append(f'{name}: formatVersion 必须为 1（旧）或 2（V2.4.0 新包，默认导出用 2）；当前 {fv!r}')
    else:
        out['format_version'] = fv
    if isinstance(data.get('minAppVersion'), str) and VERSION_RE.match(data['minAppVersion']):
        core = re.split(r'[-+]', data['minAppVersion'])[0].split('.')
        ver = tuple(int(x) for x in core) + (0,) * (3 - len(core))
        ver = ver[:3]
        if fv == 2 and ver < (2, 4, 0):
            warns.append(
                f'formatVersion 2 的包建议 minAppVersion 不低于 2.4.0（当前 {data["minAppVersion"]}）；'
                '更旧 App 可能无法读取 V2 格式'
            )
        if ver > (2, 4, 0):
            warns.append(
                f'minAppVersion={data["minAppVersion"]} 高于当前目标 App V2.4.0；'
                '当前 App 将拒绝安装，请确认是否面向未来版本'
            )
    if present(data, 'packVersion'):
        pv = data['packVersion']
        out['pack_version'] = pv if isinstance(pv, str) else None
    validate_pack_meta(data, errs, warns)
    # sha256：格式错误在上面的元数据校验里报错；不匹配只警告，不拒绝
    computed = canonical_sha256(data)
    out['computed_sha'] = computed
    given = data.get('sha256')
    if given is not None:
        if isinstance(given, str) and HEX64_RE.match(given):
            out['sha_match'] = (given.lower() == computed)
            if out['sha_match']:
                info.append('sha256 与当前内容一致（仅完整性记录，不代表官方认证）')
            else:
                warns.append(
                    f'{name}: 顶层 sha256 与当前内容不一致（包内 {given[:12]}…，当前规范值 {computed[:12]}…）；'
                    '仅为完整性提示，不会因此拒绝；修改后请用 --write-sha 或 pack_preview.py 重新计算'
                )
    else:
        info.append('未提供顶层 sha256（可选）；可用 --sha256 计算，或 --write-sha / pack_preview.py 写入')

    course = data.get('course')
    if not isinstance(course, dict):
        errs.append(f'{name}: 缺少 course 对象（课程信息）')
        course = None
    else:
        meta = validate_course(course, errs, warns)
        out['meta'] = meta
        out['kn'] = validate_knowledge_data(
            course.get('knowledge'), 'course.knowledge', meta.get('dirs', set()), errs, warns
        )
    if meta_only:
        return out
    qs = data.get('questions')
    if not isinstance(qs, list):
        errs.append(f'{name}: 缺少 questions 数组')
        qs = []
    elif not qs:
        errs.append(f'{name}: questions 不能为空（至少 1 题）')
    elif len(qs) > MAX_QUESTIONS:
        errs.append(f'{name}: 题目 {len(qs)} 道，超过单包上限 {MAX_QUESTIONS} 道')
    seen_ids, seen_stems = {}, {}
    validate_questions(qs, path, out['meta'], seen_ids, seen_stems, out['meta'].get('dirs', set()), errs, warns, pack_mode=True)
    out['qs'] = [q for q in qs if isinstance(q, dict)]
    if course is not None:
        check_id_aliases(course, out['qs'], errs, warns)
        check_blueprint_capacity(out['meta'], out['qs'], errs, warns)
    return out


def main():
    ap = argparse.ArgumentParser(description='题库作者侧独立校验器（无仓库依赖；支持课程目录与 qmb-bank 完整包）')
    ap.add_argument('target', nargs='?', help='课程目录（含 course.json 与题目 JSON），或完整 qmb-bank JSON 文件')
    ap.add_argument('--course', help='课程目录（兼容旧用法；与位置参数二选一）')
    ap.add_argument('--files', nargs='*', help='只校验指定题目文件（仅课程目录模式；仍用 course.json）')
    ap.add_argument('--strict', action='store_true', help='把 warning 也视为失败')
    ap.add_argument('--stats', action='store_true', help='输出题型/方向/要点统计')
    ap.add_argument('--json', metavar='FILE', help='把结果同时写入 JSON 文件')
    ap.add_argument('--meta-only', action='store_true', help='只校验课程/包元数据与知识卡，不校验题目（模板/元数据文件可用）')
    ap.add_argument('--sha256', action='store_true', help='计算并打印完整包的规范 sha256（仅完整包文件；不修改文件）')
    ap.add_argument('--write-sha', action='store_true', help='把当前内容的规范 sha256 写回完整包顶层（仅完整包文件；修改内容后重算）')
    args = ap.parse_args()
    errs, warns, info = [], [], []

    if args.course and args.target:
        ap.error('位置参数与 --course 只能指定一个')
    target = args.course or args.target
    mode = None
    course_id, q_count, file_count, kn_count = '?', 0, 0, 0
    computed_sha = sha_match = format_version = pack_version = None

    def early_fail():
        for w in warns:
            print(f'⚠️  {w}')
        for e in errs:
            print(f'❌ {e}')
        print(f'\n❌ 未通过：{len(errs)} 错误 / {len(warns)} 警告')
        sys.exit(1)

    # ---------- 完整包 / 课程元数据文件 ----------
    if target and not args.course and os.path.isfile(target):
        pack_path = os.path.abspath(target)
        if args.files:
            ap.error('--files 仅用于课程目录模式，不能与完整包文件一起使用')
        data = load_json(pack_path, errs)
        if data is None:
            early_fail()
        # 仅课程元数据（如 course.meta.template.json）：没有 format/formatVersion/questions/course 外壳
        if (
            isinstance(data, dict)
            and not any(k in data for k in ('format', 'formatVersion', 'questions', 'course'))
            and any(k in data for k in ('id', 'name', 'dirs'))
        ):
            if args.sha256 or args.write_sha:
                ap.error('--sha256/--write-sha 仅用于完整 qmb-bank 包文件；课程元数据文件请用 --meta-only')
            mode = 'course-meta'
            info.append('检测到课程元数据文件（非完整 qmb-bank 包）；按 --meta-only 校验课程元数据；完整包请包含 format/formatVersion/course/questions')
            meta = validate_course(data, errs, warns)
            course_id = meta.get('id') or '?'
            kn_count = validate_knowledge_data(
                data.get('knowledge'), 'course.knowledge', meta.get('dirs', set()), errs, warns
            )
        else:
            mode = 'pack'
            if args.write_sha:
                if not isinstance(data, dict):
                    errs.append('无法写入 sha256：顶层不是对象')
                else:
                    digest = canonical_sha256(data)
                    data['sha256'] = digest
                    try:
                        write_json(pack_path, data)
                    except Exception as e:  # noqa: BLE001
                        errs.append(f'写入 sha256 失败：{e}')
                    else:
                        info.append(f'已写入 sha256：{digest}（仅完整性记录，不是官方认证）')
            res = validate_pack(data, pack_path, os.path.getsize(pack_path), args.meta_only, errs, warns, info)
            course_id = res['meta'].get('id') or '?'
            q_count = len(res['qs'])
            kn_count = res['kn']
            computed_sha = res['computed_sha']
            sha_match = res['sha_match']
            format_version = res['format_version']
            pack_version = res['pack_version']
            if args.sha256:
                if isinstance(data, dict):
                    info.append(
                        'sha256（去掉顶层 sha256 后，sort_keys=True、ensure_ascii=False、'
                        f'separators=(",", ":") 的 UTF-8 字节）：{canonical_sha256(data)}'
                    )
                else:
                    errs.append('无法计算 sha256：顶层不是对象')
            if args.meta_only:
                info.append('--meta-only：仅校验包/课程元数据与知识卡，未校验题目')
        all_qs = []
        meta_obj = {'blueprint': []}
        if mode == 'pack':
            # 重新取校验结果中的题目/蓝图用于 --stats（meta-only 时为空）
            all_qs = [q for q in (data.get('questions') or []) if isinstance(q, dict)] if isinstance(data, dict) and not args.meta_only else []
            meta_obj = res['meta'] if isinstance(data, dict) else {'blueprint': []}
        file_count = 0
    # ---------- 课程目录 ----------
    else:
        course_dir = os.path.abspath(target or '.')
        if not os.path.isdir(course_dir):
            print(f'找不到 {course_dir}；请用 --course 指定课程目录，或把课程包 JSON 作为位置参数传入。', file=sys.stderr)
            sys.exit(2)
        if args.sha256 or args.write_sha:
            ap.error('--sha256/--write-sha 仅用于完整 qmb-bank 包文件；课程目录请先用 pack_preview.py 生成包')
        mode = 'course'
        meta_path = os.path.join(course_dir, 'course.json')
        if not os.path.exists(meta_path):
            print(f'找不到 {meta_path}；请用 --course 指定课程目录，或把 course.template.json 复制为 course.json 放在同目录。', file=sys.stderr)
            sys.exit(2)
        meta_raw = load_json(meta_path, errs)
        if meta_raw is None:
            early_fail()
        meta = validate_course(meta_raw, errs, warns)
        course_id = meta.get('id') or '?'
        kn_count = validate_knowledge(course_dir, meta_raw if isinstance(meta_raw, dict) else {}, meta.get('dirs', set()), errs, warns)
        all_qs = []
        meta_obj = meta
        if not args.meta_only:
            files = args.files or sorted(
                p for p in glob.glob(os.path.join(course_dir, '*.json'))
                if os.path.basename(p) not in ('course.json', 'knowledge.json')
            )
            if not files:
                errs.append('没有找到题目 JSON 文件')
            file_count = len(files)
            seen_ids, seen_stems = {}, {}
            for path in files:
                data = load_json(path, errs)
                if data is None:
                    continue
                validate_questions(data, path, meta, seen_ids, seen_stems, meta.get('dirs', set()), errs, warns)
                if isinstance(data, list):
                    all_qs.extend([q for q in data if isinstance(q, dict)])
            # --files 子集时，别名目标可能在其他未加载文件里，跳过目标存在性检查
            if isinstance(meta_raw, dict) and not args.files:
                check_id_aliases(meta_raw, all_qs, errs, warns)
            check_blueprint_capacity(meta, all_qs, errs, warns)
        else:
            info.append('--meta-only：仅校验课程元数据与知识卡，未校验题目')
        q_count = len(all_qs)

    # ---------- 输出 ----------
    if mode == 'pack':
        if args.meta_only:
            print(f'课程：{course_id} · 完整包（formatVersion {format_version if format_version is not None else "?"}）· 仅元数据（--meta-only，未校验题目）')
        else:
            print(f'课程：{course_id} · {q_count} 题 · 完整包（formatVersion {format_version if format_version is not None else "?"}）')
        def brief(v, n=60):
            t = str(v)
            return t if len(t) <= n else t[:n] + '…'
        pack_meta_view = data if isinstance(data, dict) else {}
        bits = []
        if pack_version: bits.append(f'packVersion={brief(pack_version)}')
        if present(pack_meta_view, 'updatedAt'): bits.append(f'updatedAt={brief(pack_meta_view["updatedAt"])}')
        if present(pack_meta_view, 'author'): bits.append(f'author={brief(pack_meta_view["author"])}')
        if present(pack_meta_view, 'license'): bits.append(f'license={brief(pack_meta_view["license"])}')
        if present(pack_meta_view, 'minAppVersion'): bits.append(f'minAppVersion={pack_meta_view["minAppVersion"]}')
        if present(pack_meta_view, 'packFormatVersion'): bits.append(f'packFormatVersion={pack_meta_view["packFormatVersion"]}')
        if bits:
            print('包元数据：' + ' · '.join(bits))
        if not args.meta_only:
            print(f'题量：{q_count} · 文件大小：{os.path.getsize(pack_path):,} 字节（上限 3 MB）')
    elif mode == 'course-meta':
        print(f'课程：{course_id} · 课程元数据（非完整包；未校验题目）')
    else:
        if args.meta_only:
            print(f'课程：{course_id} · 仅元数据（--meta-only，未校验题目）')
        else:
            print(f'课程：{course_id} · {q_count} 题 · {file_count} 个文件')
    if kn_count and (mode in ('pack', 'course-meta') or args.stats):
        print(f'知识卡：{kn_count} 张')

    if args.stats:
        from collections import Counter
        tc = Counter(q.get('type') for q in all_qs)
        dc = Counter(q.get('dir') for q in all_qs)
        kc = Counter(q.get('kind') for q in all_qs if q.get('kind'))
        no_pts = sum(1 for q in all_qs if q.get('type') in ('calc', 'short') and not q.get('points'))
        print('题型：' + ' / '.join(f'{k} {v}' for k, v in sorted(tc.items())))
        print('方向：' + ' / '.join(f'{k} {v}' for k, v in sorted(dc.items())))
        if kc: print('kind：' + ' / '.join(f'{k} {v}' for k, v in sorted(kc.items())))
        print(f'主观题无 points：{no_pts} 题')
        bp = meta_obj.get('blueprint') or []
        if bp:
            total = sum(float(b.get('pts') or 0) * int(b.get('n') or 0) for b in bp if isinstance(b, dict))
            print(f'蓝图名义总分：{total:g}')

    for i in info:
        print(f'ℹ️  {i}')
    for w in warns:
        print(f'⚠️  {w}')
    for e in errs:
        print(f'❌ {e}')
    ok = not errs and (not args.strict or not warns)
    print(f'\n{"✅ 通过" if ok else "❌ 未通过"}：{len(errs)} 错误 / {len(warns)} 警告' + ('（--strict：警告也判失败）' if args.strict else ''))
    if args.json:
        report = {
            'ok': ok,
            'mode': mode,
            'course': course_id,
            'questions': q_count,
            'knowledgeCards': kn_count,
            'formatVersion': format_version,
            'packVersion': pack_version,
            'sha256': computed_sha,
            'sha256Match': sha_match,
            'errors': errs,
            'warnings': warns,
            'info': info,
        }
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
