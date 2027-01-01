# -*- coding: utf-8 -*-
"""校验课程题库 JSON（支持 single/multi/judge/fill/calc/short）。

用法：
    python tools/validate_course.py courses/ai-cs-a/c5.json
    python tools/validate_course.py --all              # 校验 courses/ 下全部题库
    python tools/validate_course.py --all --strict     # 额外检查重复题干与配额
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES = os.path.join(ROOT, 'courses')

TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}
ID_RE = re.compile(r'^[a-z][a-z0-9]{0,3}-\d{3}$')
PH_RE = re.compile(r'\{\{(\d+)\}\}')


def load_course_meta(path):
    d = os.path.dirname(path)
    meta_path = os.path.join(d, 'course.json')
    if os.path.exists(meta_path):
        with open(meta_path, encoding='utf-8') as f:
            return json.load(f)
    return None


def validate_file(path, seen_ids, seen_stems, meta):
    errs, warns = [], []
    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except Exception as e:  # noqa: BLE001
        return [f'JSON 解析失败: {e}'], []
    if not isinstance(data, list):
        return ['顶层必须是数组'], []

    dirs = {d['k'] for d in (meta or {}).get('dirs', [])}
    for i, q in enumerate(data):
        tag = f'#{i}'
        if not isinstance(q, dict):
            errs.append(f'{tag}: 不是对象')
            continue
        if q.get('id'):
            tag = q['id']
        for k in ('id', 'topic', 'type', 'difficulty', 'stem', 'explain', 'source', 'tags'):
            if k not in q or q[k] in (None, '', []):
                errs.append(f'{tag}: 缺字段 {k}')
        qid = q.get('id', '')
        if qid and not ID_RE.match(qid):
            errs.append(f'{tag}: id 格式不规范（应为 xx-001）')
        if qid in seen_ids:
            errs.append(f'{tag}: id 重复（已出现在 {seen_ids[qid]}）')
        elif qid:
            seen_ids[qid] = os.path.basename(path)
        if q.get('dir') and dirs and q['dir'] not in dirs:
            errs.append(f'{tag}: dir={q.get("dir")!r} 不在 course.json 的 dirs 中')
        if not isinstance(q.get('difficulty'), int) or not 1 <= q['difficulty'] <= 5:
            errs.append(f'{tag}: difficulty 必须是 1–5 的整数')

        typ = q.get('type')
        if typ not in TYPES:
            errs.append(f'{tag}: type 非法 {typ!r}')
        opts = q.get('options') or []
        ans = q.get('answer') or []

        if typ == 'single':
            if not (4 <= len(opts) <= 10):
                errs.append(f'{tag}: 单选应有 4–10 个选项，实际 {len(opts)}')
            if len(ans) != 1:
                errs.append(f'{tag}: 单选 answer 必须恰好 1 项')
            for a in ans:
                if a not in 'ABCDEFGHIJ'[:len(opts)]:
                    errs.append(f'{tag}: 答案 {a} 超出选项范围')
        elif typ == 'multi':
            if not (4 <= len(opts) <= 10):
                errs.append(f'{tag}: 多选应有 4–10 个选项，实际 {len(opts)}')
            if len(ans) < 1:
                errs.append(f'{tag}: 多选 answer 至少 1 项')
            if len(set(ans)) != len(ans):
                errs.append(f'{tag}: 多选 answer 有重复')
            for a in ans:
                if a not in 'ABCDEFGHIJ'[:len(opts)]:
                    errs.append(f'{tag}: 答案 {a} 超出选项范围')
        elif typ == 'judge':
            if ans not in (['T'], ['F']):
                errs.append(f'{tag}: 判断题 answer 必须是 ["T"] 或 ["F"]')
            if opts:
                warns.append(f'{tag}: 判断题不需要 options')
        elif typ == 'fill':
            blanks = q.get('blanks') or []
            if not blanks:
                errs.append(f'{tag}: 填空题缺 blanks')
            for bi, b in enumerate(blanks):
                acc = (b or {}).get('accept') or []
                if not acc or not all(isinstance(x, str) and x.strip() for x in acc):
                    errs.append(f'{tag}: 第 {bi + 1} 空的 accept 必须是非空字符串数组')
            phs = [int(m.group(1)) for m in PH_RE.finditer(q.get('stem', ''))]
            if phs:
                want = list(range(1, len(blanks) + 1))
                if phs != want:
                    errs.append(f'{tag}: 题干空位 {phs} 与 blanks 数量 {len(blanks)} 不匹配（应为 1..{len(blanks)}）')
        elif typ in ('calc', 'short'):
            if not str(q.get('answerText') or '').strip():
                errs.append(f'{tag}: {typ} 缺 answerText')
            if q.get('options'):
                warns.append(f'{tag}: {typ} 不需要 options')

        for fld in ('stem', 'explain', 'answerText'):
            s = str(q.get(fld) or '')
            if '<' in s or '>' in s:
                warns.append(f'{tag}: {fld} 含 < 或 >，可能破坏渲染')
        if not q.get('tags'):
            errs.append(f'{tag}: tags 不能为空')

        stem = re.sub(r'\s+', '', str(q.get('stem', '')))
        if stem:
            if stem in seen_stems:
                errs.append(f'{tag}: 题干与 {seen_stems[stem]} 重复')
            else:
                seen_stems[stem] = tag

    # id 连续
    nums = []
    for q in data:
        m = re.match(r'^([a-z][a-z0-9]{0,3})-(\d{3})$', str(q.get('id', '')))
        if m:
            nums.append((m.group(1), int(m.group(2))))
    if nums:
        # 2026-12 归档：c10/c11 的旧题号保留（用户选择保留题号），
        # 但 dir/文件已并入 c1–c9 / c12；因此含 c10/c11 旧号的文件跳过前缀/连续号检查。
        prefixes = {p for p, _ in nums}
        allowed_prefixes = meta.get('idPrefixes') if isinstance(meta.get('idPrefixes'), list) else None
        if allowed_prefixes:
            for p in sorted(prefixes):
                if p not in allowed_prefixes:
                    errs.append(f'id 前缀 {p} 不在 course.idPrefixes {allowed_prefixes} 中')
        elif not (prefixes & {'c10', 'c11'}) and not meta.get('idAliases'):
            prefix = nums[0][0]
            for p, n in nums:
                if p != prefix:
                    errs.append(f'id 前缀不一致: {p} 与 {prefix}')
                    break
            ns = sorted(n for _, n in nums)
            if ns and ns != list(range(1, len(ns) + 1)):
                missing = sorted(set(range(1, max(ns) + 1)) - set(ns))
                if missing:
                    errs.append(f'id 编号跳号，缺: {missing[:10]}')
    return errs, warns


def main():
    args = sys.argv[1:]
    strict = '--strict' in args
    args = [a for a in args if not a.startswith('--')]
    if '--all' in sys.argv:
        paths = sorted(glob.glob(os.path.join(COURSES, '*', '*.json')))
        paths = [p for p in paths if os.path.basename(p) not in ('course.json', 'knowledge.json')]
    else:
        paths = args
    if not paths:
        print('用法: python tools/validate_course.py <json>... | --all')
        return 2

    total_err = total_warn = 0
    seen_ids, seen_stems = {}, {}
    for p in paths:
        meta = load_course_meta(p)
        errs, warns = validate_file(p, seen_ids, seen_stems, meta)
        total_err += len(errs)
        total_warn += len(warns)
        name = os.path.relpath(p, ROOT)
        status = 'OK' if not errs else f'{len(errs)} 个错误'
        print(f'{name}: {status}' + (f'（{len(warns)} 条警告）' if warns else ''))
        for e in errs:
            print('  ✗', e)
        for w in warns:
            print('  ! ', w)
    print(f'\n合计: {total_err} 个错误, {total_warn} 条警告')
    return 1 if total_err else 0


if __name__ == '__main__':
    sys.exit(main())
