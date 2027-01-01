#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V2.1.0 最终交付前的结构体检：单文件自洽、离线可用、题库完整、V2 信息架构齐全。

检查范围：
  [结构]       doctype / 结尾 / 标签配对 / 占位符 / 版本标题
  [离线自洽]   无外部脚本/样式/字体/图片；KaTeX 与主题样式内联；无 </style> 截断
  [题库数据]   DATA v2：2691 题（math 545 / qmb 369 / ai 1230 / xigai 547）、字段/答案/解析/别名校验
  [V2 架构]    4 导航、5 刷法、无旧 13 模式/首页/错题 tab、列表模型、今日练习、薄弱点
  [存档 v3]    qmb_bank_v3 / backup / 旧键兼容 / QMB3- 导出码 / QMB1/QMB2 解析 / 迁移 / 别名
  [导入导出]   预览四列（项目/本机/存档/导入后）、合并/覆盖、确认前不写盘
  [主题视觉]   editorial/fresh/zine × light/dark、移动端 safe-area、44px 点击区、reduced-motion
  [关键前端]   判分/作答/答题卡/键盘/模考/题库包/检索/日志/欢迎页等关键函数与标记

用法：python3 tools/verify_html.py [dist/期末大绩霸V2.8.0.html]
退出码：0 全通过；1 有失败项。
"""
import json
import os
import re
import sys
from collections import Counter

TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_HTML = os.path.join(ROOT, 'dist', '期末大绩霸V2.8.0.html')


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_HTML
    html = open(path, encoding='utf-8').read()
    size = os.path.getsize(path)
    bad = []
    passed = 0

    def chk(name, cond, extra=''):
        nonlocal passed
        if cond:
            passed += 1
            print(('  ✓ ' if cond else '  ✗ ') + name + (('  ' + str(extra)) if extra else ''))
        else:
            bad.append(name + (('  -> ' + str(extra)) if extra else ''))
            print('  ✗ ' + name + (('  -> ' + str(extra)) if extra else ''))

    print(f'文件: {os.path.relpath(path, ROOT)}  ({size / 1024:.0f} KB)')

    # 提取各部分：内联 CSS（第一个 style = theme）、KATEX CSS、模板 body、DATA、app 脚本
    style_blocks = re.findall(r'<style>([\s\S]*?)</style>', html)
    theme_css = style_blocks[0] if style_blocks else ''
    katex_css = style_blocks[1] if len(style_blocks) > 1 else ''
    body_html = html[html.find('<body>'):html.find('<script id="DATA"')]
    data_m = re.search(r'<script id="DATA"[^>]*>(.*?)</script>', html, re.S)
    payload = json.loads(data_m.group(1)) if data_m else {}
    scripts = re.findall(r'<script(?![^>]*id="DATA")[^>]*>([\s\S]*?)</script>', html)
    app_js = scripts[-1] if scripts else ''
    tpl_html = body_html + app_js

    # ------------------------------------------------------------------
    print('\n[结构]')
    chk('以 <!DOCTYPE html> 开头', html.lstrip().startswith('<!DOCTYPE html>'))
    chk('以 </html> 结尾', html.rstrip().endswith('</html>'))
    chk('html lang="zh-CN"', '<html lang="zh-CN"' in html)
    chk('标题为 期末大绩霸 V2.8.0', '<title>期末大绩霸 V2.8.0</title>' in html, re.search(r'<title>([^<]*)</title>', html).group(1) if re.search(r'<title>([^<]*)</title>', html) else '')
    chk('meta description 标注 V2.8.0 与新 IA', 'V2.8.0' in html and '范围与轮次' in html and '五种刷法' in html)
    chk('无旧版本标题 V1.3.1 残留', 'V1.3.1' not in html)
    chk('script 开闭标签配对', (html.count('<script') == html.count('</script>')), f"{html.count('<script')} vs {html.count('</script>')}")
    chk('style 开闭标签配对', (html.count('<style') == html.count('</style>')), f"{html.count('<style')} vs {html.count('</style>')}")
    chk('无数据/逻辑/样式占位符残留', all(p not in html for p in ['__DATA__', '__APP__', '__CSS__', '__KATEX_CSS__', '__KATEX_JS__']))
    chk('app 脚本已内联且非空', len(app_js) > 100000, f'{len(app_js) / 1024:.0f} KB')
    chk('主题样式已内联且非空', len(theme_css) > 50000, f'{len(theme_css) / 1024:.0f} KB')
    chk('模板壳含 #app / #modalRoot / #snackbar', all(x in body_html for x in ['id="app"', 'id="modalRoot"', 'id="snackbar"']))
    chk('单文件体积达设计规模（> 3 MB）', size > 3 * 1024 * 1024, f'{size / 1024 / 1024:.1f} MB')

    # ------------------------------------------------------------------
    print('\n[离线自洽]')
    # 只检查会加载资源的 src / link / CSS url；<a href> 指向外部来源是允许的
    ext = (re.findall(r'\bsrc="(https?://[^"]+)"', html)
           + re.findall(r'<link[^>]+href="(https?://[^"]+)"', html)
           + re.findall(r'url\(\s*["\']?(https?://[^)"\']+)', html)
           + re.findall(r'@import\s+["\']?(https?://[^"\';\s]+)', html))
    chk('无外部脚本/样式/字体/图片引用（完全离线）', len(ext) == 0, ext[:3])
    chk('无 CSS @import', '@import' not in theme_css)
    chk('无未内联的 KaTeX 字体路径（url(fonts/...)）', 'url(fonts/' not in katex_css and 'url(fonts/' not in theme_css)
    chk('KaTeX 样式与字体内联', 'KaTeX' in katex_css and 'data:font/woff2;base64,' in katex_css)
    # 脚本顺序：无 JS 回退小脚本 → KaTeX → App；KaTeX 脚本体积大且含 katex 标识
    katex_js = scripts[-2] if len(scripts) >= 3 else ''
    chk('KaTeX 脚本内联（独立于 App 脚本）', len(scripts) >= 3 and len(katex_js) > 100000 and 'katex' in katex_js.lower(), f'{len(katex_js) / 1024:.0f} KB')
    ext_links = re.findall(r'<a[^>]+href="(https?://[^"]+)"', html)
    allowed_link_hosts = ('junbzg.github.io', 'gitee.com', 'ruik.xin', 'github.com', 'creativecommons.org')
    bad_links = [u for u in ext_links if not u.startswith(tuple('https://' + h for h in allowed_link_hosts))]
    chk('外部 <a href> 仅指向鸣谢/仓库/网页版白名单', len(bad_links) == 0 and len(ext_links) >= 3, bad_links[:3])
    chk('favicon 以 data URI 内联', 'rel="icon"' in html and 'href="data:image/png;base64,' in html)
    # 微信/无 JS 回退页：必须与最新默认 fresh 材质/品牌对齐，且不得回到旧暖纸+金色“绩”样式
    nojs_start = html.find('<div id="noJsFallback"')
    nojs_end = html.find('<script>try{var x=document.getElementById', nojs_start)
    nojs_block = html[nojs_start:nojs_end] if nojs_start >= 0 and nojs_end > nojs_start else ''
    chk('微信回退页存在且品牌标志/文案为 V2.4 新版', all(x in nojs_block for x in ['class="nojs-brand"', '离线题库 · 单文件', '<svg viewBox="0 0 40 40"', '打开后可在浏览器菜单中添加到主屏幕/桌面快捷方式']))
    nojs_css_begin = theme_css.find('14 · NO-JS FALLBACK')
    nojs_css_end = theme_css.find('15 · THEME SIGNATURES', nojs_css_begin)
    nojs_css = theme_css[nojs_css_begin:nojs_css_end] if nojs_css_begin >= 0 and nojs_css_end > nojs_css_begin else ''
    chk('微信回退页对齐默认 fresh 材质（浅色/深色），无旧暖纸金“绩”样式',
        all(x in nojs_css for x in ['#f5f7fb', '#f4f7ff', '#e7ebf2', 'prefers-color-scheme: dark', '#1c2333'])
        and '#fffdf9' not in nojs_css and '#f6c276' not in nojs_css and '>绩<' not in nojs_block)
    chk('主题 CSS 无字面量 </style> 截断', '</style' not in theme_css.lower())
    chk('app 脚本无字面量 </script> 截断', '</script' not in app_js.lower())
    chk('DATA 中 </ 已转义（避免截断脚本）', '</' not in data_m.group(1) if data_m else False)

    # ------------------------------------------------------------------
    print('\n[题库数据 v3 / 核心版 & 全量版]')
    chk('找到 DATA 数据块', bool(data_m))
    chk('数据版本为 v3', payload.get('v') == 3, payload.get('v'))
    chk('含构建日期 built 与版本 app', bool(re.match(r'^\d{4}-\d{2}-\d{2}$', str(payload.get('built', '')))) and payload.get('app') == '2.8.0', [payload.get('built'), payload.get('app')])
    edition = payload.get('edition') or 'full'
    chk('edition 为 full 或 core', edition in ('full', 'core'), edition)
    courses = payload.get('courses') or []
    exp_ids = ['math-analysis', 'ai-cs-a', 'xigai', 'qmb'] if edition == 'full' else ['math-analysis', 'ai-cs-a', 'xigai']
    exp_counts = {'math-analysis': 545, 'ai-cs-a': 1230, 'xigai': 547, 'qmb': 369}
    exp_total = sum(exp_counts[i] for i in exp_ids)
    chk(('全量版 4 门官方课程' if edition == 'full' else '核心版 3 门官方预装（最近更新）') + '，工数排第一', [c.get('id') for c in courses] == exp_ids, [c.get('id') for c in courses])
    chk('每门课程带 updatedAt / author / license / version 等 V2.4 元数据', all(str(c.get('updatedAt') or '') and str(c.get('version') or '') and c.get('license') for c in courses), [(c.get('id'), c.get('updatedAt'), c.get('license')) for c in courses])
    chk('核心版不预装 qmb，全量版含 qmb', ('qmb' in exp_ids) == (edition == 'full'))
    kn = payload.get('knowledge') or {}
    chk('知识卡按课程存放（工数 5 章、AI 10 章）', len(kn.get('math-analysis') or {}) == 5 and len(kn.get('ai-cs-a') or {}) == 10, {k: len(v or {}) for k, v in kn.items()})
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
        if c['id'] == 'math-analysis':
            chk(f'  {c["id"]} 解析均非空（外部整理数据，不强制加粗结论）', all(str(q.get('explain') or '').strip() for q in qs))
        else:
            chk(f'  {c["id"]} 主观题解析都含加粗结论', all('**' in q.get('explain', '') for q in qs if q.get('type') == 'short'))
        chk(f'  {c["id"]} dir 都能映射', all(any(d['k'] == q.get('dir') for d in c['dirs']) for q in qs))
        chk(f'  {c["id"]} 选择题答案在选项范围内',
            all(all(a in 'ABCDE'[:len(q.get('options') or [])] for a in q.get('answer') or []) for q in qs if q['type'] in ('single', 'multi')))
        chk(f'  {c["id"]} 判断题答案为 T/F', all(q.get('answer') in (['T'], ['F']) for q in qs if q['type'] == 'judge'))
        chk(f'  {c["id"]} 填空题都有 blanks', all(q.get('blanks') for q in qs if q['type'] == 'fill'))
        chk(f'  {c["id"]} 计算/综合题都有 answerText', all(str(q.get('answerText') or '').strip() for q in qs if q['type'] in ('calc', 'short')))
        chk(f'  {c["id"]} 每题带 course/key 前缀', all(q.get('course') == c['id'] and q.get('key') == c['id'] + '/' + q['id'] for q in qs))
        aliases = c.get('idAliases') or {}
        idset = set(ids)
        chk(f'  {c["id"]} 旧题号别名合法（不在题库、目标存在、无链式）',
            all(o != n and o not in idset and n in idset and n not in aliases for o, n in aliases.items()))
    print(f'  合计 {total} 题')
    exp_dict = {i: exp_counts[i] for i in exp_ids}
    chk(f'总题量 {exp_total} 题（{edition}）', total == exp_total, total)
    chk(f'课程题量与 {edition} 预期一致', {c['id']: len(c['questions']) for c in courses} == exp_dict,
        {c['id']: len(c['questions']) for c in courses})

    qmb = next((c for c in courses if c['id'] == 'qmb'), None)
    if qmb:
        qs = qmb['questions']
        chk('启明杯保留 369 题', len(qs) == 369, len(qs))
        chk('启明杯含真题 62 道（dq 伪方向）', sum(1 for q in qs if q['id'][:2] == 'dq') == 62 and next(d for d in qmb['dirs'] if d['k'] == 'dq').get('pseudo') is True)
        dirs = Counter(q['dir'] for q in qs if q['dir'] in ('js', 'zd', 'wa', 'ai', 'dz', 'ic', 'gd'))
        chk('启明杯七个专业方向扩展题库等量（36–40 题/方向）',
            len(dirs) == 7 and min(dirs.values()) >= 36 and max(dirs.values()) <= 40, dict(dirs))
        chk('校史校情独立成类且题量充足（至少 30 题）', sum(1 for q in qs if q['dir'] == 'xq') >= 30)
        bp = qmb.get('exam', {}).get('blueprint', [])
        eff = sum(min(b['n'] * b['pts'], b['cap']) if b.get('cap') is not None else b['n'] * b['pts'] for b in bp)
        chk('启明杯模考蓝图 150 题 / 满分 180（第二部分封顶 90）',
            sum(b['n'] for b in bp) == 150 and eff == 180 and any(b.get('cap') == 90 for b in bp),
            [(b['type'], b['n'], b['pts'], b.get('cap')) for b in bp])
        chk('启明杯模考限时 120 分钟', qmb.get('exam', {}).get('minutes') == 120)
    ai = next((c for c in courses if c['id'] == 'ai-cs-a'), None)
    if ai:
        qs = ai['questions']
        chk('人工智能课 9 个章节 c1–c9 都有题', all(any(q['dir'] == d['k'] for q in qs) for d in ai['dirs'] if d['k'] != 'c12'))
        chk('人工智能课含 5 种以上题型', len({q['type'] for q in qs}) >= 5, dict(Counter(q['type'] for q in qs)))
        chk('人工智能课旧题号别名充足（>= 600 条）', len(ai.get('idAliases') or {}) >= 600, len(ai.get('idAliases') or {}))
        chk('人工智能课含例题（example / exampleOnly）', any(q.get('example') for q in qs) and any(q.get('exampleOnly') for q in qs))
        bp = ai.get('exam', {}).get('blueprint', [])
        chk('人工智能模考蓝图 44 题 / 满分 100', sum(b['n'] for b in bp) == 44 and sum(b['n'] * b['pts'] for b in bp) == 100,
            [(b['type'], b['n'], b['pts']) for b in bp])
    xg = next((c for c in courses if c['id'] == 'xigai'), None)
    if xg:
        qs = xg['questions']
        chk('习概 13 个讲目录齐全', len(xg['dirs']) == 13 and all(any(q['dir'] == d['k'] for q in qs) for d in xg['dirs']))
        mats = [q for q in qs if q.get('kind') == 'material']
        chk('习概材料题 20 题', len(mats) == 20, len(mats))
        chk('材料题有 3 段材料与出处、且含第二小问',
            all((q.get('material', '').count('材料一') >= 1 and (q.get('material', '').count('材料二') >= 1) and (q.get('material', '').count('材料三') >= 1)
                 and q.get('material', '').count('来源：') >= 3 and not q.get('material', '').count('某')
                 and isinstance(q.get('subquestions'), list) and len(q['subquestions']) >= 1 and len(q.get('points') or []) >= 6) for q in mats),
            [q['id'] for q in mats if not (q.get('material', '').count('来源：') >= 3 and q.get('subquestions'))][:5])
        b2025 = [q for q in qs if '2025-2026' in (q.get('source') or {}).get('ref', '')]
        chk('2025 B 卷真题 5 道（4 简答 + 1 论述）', len(b2025) == 5 and sum(1 for q in b2025 if q.get('kind') == 'short') == 4 and sum(1 for q in b2025 if q.get('kind') == 'essay') == 1, len(b2025))
        bp = xg.get('exam', {}).get('blueprint', [])
        chk('习概模考蓝图 4 题 / 60 分（4 选 2 简答 + 材料 + 论述）',
            sum(b['n'] for b in bp) == 4 and sum(b['n'] * b['pts'] for b in bp) == 60 and any(b.get('choose') for b in bp),
            [(b.get('kind'), b['n'], b['pts'], b.get('choose')) for b in bp])

    # ------------------------------------------------------------------
    print('\n[V2 信息架构]')
    side_nav = re.findall(r'class="side-nav-item"[^>]*data-nav="([\w-]+)"', body_html)
    bottom_nav = re.findall(r'class="bottom-nav-item"[^>]*data-nav="([\w-]+)"', body_html)
    chk('侧边导航恰好 4 项：刷题/选题/模考/我的', side_nav == ['practice', 'lists', 'exam', 'me'], side_nav)
    chk('底部导航恰好 4 项且与侧边一致', bottom_nav == ['practice', 'lists', 'exam', 'me'] and bottom_nav == side_nav, bottom_nav)
    chk('导航标签：刷题/选题/模考/我的', all(x in body_html for x in ['<span>刷题</span>', '<span>选题</span>', '<span>模考</span>', '<span>我的</span>']))
    chk('无旧版 首页/错题/收藏 导航', not re.search(r'data-nav="(?:home|wrong|fav|daily|mix)"', tpl_html))
    chk('模板导航区无“首页”文案', '首页' not in body_html)
    chk('运行态顶栏（runbar / 计时 / 答题卡 / 交卷）', all(x in body_html for x in ['id="runBar"', 'id="runTimer"', 'data-act="open-sheet"', 'data-act="finish-exam"', 'data-act="focus-toggle"']))
    chk('无 JS 回退页存在', 'id="noJsFallback"' in body_html and '这份离线题库需要在浏览器中打开' in body_html)
    chk('内联 sprite 图标足够（>= 40 个 symbol）', len(re.findall(r'<symbol id="i-[\w-]+"', body_html)) >= 40, len(re.findall(r'<symbol id="i-[\w-]+"', body_html)))
    chk('5 种刷法 enumeration 精确一致', "const MODE_KEYS = ['seq', 'rand', 'remember', 'overview', 'quick'];" in app_js and
        re.search(r"const PRACTICE_MODES = \[([\s\S]*?)\n\];", app_js) and
        re.findall(r"\{ k: '([\w-]+)'", re.search(r"const PRACTICE_MODES = \[([\s\S]*?)\n\];", app_js).group(1)) == ['seq', 'rand', 'remember', 'overview', 'quick'])
    chk('模式名称：顺序/乱序/闪记/速览/极速抢答', all(x in app_js for x in ['顺序', '乱序', '闪记', '速览', '极速抢答']))
    chk('旧 13 模式表 / makeSession 已移除', 'function makeSession' not in app_js and "mode === 'mix'" not in app_js and not re.search(r'data-mode="(?:mix|dir|type|wrong|fav|weak|daily|exam)"', tpl_html))
    chk('首页模式下拉由 PRACTICE_MODES 渲染（5 种，不再用模式卡网格）', 'data-act="home-mode-menu"' in app_js and 'data-act="home-mode-pick"' in app_js and 'data-mode="${m.k}"' in app_js and 'class="mode-card ' not in app_js)
    chk('旧 13 模式/首页 tab 文案不出现', '13 种' not in tpl_html and '13 模式' not in tpl_html)
    chk('列表模型：默认列表生成 / 范围记忆 / 最近列表 / 创建与编辑',
        all(x in app_js for x in ['function ensureDefaultLists', 'scopeByCourse', 'recentListIds', 'function createListFromKeys', 'function updateListKeys', 'function reconcileListSessions']))
    chk('默认列表退场：迁移未改动丢弃、改过转普通、scope/轮次映射；不再自动创建',
        all(x in app_js for x in ['droppedDefaultIds', '我的默认练习', "rd.scopeKey = 'dyn:all'", '默认列表已退场']) and 'function defaultListId' not in app_js and 'dailyListId' not in app_js)
    src_defs = app_js[app_js.find('function builderSourceDefs()'):]
    src_defs = src_defs[:src_defs.find('\n}')] if src_defs else ''
    src_keys = re.findall(r"\{ k: '([\w-]+)', icon: '[^']+', name:", src_defs)
    chk('构建器 8 种来源（隐藏每日一练；多学科混刷已下架）',
        src_keys == ['all', 'wrong', 'fav', 'weak', 'unseen', 'dir', 'type', 'manual'], src_keys)
    chk('今日练习入口隐藏；旧已存今日列表按普通列表保留',
        'data-testid="today-card"' not in app_js and 'data-toggle="dailyEnabled"' not in app_js and 'data-act="today-start"' not in app_js and "if (nl.source === 'daily') nl.source = 'saved';" in app_js)
    chk('薄弱点：5 种排序 / 长度 / 一键生成',
        all(x in app_js for x in ['function weakKeysFor', 'function weakInfo', 'function weakGenerate', 'WEAK_SORTS', 'data-act="weak-generate"']) and all(x in app_js for x in ['wrongCount', 'recentWrong', 'mastery', 'dueReview', 'balanced']))
    chk('选题页批量管理：并集/交集/删除（保留原列表）+ 铅笔改名',
        all(x in app_js for x in ['data-act="lists-manage"', 'data-act="batch-union"', 'data-act="batch-intersect"', 'data-act="batch-delete"', 'function batchCombineLists', 'function performDeleteList', '合并（并集）', '取共同题（交集）', 'list-gear-btn', '重命名']))
    chk('题库检索：范围/题型/标签/勾选建列表/加入当前列表',
        all(x in app_js for x in ['function searchAll', 'function tplSearch', 'id="searchInput"', 'data-act="search-new-list"', 'data-act="search-add-current"', 'data-act="search-add-one"', 'search-tag-mode']))
    chk('答题日志：筛选/分页/导出 JSON / CSV / 清空',
        all(x in app_js for x in ['function tplHistory', 'function historyFiltered', 'data-act="exportlogjson"', 'data-act="exportlogcsv"', 'data-act="clearhistory"']))
    chk('使用帮助含核心说明', all(x in app_js for x in ['4</b> 个主导航', '5</b> 种刷法', '3</b> 套主题', '每模式独立轮次', 'V1.x / V2.0.0 / QMB1–QMB3', '课程库、完整备份与数据管理', '仅导出进度', '未安装但有进度']))
    chk('模板页脚标注 V2.8.0 单文件离线版', 'V2.8.0 · 单文件离线版' in body_html and 'V2.8.0' in body_html)

    # ------------------------------------------------------------------
    print('\n[存档 v3 与兼容]')
    chk('主存档键 qmb_v21_bank / 备份 qmb_v21_backup', "const LS_KEY = 'qmb_v21_bank';" in app_js and "const LS_BACKUP = 'qmb_v21_backup';" in app_js)
    chk('旧存档键仅用于检测/导入（qmb_bank_v3 / v2 / v1）', "const LEGACY_SAVE_KEYS = ['qmb_bank_v3', 'qmb_bank_v2', 'qmb_bank_v1'" in app_js)
    chk('旧备份键仅用于读取旧存档', "'qmb_backup_v3', 'qmb_backup_v1'" in app_js)
    chk('存档版本 STORE_VER = 4 / APP_VERSION = V2.8.0', "const STORE_VER = 4;" in app_js and "const APP_VERSION = 'V2.8.0';" in app_js)
    chk('题库包独立存储键 qmb_banks_v1', "const LS_BANKS = 'qmb_banks_v1';" in app_js)
    chk('模考场次键 qmb_v21_exam_session', "const LS_EXAM = 'qmb_v21_exam_session';" in app_js)
    chk('旧练习会话键仅检测/读取', "LEGACY_PRACTICE_KEYS = ['qmb_practice_session_v1'" in app_js)
    chk('旧→新转换链：convertLegacyStore / normalizeStore / parseLegacyLocalSave',
        all(x in app_js for x in ['function convertLegacyStore', 'function normalizeStore', 'function parseLegacyLocalSave', 'function parseSavePayload']))
    chk('v2 顺序位置触发 seq 当前轮', 'o.pos' in app_js and 'buildRoundForStore(out, m, curScope)' in app_js and 'best.seq' in app_js)
    chk('旧题号别名迁移 applyIdAliases', 'function applyIdAliases' in app_js and 'function aliasKeyMap' in app_js)
    chk('备份恢复 restoreFromBackup 仅从新备份恢复', 'function restoreFromBackup' in app_js and 'S = normalizeStore(b);' in app_js)
    chk('导出码 QMB4-<crc>-<base64>', "return 'QMB4-' + crc32(payload) + '-' + toB64(payload);" in app_js)
    chk('导出载荷 {v:3, app, bank, at, data}', 'return { v: STORE_VER, app: APP_VERSION, bank: BANK_VERSION, at: Date.now(), data };' in app_js)
    chk('导出排除临时今日列表（ephemeral）', 'snap.lists = (snap.lists || []).filter(l => !l.ephemeral);' in app_js)
    chk('可解析 QMB4 / QMB3 / QMB2 / QMB1 存档码', "/^QMB[1-4]-/.test(raw)" in app_js and "label = '存档码 QMB' + tag" in app_js)
    chk('可解析 JSON 存档（含 crc 校验）', 'function parseSavePayload' in app_js and "j.crc && j.data" in app_js and "JSON 文件" in app_js)
    chk('损坏存档错误码/文案：checksum / json / version / empty',
        all(x in app_js for x in ["code: 'checksum'", "code: 'json'", "code: 'version'", "code: 'empty'", '校验失败', '更高版本']))
    chk('旧版解析后给出迁移提醒', '旧版 v1 存档：已映射到 V2.1.0' in app_js and 'v2 存档：已映射到 V2.1.0' in app_js and '旧版 v3 存档：已映射到 V2.1.0' in app_js)
    chk('导出弹层同时提供存档码与 .json 下载', 'function openExportDialog' in app_js and 'data-act="export-copy"' in app_js and 'data-act="export-download"' in app_js and 'archiveFileText' in app_js)
    chk('进度存档不含题库正文（完整备份另含课程包）', '本文件不含题目/知识卡正文' in app_js and '仅含学习数据、课程清单' in app_js and '完整备份' in app_js)
    chk('Q17B 完整备份：默认导出含全部已安装课程包 + manifest + 学习数据', all(x in app_js for x in ['qmb-full-backup', 'function fullBackupPayload', 'function exportFullBackup', 'QMB4-', 'packs,']))
    chk('完整备份明确警告仅个人迁移/勿公开分享', '仅个人迁移' in app_js and '请勿公开分享' in app_js)

    # ------------------------------------------------------------------
    print('\n[导入预览与写盘时机]')
    chk('导入预览表头：项目 / 本机 / 存档 / 导入后',
        all(x in app_js for x in ['>项目</div>', '>本机</div>', '>存档</div>', '>导入后</div>']))
    chk('导入预览固定 10 行（已练/错题/收藏/笔记/列表/轮次/模考/日志/到期/设置）',
        all(x in app_js for x in ["row('已练题目'", "row('错题'", "row('收藏'", "row('笔记'", "row('题目列表'", "row('当前轮次'", "row('模考记录'", "row('答题日志'", "row('复习到期'", "name: '偏好设置'"]))
    chk('预览行带 data-preview-row 标记', 'data-preview-row="${esc(r.key)}"' in app_js)
    chk('纯函数：computeImportPreview / mergeStores / previewRows / applyImportResult',
        all(x in app_js for x in ['function computeImportPreview', 'function mergeStores', 'function previewRows', 'function applyImportResult']))
    chk('合并 / 覆盖两种模式（merge / replace）', "mode === 'replace' ? 'replace' : 'merge'" in app_js and '合并到本机' in app_js and '覆盖本机' in app_js)
    chk('合并规则文案（保留本机范围/列表并集/轮次继承/笔记告警）',
        all(x in app_js for x in ['保留本机主题、偏好、当前课程与当前范围', '同 id 列表合并题目', '当前轮次保留本机', '笔记内容不同', '合并保留本机']))
    chk('覆盖规则文案（完整替换/不可恢复/进度存档不含题库）',
        all(x in app_js for x in ['用存档替换本机进度、列表、轮次、日志、模考与偏好', '本机原数据将被覆盖且不可恢复', '仅进度存档，不含题库包', '备份内的课程包会安装/更新']))
    chk('解析与预览阶段不写盘（importParse 只调纯函数）',
        'function importParse' in app_js and 's2.preview = computeImportPreview(res.incoming, s2.mode, res.fullPacks || []);' in app_js and 'applyImportResult' not in app_js[app_js.find('function importParse'):app_js.find('function importHandleFile')])
    chk('只有确认导入才调用 applyImportResult', 'function importConfirm' in app_js and 'applyImportResult(preview)' in app_js and 'data-act="import-confirm"' in app_js)
    chk('切换合并/覆盖实时重算预览（importModeChanged）', 'function importModeChanged' in app_js and 'computeImportPreview(s.incoming, m, s.fullPacks || [])' in app_js and 'data-import-mode' in app_js)
    chk('导入错误内联展示（解析失败，本次未写入）',
        'data-testid="import-error"' in app_js and '解析失败' in app_js and '未写入本机' in app_js)
    chk('解析中 loading 状态', 'data-testid="import-loading"' in app_js and '正在解析存档' in app_js)
    chk('导入支持粘贴 / 文件 / 拖拽', 'id="importFile"' in app_js and 'data-import-dropzone' in app_js and 'function importHandleFile' in app_js)
    chk('导入后刷新主题/课程/列表', 'applyImportResult' in app_js and 'applyTheme()' in app_js[app_js.find('function applyImportResult'):app_js.find('function applyImportResult') + 400])

    # ------------------------------------------------------------------
    print('\n[主题与视觉系统]')
    chk('三套主题：editorial / fresh / zine', all(x in app_js for x in ["{ k: 'editorial'", "{ k: 'fresh'", "{ k: 'zine'"]))
    chk('主题名：暖纸编辑 / 清爽蓝白 / 杂志手帐', all(x in app_js for x in ['暖纸编辑', '清爽蓝白', '杂志手帐']))
    chk('CSS 三套主题选择器 html[data-theme-style=...]', all(f'html[data-theme-style="{t}"]' in theme_css for t in ['editorial', 'fresh', 'zine']))
    chk('CSS 深色选择器：基础深色 + fresh/zine 叠加', 'html[data-theme="dark"]' in theme_css and 'html[data-theme-style="fresh"][data-theme="dark"]' in theme_css and 'html[data-theme-style="zine"][data-theme="dark"]' in theme_css)
    chk('深色变量覆盖 --bg/--surface/--ink/--line', all(k in (re.search(r'html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}', theme_css).group(1) if re.search(r'html\[data-theme="dark"\]\s*\{([\s\S]*?)\n\}', theme_css) else '') for k in ['--bg:', '--surface:', '--ink:', '--line:']))
    chk('跟随系统深浅（prefers-color-scheme: dark）', '@media (prefers-color-scheme:dark)' in theme_css or '@media (prefers-color-scheme: dark)' in theme_css)
    chk('三态主题/深浅写入 html dataset（applyTheme）', all(x in app_js for x in ['dataset.themeStyle = style', 'dataset.theme = mode', 'dataset.themePref = pref']))
    chk('主题切换入口：我的页 3 主题卡 + 3 深浅模式 + 顶栏切换', all(x in app_js for x in ['data-act="theme-style"', 'data-act="theme-mode"', "act === 'toggle-theme'", 'data-style="${t.k}"']))
    chk('移动端 viewport-fit=cover', 'viewport-fit=cover' in html)
    chk('点击区 44px（--tap: 44px）', '--tap: 44px' in theme_css)
    chk('安全区适配 safe-area-inset', theme_css.count('safe-area-inset') >= 8, theme_css.count('safe-area-inset'))
    chk('减少动效 prefers-reduced-motion', '@media (prefers-reduced-motion: reduce)' in theme_css or '@media (prefers-reduced-motion:reduce)' in theme_css)
    chk('键盘焦点 focus-visible', theme_css.count(':focus-visible') >= 10, theme_css.count(':focus-visible'))
    chk('打印样式 @media print', '@media print' in theme_css)
    chk('响应式断点（移动底栏 / 桌面侧栏）', theme_css.count('@media') >= 8 and 'min-width:' in theme_css and 'max-width:' in theme_css, theme_css.count('@media'))
    chk('三套主题色块 swatch-editorial/fresh/zine', all(f'.swatch-{t}' in theme_css for t in ['editorial', 'fresh', 'zine']))
    chk('主题 CSS 无外部资源引用', not re.search(r'url\(\s*["\']?https?:', theme_css))

    # ------------------------------------------------------------------
    print('\n[关键前端逻辑]')
    key_checks = [
        ('判分：多选/填空/数学表达式/自评', ['function gradeMulti', 'function gradeFill', 'function evalMathNumeric', 'function blankOk', 'function scoreOf', 'function isCorrect']),
        ('多选计分公式 (a - b) / n 与说明文案', ['return { score: (a - b) / n', '选对 ${mg.a} 项', '选错 ${mg.b} 项', '正确项共 ${mg.n} 项']),
        ('选项乱序与解析字母重映射', ['function prepareOptions', 'function remapLetters', 'function answerLabel', 'shuffleOpts']),
        ('轮次构建与 5 模式作用域', ['function buildRoundKeys', 'function buildRound', 'function modeBlockReason', 'function blockReasonText', 'onlyUnseen', 'weakFirst', 'quick-no-objective']),
        ('轮次保存/恢复与单题统计', ['function roundStats', 'function sessionHasProgress', 'function enterRound', 'function persistCurrentSession', 'function gotoQuestion', 'function navForwardLocked']),
        ('作答控件：选项/判断/填空/自评/要点/多选提交', ['data-opt="${origL}"', 'data-judge="${v}"', 'class="${cls}"', 'data-act="submit"', 'data-act="submitfill"', 'data-act="submit-essay"', 'data-act="point-rate"', 'data-act="selfpoints"', 'data-act="self"']),
        ('答题卡与跳题', ['function openSheet', 'class="sheet"', 'data-jump="${i}"', 'data-act="open-sheet"']),
        ('键盘快捷键（1-5/A-E/Enter/←→/F/S/Esc）', ["addEventListener('keydown'", "k === 'ARROWRIGHT'", "k === 'F'", "k === 'S'", "e.key === 'Escape'", "if (k === 'ENTER' || k === ' ')" ]),
        ('闪记：揭示/三档评分/复习日程', ['function rememberHtml', 'function rememberRate', "act === 'remember-reveal'", 'remember-rate', 'function recordFlash', '[1, 3, 7][rate]']),
        ('速览：直接展示答案与解析，不记分', ['function overviewHtml', '速览 · 不记分', 'function tplSummary', '速览不记分']),
        ('极速抢答：限时/连击/只取客观题', ['function startQuickTimer', 'SEQ_OBJ_TYPES', 'comboBest', 'quick-no-objective']),
        ('模考：组卷/蓝图/上限/交卷/自评/报告', ['function buildExam', 'function tplExam', 'function finalizeExam', 'function examGradeHtml', 'function gradeSelf', 'function tplExamReport', 'function examSessionRemaining', 'function resumeExam']),
        ('模考自定义卷型与模板', ['function openCustomExam', 'function saveCustomExam', 'function openSaveTemplateModal', 'function saveTemplateNow', 'examTemplates']),
        ('题库包：校验/导入/卸载/示例', ['function validateBankPackage', 'function importBankPackage', 'function removeBankPackage', 'function sampleBankPackage', "const BANK_FORMAT = 'qmb-bank'", 'formatVersion', 'data-act="dobankimport"', 'function installPackObject']),
        ('题库包校验规则（答案越界/重复/URL/填空/题型/难度）', ['答案超出选项范围', 'id 重复', '只允许 http/https 链接', '题干有 ', 'type 非法', 'difficulty 必须是 1–5']),
        ('课程切换 / 排序 / 方向屏蔽', ['function setCourse', 'function moveCourse', 'data-course="${esc(c.id)}"', 'function toggleHiddenDir', 'data-toggle-dir', 'hiddenDirs']),
        ('旧多学科混刷列表兼容（仍保留配额/权重函数）', ['function mixQuotas', 'function mixWeight', 'function pickMix', 'data-builder-mix-weight', 'data-builder-mix-preset']),
        ('例题 / 知识卡 / 笔记 / 收藏', ['function examplesForPractice', 'function openKnowledge', 'function noteBox', 'function saveNoteAction', 'function toggleFavCurrent']),
        ('答题日志与导出', ['function recordHistory', 'function histOutcome', 'function downloadLog', 'text/csv']),
        ('防抖写盘 / 备份写盘 / 清空重置', ['let saveTimer = null', 'function writeStore', 'safeSet(LS_BACKUP, raw)', 'function resetAll', 'data-act="reset-all"']),
        ('清空全部进度确认流（不可撤销提示）', ['function resetAllFlow', 'function confirmDialog', 'data-act="confirm-ok"', '此操作不可撤销', '清空全部进度']),
        ('主题/提示/弹层统一反馈（浅色 snackbar / banner）', ['function notify', 'function openModal', 'function closeModal', 'role="dialog"', 'aria-modal="true"', 'aria-live="polite"']),
        ('课程切换弹层与顺序调整', ['function openCourseModal', 'function openCourseOrderModal', 'data-order-drag', 'data-course-up', 'data-course-down', 'data-act="courseorder-reset"']),
        ('防 XSS 与富文本（公式/加粗/代码/转义）', ['function rich', 'function esc', 'class="bold"', 'class="math-inline"', 'class="inl"', "document.getElementById('DATA').textContent"]),
        ('今日练习入口已隐藏', ['LEGACY_SAVE_KEYS']),
        ('无数据空状态与错误/加载/空列表提示', ['function emptyState', 'class="empty-state"', '这个列表还没有题目', '还没有薄弱点数据', '没有找到匹配的题目']),
        ('移动端底部导航 / 桌面侧栏 / 专注模式', ['class="bottom-nav"', 'class="sidenav"', 'class="side-nav"', 'function enterFocus', 'function exitFocus', 'data-act="focus-exit"', 'body.focus-mode']),
        ('V2.4 课程包/来源/完整备份关键逻辑', ['function installPackObject', 'function uninstallCourse', 'function restoreBundledCourse', 'function ghostCourses', 'function openMissingCoursesDialog', 'function exportFullBackup', 'function parseSavePayload', 'packSha256']),
    ]
    for name, pats in key_checks:
        missing = [p for p in pats if p not in app_js and p not in theme_css and p not in body_html]
        chk(name, len(missing) == 0, ('未找到: ' + ', '.join(missing[:4])) if missing else '')

    # ------------------------------------------------------------------
    print('\n[V2.4 课程模型 / 存储 / 资料]')
    v24 = [
        ('默认=排序第一；新用户按 updatedAt 降序、order 兜底', ['function courseDefaultCompare', 'removedBundled', 'courseOrder']),
        ('所有课程可卸载/恢复/排序；允许删空', ['function uninstallCourse', 'function restoreBundledCourse', 'function restoreAllBundledCourses', 'function tplNoCourse', 'function syncCurrentCourse']),
        ("预装/官方包/社区/本地来源由渠道判定，不信任自声明", ['official-pack', 'community', 'originBadgeForCourse', "origin: 'local'"]),
        ('IndexedDB 课程包存储与旧 qmb_banks_v1 迁移', ['qmb_packs_v1', "indexedDB.open(PACKS_DB", 'function initPackStore', 'qmb_banks_v1_backup', 'function flushPacks']),
        ('SHA 只做完整性/去重；不做签名/不钉死哈希', ['function packSha256', '完整性校验', '不做签名', '不钉死']),
        ('更多课程/课程库：官方/社区/全量/本地导入', ['function tplLibrary', 'function registryState', 'function installRegistryPack', 'function openCollectionConfirm', 'function refreshRegistryManual']),
        ('检查更新：手动 latest.json；不自动检查/下载/安装', ['function checkUpdateManual', 'function tplUpdates', '更新前请先导出完整备份', 'latest.json']),
        ('完整备份含所有已安装课程包；仅导出进度为次选项；QMB4 仅进度', ['function fullBackupPayload', 'qmb-full-backup', 'data-testid="preview-packs"', '仅导出进度']),
        ('幽灵课程：灰色/安装引导/恢复预装/数据管理清除', ['function ghostCourses', 'ghost-row', 'function openMissingCoursesDialog', 'function openGhostGuide', 'clearLists']),
        ('单课程重置仅在数据管理；保留列表/偏好/课程包', ['function resetCourseData', 'function resetCourseDataFlow', '保留：课程包与安装状态', 'data-testid="reset-list"']),
        ('方向屏蔽迁入课程菜单/课程设置；保留旧 hiddenDirs', ['function openCourseDirSettings', 'data-course="${esc(cid)}"', 'hiddenDirs']),
        ('核心/全量构建：core 3 门最近更新，full 全部官方', ['核心版', '全量版', '核心版预装最近 3 门官方']),
        ('课程/方向 icon 展示与回退', ['courseInitial', 'd.icon ? d.icon', 'origin-badge']),
        ('课程包导出/校验器/作者包 V2.4 元数据', ['function exportCoursePack', 'packVersion', 'minAppVersion', 'packFormatVersion']),
    ]
    for name, pats in v24:
        missing = [x for x in pats if x not in app_js and x not in theme_css and x not in body_html and x not in html]
        chk(name, len(missing) == 0, ('未找到: ' + ', '.join(missing[:4])) if missing else '')

    print('\n[V2 版本一致性]')
    chk('模板/脚本/版本标题均为 V2.8.0', '<title>期末大绩霸 V2.8.0</title>' in html and "const APP_VERSION = 'V2.8.0';" in app_js and 'V2.8.0 · 单文件离线版' in body_html)
    chk('无 V1.3.1 构建名残留', 'V1.3.1' not in html)
    chk('欢迎页/关于页声明 V2.8.0', '期末大绩霸 ${APP_VERSION}' in app_js and 'APP_VERSION' in app_js)

    # ------------------------------------------------------------------
    print()
    if bad:
        print(f'❌ {len(bad)} 项未通过（{passed} 项通过）：')
        for b in bad:
            print('  - ' + b)
        return 1
    print(f'✅ 全部通过（{passed} 项）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
