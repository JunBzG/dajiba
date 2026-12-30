#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""题库作者侧独立校验器（无仓库依赖，仅 Python 3 标准库）。

用法：
  python3 validate_bank.py --course courses/math-analysis
  python3 validate_bank.py --course courses/math-analysis --strict --stats
  python3 validate_bank.py --course courses/math-analysis --files a.json b.json
  python3 validate_bank.py --course courses/math-analysis --json report.json

检查：course.json 基础字段/dirs/blueprint/knowledge、题目必填字段、六种题型、ID/前缀/连续、
题干重复、要点/答案、fill 判分边界、图片禁用字段、< > 警告等。
不检查：LaTeX 实际渲染、数学答案正确性、题意完整性（需人工/维护方验收）。
"""
import argparse, glob, json, os, re, sys

TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}
KINDS = {'short', 'material', 'essay', 'proof'}
ID_RE = re.compile(r'^[a-z][a-z0-9]{0,3}-\d{3}$')
PH_RE = re.compile(r'\{\{(\d+)\}\}')
IMAGE_KEYS = {'image', 'images', 'img', 'svg', 'figure', 'figures', 'picture', 'photo', 'png', 'jpg', 'jpeg'}
HTML_RE = re.compile(r'</?[a-zA-Z][^>]*>')
SYMBOL_HINTS = ('\\', '$', '∫', '∑', '√', 'π', 'lim', 'sin', 'cos', 'tan', 'ln', 'e^')


def load_json(path, errs):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception as e:  # noqa: BLE001
        errs.append(f'{os.path.basename(path)}: JSON 解析失败：{e}')
        return None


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
    dir_keys = {}
    for i, d in enumerate(dirs):
        if not isinstance(d, dict):
            errs.append(f'dirs[{i}] 不是对象'); continue
        k = str(d.get('k') or '')
        if not k:
            errs.append(f'dirs[{i}] 缺 k'); continue
        if k in dir_keys:
            errs.append(f'dirs 中 k 重复：{k}')
        dir_keys[k] = d
        if not d.get('name'):
            warns.append(f'dirs[{i}] 缺 name')
        if d.get('color') and not re.match(r'^#[0-9a-fA-F]{3,8}$', str(d['color'])):
            warns.append(f'dirs[{i}] color 建议为 #RRGGBB')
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
    return {'id': cid, 'dirs': set(dir_keys), 'exam': exam, 'blueprint': bp}


def Number(v):
    try:
        return float(v)
    except Exception:  # noqa: BLE001
        return 0


def validate_questions(data, path, meta, seen_ids, seen_stems, course_dir_keys, errs, warns):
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
        if qid and not ID_RE.match(qid):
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
            if not isinstance(opts, list) or len(opts) not in (4, 5):
                errs.append(f'{tag}: 单选 options 必须 4–5 项')
            if not isinstance(ans, list) or len(ans) != 1:
                errs.append(f'{tag}: 单选 answer 必须恰好 1 项')
            elif isinstance(opts, list) and ans[0] not in 'ABCDE'[:len(opts)]:
                errs.append(f'{tag}: 单选答案 {ans[0]} 超出选项范围')
        elif typ == 'multi':
            if not isinstance(opts, list) or len(opts) not in (4, 5):
                errs.append(f'{tag}: 多选 options 必须 4–5 项')
            if not isinstance(ans, list) or len(ans) < 2:
                errs.append(f'{tag}: 多选 answer 至少 2 项')
            elif len(set(ans)) != len(ans):
                errs.append(f'{tag}: 多选 answer 有重复')
            elif isinstance(opts, list) and any(a not in 'ABCDE'[:len(opts)] for a in ans):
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
        # forbidden images / raw html
        found_img = [k for k in q if str(k).lower() in IMAGE_KEYS]
        for k in found_img:
            errs.append(f'{tag}: 首版不支持图片字段 "{k}"；必须图的题请跳过并列入报告')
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
    # id prefix/continuity per file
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


def validate_knowledge(course_dir, meta, dir_keys, errs, warns):
    # 新：course.json 的 knowledge 字段；旧：knowledge.json（兼容回退）
    data = meta.get('knowledge')
    src = 'course.json 的 knowledge'
    legacy = os.path.join(course_dir, 'knowledge.json')
    if data is None and os.path.exists(legacy):
        data = load_json(legacy, errs)
        src = 'knowledge.json（旧格式，兼容读取；建议迁入 course.json 的 knowledge）'
        if data is not None:
            warns.append('检测到旧版 knowledge.json；已按兼容读取；新题库请写入 course.json 的 knowledge（见 knowledge.example.json）')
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
            # 知识卡现在支持 $...$/$$...$$ 公式与粗体/代码；仍不支持 HTML/图片
            def check_text(t, where):
                ts = str(t or '')
                if '<' in ts or '>' in ts:
                    warns.append(f'{where} 含 < 或 >；请改用 \\lt/\\gt 或文字（知识卡不做 HTML）')
                if any(str(k2).lower() in IMAGE_KEYS for k2 in []): pass
            for fld in ('title', 'subtitle'):
                if str(v.get(fld) or '').strip():
                    check_text(v.get(fld), f'{src}[{k}].{fld}')
            for fld in ('title',):
                check_text(card.get(fld), f'{src}[{k}].cards[{ci}].{fld}')
            for fld in ('points', 'mistakes'):
                for pi, t in enumerate(card.get(fld) or []):
                    check_text(t, f'{src}[{k}].cards[{ci}].{fld}[{pi}]')
        if not (v.get('cards') or []):
            warns.append(f'{src}[{k}]: cards 为空')
    return n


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


def main():
    ap = argparse.ArgumentParser(description='题库作者侧独立校验器（无仓库依赖）')
    ap.add_argument('--course', help='课程目录（含 course.json 与题目 JSON），默认当前目录')
    ap.add_argument('--files', nargs='*', help='只校验指定题目文件（仍用 --course 的 course.json；默认课程的 *.json）')
    ap.add_argument('--strict', action='store_true', help='把 warning 也视为失败')
    ap.add_argument('--stats', action='store_true', help='输出题型/方向/要点统计')
    ap.add_argument('--json', metavar='FILE', help='把结果同时写入 JSON 文件')
    args = ap.parse_args()
    course_dir = os.path.abspath(args.course or '.')
    meta_path = os.path.join(course_dir, 'course.json')
    errs, warns = [], []
    if not os.path.exists(meta_path):
        print(f'找不到 {meta_path}；请用 --course 指定课程目录，或把 course.template.json 改名为 course.json 放在同目录。', file=sys.stderr)
        sys.exit(2)
    meta_raw = load_json(meta_path, errs)
    meta = validate_course(meta_raw, errs, warns) if meta_raw is not None else {'dirs': set(), 'blueprint': []}
    files = args.files or sorted(p for p in glob.glob(os.path.join(course_dir, '*.json')) if os.path.basename(p) not in ('course.json', 'knowledge.json'))
    if not files:
        errs.append('没有找到题目 JSON 文件')
    seen_ids, seen_stems, all_qs = {}, {}, []
    kn_count = validate_knowledge(course_dir, meta_raw if isinstance(meta_raw, dict) else {}, meta.get('dirs', set()), errs, warns)
    for path in files:
        data = load_json(path, errs)
        if data is None: continue
        validate_questions(data, path, meta, seen_ids, seen_stems, meta.get('dirs', set()), errs, warns)
        if isinstance(data, list):
            all_qs.extend([q for q in data if isinstance(q, dict)])
    check_blueprint_capacity(meta, all_qs, errs, warns)
    print(f'课程：{meta.get("id") or "?"} · {len(all_qs)} 题 · {len(files)} 个文件')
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
        bp = meta.get('blueprint') or []
        if bp:
            total = sum(float(b.get('pts') or 0) * int(b.get('n') or 0) for b in bp if isinstance(b, dict))
            print(f'蓝图名义总分：{total:g}')
        if kn_count: print(f'知识卡：{kn_count} 张（course.json 的 knowledge）')
    for w in warns:
        print(f'⚠️  {w}')
    for e in errs:
        print(f'❌ {e}')
    ok = not errs and (not args.strict or not warns)
    print(f'\n{"✅ 通过" if ok else "❌ 未通过"}：{len(errs)} 错误 / {len(warns)} 警告' + (f'（--strict：警告也判失败）' if args.strict else ''))
    if args.json:
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump({'ok': ok, 'errors': errs, 'warnings': warns, 'course': meta.get('id'), 'questions': len(all_qs)}, f, ensure_ascii=False, indent=2)
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
