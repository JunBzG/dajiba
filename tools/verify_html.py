#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""最终交付前的结构体检：确认单文件自洽、无外部依赖、题库完整嵌入。

用法：python3 tools/verify_html.py dist/期末大绩霸V1.3.1.html
"""
import json
import os
import re
import sys
from collections import Counter

TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else 'dist/期末大绩霸V1.3.1.html'
    html = open(path, encoding='utf-8').read()
    size = os.path.getsize(path)
    bad = []

    def chk(name, cond, extra=''):
        print(('  ✓ ' if cond else '  ✗ ') + name + (('  ' + str(extra)) if extra else ''))
        if not cond:
            bad.append(name)

    print(f'文件: {path}  ({size/1024:.0f} KB)')
    print('\n[结构]')
    chk('以 <!DOCTYPE html> 开头', html.lstrip().startswith('<!DOCTYPE html>'))
    chk('以 </html> 结尾', html.rstrip().endswith('</html>'))
    chk('script 开闭标签配对', html.count('<script') == html.count('</script>'),
        f"{html.count('<script')} vs {html.count('</script>')}")
    chk('style 标签闭合', html.count('<style') == html.count('</style>'))
    chk('无数据占位符残留', '__DATA__' not in html)
    chk('无逻辑占位符残留', '__APP__' not in html)

    print('\n[离线自洽]')
    # 只检查会加载资源的 src / stylesheet；<a href> 指向外部来源是允许的
    ext = re.findall(r'\bsrc="(https?://[^"]+)"', html) + re.findall(r'<link[^>]+href="(https?://[^"]+)"', html)
    chk('无外部脚本/样式/图片引用（完全离线）', len(ext) == 0, ext[:3])

    print('\n[题库]')
    m = re.search(r'<script id="DATA"[^>]*>(.*?)</script>', html, re.S)
    chk('找到 DATA 数据块', bool(m))
    if m:
        payload = json.loads(m.group(1))
        chk('数据版本为 v2', payload.get('v') == 2, payload.get('v'))
        courses = payload.get('courses') or []
        chk('至少两门课程', len(courses) >= 2, [c.get('id') for c in courses])
        total = 0
        for c in courses:
            qs = c.get('questions') or []
            total += len(qs)
            ids = [q['id'] for q in qs]
            keys = [c['id'] + '/' + q['id'] for q in qs]
            print(f"  · {c['id']}: {len(qs)} 题 {dict(Counter(q['type'] for q in qs))}")
            chk(f'  {c["id"]} id 唯一', len(set(ids)) == len(ids))
            chk(f'  {c["id"]} 全局 key 唯一', len(set(keys)) == len(keys))
            chk(f'  {c["id"]} 题型合法', all(q['type'] in TYPES for q in qs))
            chk(f'  {c["id"]} 难度为 1~5 整数', all(isinstance(q.get('difficulty'), int) and 1 <= q['difficulty'] <= 5 for q in qs))
            chk(f'  {c["id"]} 解析都含加粗结论', all('**' in q.get('explain', '') for q in qs))
            chk(f'  {c["id"]} dir 都能映射', all(any(d['k'] == q.get('dir') for d in c['dirs']) for q in qs))
            chk(f'  {c["id"]} 选择题答案在选项范围内',
                all(all(a in 'ABCDE'[:len(q.get('options') or [])] for a in q.get('answer') or []) for q in qs if q['type'] in ('single', 'multi')))
            chk(f'  {c["id"]} 判断题答案为 T/F',
                all(q.get('answer') in (['T'], ['F']) for q in qs if q['type'] == 'judge'))
            chk(f'  {c["id"]} 填空题都有 blanks',
                all(q.get('blanks') for q in qs if q['type'] == 'fill'))
            chk(f'  {c["id"]} 计算/综合题都有 answerText',
                all(str(q.get('answerText') or '').strip() for q in qs if q['type'] in ('calc', 'short')))
        print(f'  合计 {total} 题')
        chk('总题量达到设计规模（>= 500）', total >= 500, total)

        qmb = next((c for c in courses if c['id'] == 'qmb'), None)
        if qmb:
            qs = qmb['questions']
            chk('启明杯保留 369 题', len(qs) == 369, len(qs))
            chk('启明杯含真题 62 道', sum(1 for q in qs if q['id'][:2] == 'dq') == 62)
            dirs = Counter(q['id'][:2] for q in qs if q['id'][:2] not in ('dq', 'xq'))
            chk('启明杯七个专业方向扩展题库等量（36 题/方向，允许 ±2）',
                len(dirs) == 7 and min(dirs.values()) >= 34 and max(dirs.values()) - min(dirs.values()) <= 2,
                dict(dirs))
            chk('校史校情独立成类且题量充足（至少 30 题）',
                sum(1 for q in qs if q['id'][:2] == 'xq') >= 30)
        ai = next((c for c in courses if c['id'] == 'ai-cs-a'), None)
        if ai:
            qs = ai['questions']
            chk('人工智能课 9 个章节都有题', all(any(q['dir'] == d['k'] for q in qs) for d in ai['dirs']))
            chk('人工智能课含 5 种以上题型', len({q['type'] for q in qs}) >= 5,
                dict(Counter(q['type'] for q in qs)))

    print('\n[前端关键点]')
    for name, pat in [
        ('localStorage 存档键 v2', 'qmb_bank_v2'),
        ('旧存档键兼容', 'qmb_bank_v1'),
        ('导出存档码 QMB2', 'QMB2-'),
        ('旧存档码 QMB1 兼容', 'QMB1'),
        ('深色模式', 'prefers-color-scheme'),
        ('移动端 viewport', 'width=device-width'),
        ('防抖写盘', 'saveTimer'),
        ('答题卡', 'openSheet'),
        ('键盘快捷键', 'keydown'),
        ('触摸安全区', 'safe-area-inset'),
        ('真题计分公式', '(a - b) * 3 / n'),
        ('课程切换', 'data-course'),
        ('判断题渲染', 'data-judge'),
        ('填空题渲染', 'fillin'),
        ('计算题自评', 'data-self'),
        ('多学科混刷', "'mix'"),
    ]:
        chk(name, pat in html, '' if pat in html else f'未找到 {pat!r}')

    print()
    if bad:
        print(f'❌ {len(bad)} 项未通过: {bad}')
        return 1
    print('✅ 全部通过')
    return 0


if __name__ == '__main__':
    sys.exit(main())
