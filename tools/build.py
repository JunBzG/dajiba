#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 courses/<课程>/ + tools/template.html 打包成单文件网页。

目录约定：
    courses/<课程id>/course.json   课程元数据（名称、方向、模考配置）
    courses/<课程id>/*.json        题库（数组，可多个文件；按文件名排序拼接）

用法：
    python3 tools/build.py                 # 输出 dist/期末大绩霸V2.2.0.html
    python3 tools/build.py out.html        # 指定输出文件

做的事：
    1. 读取所有课程（course.json），按 order 排序
    2. 拼接每门课的题库，补全 dir / course / key 字段，做轻量自检
    3. 序列化成 {v, built, courses:[...]} 注入 template.html 的 __DATA__
    4. 写出单文件 HTML（完全离线可用）
"""
import datetime
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES_DIR = os.path.join(ROOT, 'courses')
TPL = os.path.join(ROOT, 'tools', 'template.html')
PLACEHOLDER = '__DATA__'
TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}


def course_folders():
    out = []
    for meta_path in glob.glob(os.path.join(COURSES_DIR, '*', 'course.json')):
        out.append(os.path.dirname(meta_path))
    out.sort(key=lambda d: (json.load(open(os.path.join(d, 'course.json'), encoding='utf-8')).get('order', 99), d))
    return out


def load_questions(folder, meta, errs):
    files = sorted(p for p in glob.glob(os.path.join(folder, '*.json'))
                   if os.path.basename(p) not in ('course.json', 'knowledge.json'))
    qs = []
    dirs = {d['k'] for d in meta.get('dirs', [])}
    for path in files:
        name = os.path.basename(path)
        try:
            data = json.load(open(path, encoding='utf-8'))
        except Exception as e:  # noqa: BLE001
            errs.append(f'{meta["id"]}/{name}: 解析失败 {e}')
            continue
        if not isinstance(data, list):
            errs.append(f'{meta["id"]}/{name}: 顶层不是数组')
            continue
        for i, q in enumerate(data):
            tag = f'{meta["id"]}/{name}#{i}'
            if not isinstance(q, dict):
                errs.append(f'{tag}: 不是对象')
                continue
            q.setdefault('dir', str(q.get('id', ''))[:2])
            if q['dir'] not in dirs:
                errs.append(f'{tag} {q.get("id")}: dir={q["dir"]!r} 不在 course.json 的 dirs 中')
            if q.get('type') not in TYPES:
                errs.append(f'{tag} {q.get("id")}: type 非法 {q.get("type")!r}')
            need = ['id', 'topic', 'difficulty', 'stem', 'explain', 'source', 'tags']
            typ = q.get('type')
            if typ in ('single', 'multi'):
                need += ['options', 'answer']
            elif typ == 'judge':
                need += ['answer']
            elif typ == 'fill':
                need += ['blanks']
            elif typ in ('calc', 'short'):
                need += ['answerText']
            for k in need:
                if k not in q:
                    errs.append(f'{tag} {q.get("id")}: 缺字段 {k}')
            qs.append(q)
    ids = {}
    for q in qs:
        if q.get('id') in ids:
            errs.append(f'{meta["id"]}: id 重复 {q.get("id")}')
        ids[q.get('id')] = 1
    return qs


def main():
    outfile = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist', '期末大绩霸V2.2.0.html')
    os.makedirs(os.path.dirname(os.path.abspath(outfile)), exist_ok=True)
    errs = []
    courses = []
    for folder in course_folders():
        meta = json.load(open(os.path.join(folder, 'course.json'), encoding='utf-8'))
        missing = [k for k in ('id', 'name', 'dirs') if not meta.get(k)]
        if missing:
            errs.append(f'{folder}: course.json 缺字段 {missing}')
            continue
        qs = load_questions(folder, meta, errs)
        if not qs:
            errs.append(f'{meta["id"]}: 题库为空')
        # 旧题号别名：旧号必须已不在题库中，目标必须存在，不能自指/链式
        aliases = meta.get('idAliases') or {}
        if not isinstance(aliases, dict):
            errs.append(f'{meta["id"]}: idAliases 必须是对象')
            aliases = {}
        idset = {q.get('id') for q in qs}
        for old, new in aliases.items():
            if old == new or old in idset:
                errs.append(f'{meta["id"]}: idAliases 旧号 {old} 仍存在或是自指')
            if new not in idset:
                errs.append(f'{meta["id"]}: idAliases {old} → {new} 目标不存在')
            if new in aliases:
                errs.append(f'{meta["id"]}: idAliases 链式 {old} → {new} → {aliases[new]}')
        for q in qs:
            q['course'] = meta['id']
            q['key'] = meta['id'] + '/' + q['id']
        courses.append({
            'id': meta['id'],
            'name': meta['name'],
            'short': meta.get('short') or meta['name'],
            'icon': meta.get('icon', '📚'),
            'color': meta.get('color', '#2a5cf0'),
            'desc': meta.get('desc', ''),
            'credits': meta.get('credits', ''),
            'author': meta.get('author', ''),
            'authorUrl': meta.get('authorUrl', ''),
            'order': meta.get('order', 99),
            'exam': meta.get('exam', {}),
            'dirs': meta['dirs'],
            'idAliases': aliases,
            'questions': qs,
        })

    if errs:
        print(f'自检发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1

    # 知识卡：存放在 course.json 的 knowledge 字段（按课程 id 命名空间）；旧版 knowledge.json 作为兼容回退
    knowledge = {}
    for folder in course_folders():
        meta = json.load(open(os.path.join(folder, 'course.json'), encoding='utf-8'))
        kd = meta.get('knowledge')
        if kd is not None:
            if not isinstance(kd, dict):
                errs.append(f'{meta.get("id")}/course.json: knowledge 必须是对象')
            else:
                knowledge[meta.get('id')] = kd
            continue
        kp = os.path.join(folder, 'knowledge.json')
        if os.path.isfile(kp):
            try:
                kd = json.load(open(kp, encoding='utf-8'))
                if not isinstance(kd, dict):
                    errs.append(f'{meta.get("id")}/knowledge.json: 顶层必须是对象')
                else:
                    knowledge[meta.get('id')] = kd
            except Exception as e:  # noqa: BLE001
                errs.append(f'{meta.get("id")}/knowledge.json: 解析失败 {e}')
    payload = {
        'v': 2,
        'built': datetime.date.today().isoformat(),
        'courses': courses,
        'knowledge': knowledge,
    }
    if errs:
        print(f'自检发现 {len(errs)} 个问题：')
        for e in errs[:40]: print('  x', e)
        return 1

    tpl = open(TPL, encoding='utf-8').read()
    if PLACEHOLDER not in tpl:
        print('模板缺少占位符', PLACEHOLDER)
        return 1
    # V2.0.0：显式按编号拼接 tools/app/*.js（不再使用旧的 tools/app.js 单体）
    app_dir = os.path.join(ROOT, 'tools', 'app')
    module_order = ['10-model.js', '20-store.js', '30-select.js', '35-utils.js', '40-shell.js', '50-practice.js', '55-run.js', '60-lists.js', '65-builder.js', '68-search.js', '70-exam.js', '80-me.js', '90-events.js']
    modules = []
    for name in module_order:
        path = os.path.join(app_dir, name)
        if not os.path.isfile(path):
            print(f'缺少模块: {path}')
            return 1
        modules.append(open(path, encoding='utf-8').read())
    app_js = '\n'.join(modules)
    css_path = os.path.join(app_dir, 'theme.css')
    if not os.path.isfile(css_path):
        print(f'缺少样式文件: {css_path}')
        return 1
    theme_css = open(css_path, encoding='utf-8').read()
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    # 关键：避免题干里的 </script> 截断文档（JSON 允许 \/，内容不变）
    raw = raw.replace('</', '<\\/')
    # KaTeX：内联 JS/CSS/woff2 字体，保证单文件离线可渲染公式
    kdir = os.path.join(ROOT, 'tools', 'katex')
    katex_css = ''
    katex_js = ''
    try:
        katex_css = open(os.path.join(kdir, 'katex.min.css'), encoding='utf-8').read()
        import base64 as _b64
        for fn in sorted(glob.glob(os.path.join(kdir, 'fonts', '*.woff2'))):
            b64 = _b64.b64encode(open(fn, 'rb').read()).decode('ascii')
            katex_css = katex_css.replace('url(fonts/' + os.path.basename(fn) + ')', 'url(data:font/woff2;base64,' + b64 + ')')
        katex_css = re.sub(r',url\(fonts/[^)]+\.woff\) format\("woff"\),url\(fonts/[^)]+\.ttf\) format\("truetype"\)', '', katex_css)
        katex_js = open(os.path.join(kdir, 'katex.min.js'), encoding='utf-8').read()
    except Exception as e:  # noqa: BLE001
        errs.append(f'KaTeX 资源加载失败: {e}')
    if errs:
        print(f'自检发现 {len(errs)} 个问题：')
        for e in errs[:40]: print('  x', e)
        return 1
    html = tpl.replace(PLACEHOLDER, raw).replace('__CSS__', theme_css).replace('__KATEX_CSS__', katex_css).replace('__KATEX_JS__', katex_js).replace('__APP__', app_js)

    with open(outfile, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)

    size = os.path.getsize(outfile)
    print(f'✅ 生成 {outfile}  ({size / 1024:.0f} KB)')
    for c in courses:
        types = {}
        for q in c['questions']:
            types[q['type']] = types.get(q['type'], 0) + 1
        print(f'   {c["name"]}: {len(c["questions"])} 题   {types}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
