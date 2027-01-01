#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 courses/<课程>/ + tools/template.html 打包成 V2.8.0 单文件网页与静态站点资产。

V2.8.0 输出（默认一次全部生成）：
    dist/期末大绩霸V2.8.0.html          全量版（全部官方课程预装，单文件）
    dist/期末大绩霸V2.8.0-core.html     核心版（最近更新的 3 门官方课程预装，单文件）
    dist/qimo-dajibaV2.8.0*.html        Release/Pages 直链文件名（与上面同源）
    dist/index.html                     Pages 首页（核心版 + manifest 链接）
    dist/full.html                      Pages 全量版（全量 + manifest 链接）
    dist/site.webmanifest + 图标        Pages 图标资产（来自 site/）
    dist/packs/… + registry.json        课程包与 Registry
    dist/latest.json                    静态更新清单
仓库内同时生成/更新：
    packs/official/<id>.qmb-bank.json   官方课程包（由 courses/ 生成，带 sha256）
    packs/registry.json                 官方+社区 Registry（同一仓库不同文件夹）
    latest.json                         静态更新清单（供 Pages/镜像/Release 引用）

用法：
    python3 tools/build.py                 # 全部生成
    python3 tools/build.py --no-site       # 只生成单文件与 packs（不复制 site 资产/不写 Pages 入口）
"""
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COURSES_DIR = os.path.join(ROOT, 'courses')
PACKS_DIR = os.path.join(ROOT, 'packs')
SITE_DIR = os.path.join(ROOT, 'site')
DIST_DIR = os.path.join(ROOT, 'dist')
TPL = os.path.join(ROOT, 'tools', 'template.html')
PLACEHOLDER = '__DATA__'
TYPES = {'single', 'multi', 'judge', 'fill', 'calc', 'short'}

APP_VERSION = '2.8.0'
APP_LABEL = 'V2.8.0'
RELEASED_AT = '2027-01-02'
SITE_BASE = 'https://junbzg.github.io/dajiba/'
REPO = 'https://github.com/JunBzG/dajiba'
RELEASE_TAG = f'{REPO}/releases/tag/v{APP_VERSION}'
AUTHOR_KIT_URL = f'{REPO}/releases/download/v{APP_VERSION}/qimo-dajiba-author-kit-{APP_LABEL}.zip'
# 国内主源：Gitee Release 附件（CORS 可用）；GitHub Pages/Release 仅作自动兜底。
GITEE_REPO = 'https://gitee.com/junbzg/qmdjb'
GITEE_RELEASE_TAG = f'{GITEE_REPO}/releases/tag/v{APP_VERSION}'
GITEE_RELEASE_DL = f'{GITEE_REPO}/releases/download/v{APP_VERSION}/'
GITEE_AUTHOR_KIT_URL = f'{GITEE_RELEASE_DL}qimo-dajiba-author-kit-{APP_LABEL}.zip'
CORE_SIZE = 3
PACK_FORMAT_VERSION = 2


def canonical_json(obj):
    """与 App 侧 packSha256() 一致的规范化 JSON：键排序、紧凑、UTF-8。"""
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def pack_sha256(obj):
    body = dict(obj)
    body.pop('sha256', None)
    return hashlib.sha256(canonical_json(body).encode('utf-8')).hexdigest()


def write_json(path, obj, compact=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        if compact:
            f.write(json.dumps(obj, ensure_ascii=False, separators=(',', ':'), sort_keys=False) + '\n')
        else:
            f.write(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
    return os.path.getsize(path)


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
            elif typ == 'calc' or typ == 'short':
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


def normalize_course_meta(meta):
    """课程元数据：打包进 DATA 与课程包的公共字段。"""
    out = {
        'id': meta['id'],
        'name': meta['name'],
        'short': meta.get('short') or meta['name'],
        'icon': meta.get('icon', '📚'),
        'color': meta.get('color', '#2a5cf0'),
        'desc': meta.get('desc', ''),
        'credits': meta.get('credits', ''),
        'author': meta.get('author', ''),
        'authorUrl': meta.get('authorUrl', ''),
        'license': meta.get('license', ''),
        'homepage': meta.get('homepage', ''),
        'order': meta.get('order', 99),
        'updatedAt': meta.get('updatedAt', ''),
        'version': meta.get('version', '1.0.0'),
        'minAppVersion': meta.get('minAppVersion', APP_VERSION),
        'packFormatVersion': meta.get('packFormatVersion', PACK_FORMAT_VERSION),
        'changelog': meta.get('changelog', ''),
        'exam': meta.get('exam', {}),
        'dirs': meta['dirs'],
        'idAliases': meta.get('idAliases') or {},
    }
    if meta.get('propositions'):
        out['propositions'] = meta['propositions']
    return out


def course_payload(meta, qs, knowledge):
    c = normalize_course_meta(meta)
    c['questions'] = qs
    return c


def pack_from_course(meta, qs, knowledge):
    """官方课程 → qmb-bank v2 包（含 course.knowledge 与顶层元数据）。"""
    meta_norm = normalize_course_meta(meta)
    course = dict(meta_norm)
    if knowledge is not None:
        course['knowledge'] = knowledge
    pack = {
        'format': 'qmb-bank',
        'formatVersion': PACK_FORMAT_VERSION,
        'packVersion': meta_norm['version'],
        'updatedAt': meta_norm['updatedAt'],
        'author': meta_norm['author'],
        'authorUrl': meta_norm['authorUrl'],
        'license': meta_norm['license'],
        'homepage': meta_norm['homepage'],
        'credits': meta_norm['credits'],
        'changelog': meta_norm['changelog'],
        'minAppVersion': meta_norm['minAppVersion'],
        'packFormatVersion': meta_norm['packFormatVersion'],
        'course': course,
        'questions': qs,
    }
    pack['sha256'] = pack_sha256(pack)
    return pack


def load_community_packs(errs):
    """读取 packs/community/*.qmb-bank.json；只收有明确作者/许可的社区包。"""
    out = []
    cdir = os.path.join(PACKS_DIR, 'community')
    for path in sorted(glob.glob(os.path.join(cdir, '*.qmb-bank.json'))):
        try:
            pack = json.load(open(path, encoding='utf-8'))
        except Exception as e:  # noqa: BLE001
            errs.append(f'社区课程包 {os.path.basename(path)}: 解析失败 {e}')
            continue
        cid = (pack.get('course') or {}).get('id')
        if not cid:
            errs.append(f'社区课程包 {os.path.basename(path)}: 缺 course.id')
            continue
        clean = dict(pack)
        clean.pop('sha256', None)
        if not clean.get('author') or not clean.get('license'):
            errs.append(f'社区课程包 {cid}: 缺作者或许可，不能收录')
            continue
        if clean.get('formatVersion') != PACK_FORMAT_VERSION:
            errs.append(f'社区课程包 {cid}: formatVersion 需为 {PACK_FORMAT_VERSION}')
            continue
        declared = pack.get('sha256')
        actual = pack_sha256(clean)
        if declared and declared != actual:
            errs.append(f'社区课程包 {cid}: sha256 与包内容不一致')
            continue
        clean['sha256'] = actual
        clean['_file'] = os.path.basename(path)
        clean['_size'] = os.path.getsize(path)
        out.append(clean)
    return out


def registry_entry(pack, status, download, download_fallback=''):
    course = pack.get('course') or {}
    return {
        'id': course.get('id'),
        'version': pack.get('packVersion') or course.get('version') or '1.0.0',
        'title': course.get('name') or course.get('id'),
        'short': course.get('short') or course.get('name') or course.get('id'),
        'icon': course.get('icon', '📚'),
        'color': course.get('color', '#0f766e'),
        'author': pack.get('author') or course.get('author') or '',
        'authorUrl': pack.get('authorUrl') or course.get('authorUrl') or '',
        'license': pack.get('license') or course.get('license') or '',
        'homepage': pack.get('homepage') or course.get('homepage') or '',
        'credits': pack.get('credits') or course.get('credits') or '',
        'size': pack.get('_size', 0),
        'sha256': pack.get('sha256', ''),
        'updatedAt': pack.get('updatedAt') or course.get('updatedAt') or '',
        'minAppVersion': pack.get('minAppVersion') or '2.4.0',
        'packFormatVersion': pack.get('packFormatVersion') or PACK_FORMAT_VERSION,
        'status': status,
        'summary': course.get('desc', ''),
        'download': download,
        'downloadFallback': download_fallback,
    }


def main():
    no_site = '--no-site' in sys.argv
    os.makedirs(DIST_DIR, exist_ok=True)
    errs = []
    loaded = []
    for folder in course_folders():
        meta = json.load(open(os.path.join(folder, 'course.json'), encoding='utf-8'))
        missing = [k for k in ('id', 'name', 'dirs') if not meta.get(k)]
        if missing:
            errs.append(f'{folder}: course.json 缺字段 {missing}')
            continue
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', str(meta.get('updatedAt', ''))):
            errs.append(f'{meta.get("id")}: updatedAt 必须为 YYYY-MM-DD（内容实质更新日）')
        qs = load_questions(folder, meta, errs)
        if not qs:
            errs.append(f'{meta["id"]}: 题库为空')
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
        # 知识卡：course.json 的 knowledge 优先；旧 knowledge.json 兼容回退
        knowledge = meta.get('knowledge')
        if knowledge is None:
            kp = os.path.join(folder, 'knowledge.json')
            if os.path.isfile(kp):
                try:
                    knowledge = json.load(open(kp, encoding='utf-8'))
                except Exception as e:  # noqa: BLE001
                    errs.append(f'{meta["id"]}/knowledge.json: 解析失败 {e}')
            else:
                knowledge = {}
        if not isinstance(knowledge, dict):
            errs.append(f'{meta.get("id")}/course.json: knowledge 必须是对象')
            knowledge = {}
        loaded.append({'meta': meta, 'qs': qs, 'knowledge': knowledge})

    if errs:
        print(f'自检发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1

    # ---- 官方课程包 + Registry（仓库 packs/）----
    os.makedirs(os.path.join(PACKS_DIR, 'official'), exist_ok=True)
    official_packs = []
    official_registry = []
    for item in loaded:
        meta = item['meta']
        pack = pack_from_course(meta, item['qs'], item['knowledge'])
        filename = f'{meta["id"]}.qmb-bank.json'
        rel = f'packs/official/{filename}'
        size = write_json(os.path.join(PACKS_DIR, 'official', filename), pack, compact=True)
        pack['_size'] = size
        official_packs.append(pack)
        entry = registry_entry(pack, 'official', GITEE_RELEASE_DL + filename, SITE_BASE + rel)
        official_registry.append(entry)

    community_packs = load_community_packs(errs)
    community_registry = []
    for pack in community_packs:
        rel = f'packs/community/{pack["_file"]}'
        entry = registry_entry(pack, 'community', GITEE_RELEASE_DL + pack['_file'], SITE_BASE + rel)
        community_registry.append(entry)
    if errs:
        print(f'社区包/注册表自检发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1

    seen = {}
    for e in official_registry + community_registry:
        if e['id'] in seen:
            errs.append(f'Registry 中课程 id 重复：{e["id"]}（{seen[e["id"]]} 与 {e["status"]}）')
        seen[e['id']] = e['status']
    if errs:
        print(f'Registry 自检发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1

    collections = [
        {
            'id': 'all-official',
            'title': '官方全部课程',
            'status': 'official',
            'description': '官方全部课程包：在不替换 App 的前提下把全部官方课程装进当前 App（IndexedDB）。',
            'author': 'JunBzG',
            'license': 'CC BY-NC-SA 4.0 及各课程条款',
            'packs': [f'{e["id"]}@{e["version"]}' for e in official_registry],
        }
    ]
    community_ids = [f'{e["id"]}@{e["version"]}' for e in community_registry]
    collections.append({
        'id': 'community',
        'title': '社区课程合集',
        'status': 'community',
        'description': '社区作者明确许可并审核收录的课程集合；安装进同一 App，标社区/未验证，不进入核心与预装。',
        'author': '各课程作者（见课程卡片）',
        'license': '见各课程许可',
        'packs': community_ids,
    })
    registry = {
        'schema': 1,
        'appVersion': APP_VERSION,
        'updatedAt': max([e['updatedAt'] for e in official_registry + community_registry if e.get('updatedAt')] or [RELEASED_AT]),
        'packs': official_registry + community_registry,
        'collections': collections,
    }
    write_json(os.path.join(PACKS_DIR, 'registry.json'), registry)

    # ---- latest.json ----
    latest = {
        'schema': 1,
        'app': {
            'version': APP_VERSION,
            'versionLabel': APP_LABEL,
            'releasedAt': RELEASED_AT,
            'minApp': '2.4.0',
            'downloads': {
                'full': f'{GITEE_RELEASE_DL}qimo-dajibaV{APP_VERSION}.html',
                'core': f'{GITEE_RELEASE_DL}qimo-dajibaV{APP_VERSION}-core.html',
            },
            'downloadsFallback': {
                'full': f'{SITE_BASE}qimo-dajibaV{APP_VERSION}.html',
                'core': f'{SITE_BASE}qimo-dajibaV{APP_VERSION}-core.html',
            },
            'release': GITEE_RELEASE_TAG,
            'releaseFallback': RELEASE_TAG,
        },
        'authorKit': GITEE_AUTHOR_KIT_URL,
        'authorKitFallback': AUTHOR_KIT_URL,
        'registry': f'{GITEE_RELEASE_DL}registry.json',
        'registryFallback': f'{SITE_BASE}registry.json',
        'courses': f'{GITEE_RELEASE_DL}registry.json',
        'coursesFallback': f'{SITE_BASE}packs/registry.json',
        'latest': f'{GITEE_RELEASE_DL}latest.json',
        'latestFallback': f'{SITE_BASE}latest.json',
        'notes': 'V2.8.0：社区习概客观题转正并入官方预置课程 xigai（动态多选 217 + 动态填空 165 + 主观题 165）；保留原纯主观模考模板；静态单选/多选/判断/静态变式退场。',
    }
    write_json(os.path.join(ROOT, 'latest.json'), latest)
    # ---- 清理旧构建产物（只清本脚本管理的版本化文件）----
    for pat in ('期末大绩霸V*.html', 'qimo-dajibaV*.html', 'registry.json', 'latest.json'):
        for old in glob.glob(os.path.join(DIST_DIR, pat)):
            try:
                os.remove(old)
            except OSError:
                pass
    # ---- 构建 payload 与 HTML ----
    all_sorted = sorted(loaded, key=lambda it: (
        it['meta'].get('updatedAt', ''), -it['meta'].get('order', 99), it['meta'].get('id', '')
    ), reverse=True)
    # 默认初始顺序：updatedAt 降序，同日按 order 升序；上文 reverse 会让同日后 order 反序，故显式重排。
    all_sorted = sorted(loaded, key=lambda it: it['meta'].get('id', ''))
    all_sorted = sorted(all_sorted, key=lambda it: it['meta'].get('order', 99))
    all_sorted = sorted(all_sorted, key=lambda it: it['meta'].get('updatedAt', ''), reverse=True)
    core_ids = {it['meta']['id'] for it in all_sorted[:CORE_SIZE]}
    if len(all_sorted) < CORE_SIZE:
        errs.append(f'官方课程不足 {CORE_SIZE} 门，无法构成核心版')
    print(f'核心版课程（最近更新 {CORE_SIZE} 门官方预装）：' + ', '.join(it['meta']['id'] for it in all_sorted[:CORE_SIZE]))

    def build_payload(edition, selected):
        courses = [course_payload(it['meta'], it['qs'], it['knowledge']) for it in selected]
        knowledge = {it['meta']['id']: it['knowledge'] for it in selected if it['knowledge']}
        return {
            'v': 3,
            'app': APP_VERSION,
            'appVersion': APP_VERSION,
            'edition': edition,
            'built': datetime.date.today().isoformat(),
            'releasedAt': RELEASED_AT,
            'courses': courses,
            'knowledge': knowledge,
            'registry': registry,
            'site': {
                'base': SITE_BASE,
                'repo': REPO,
                'release': GITEE_RELEASE_TAG,
                'releaseFallback': RELEASE_TAG,
                'latest': f'{GITEE_RELEASE_DL}latest.json',
                'latestFallback': f'{SITE_BASE}latest.json',
                'registry': f'{GITEE_RELEASE_DL}registry.json',
                'registryFallback': f'{SITE_BASE}registry.json',
                'fullApp': f'{GITEE_RELEASE_DL}qimo-dajibaV{APP_VERSION}.html',
                'fullAppFallback': f'{SITE_BASE}qimo-dajibaV{APP_VERSION}.html',
                'coreApp': f'{GITEE_RELEASE_DL}qimo-dajibaV{APP_VERSION}-core.html',
                'coreAppFallback': f'{SITE_BASE}qimo-dajibaV{APP_VERSION}-core.html',
                'authorKit': GITEE_AUTHOR_KIT_URL,
                'authorKitFallback': AUTHOR_KIT_URL,
                'gitee': GITEE_REPO,
            },
        }

    tpl = open(TPL, encoding='utf-8').read()
    if PLACEHOLDER not in tpl:
        print('模板缺少占位符', PLACEHOLDER)
        return 1
    app_dir = os.path.join(ROOT, 'tools', 'app')
    module_order = ['10-model.js', '20-store.js', '22-packs.js', '25-ui-catalog.js', '30-select.js', '35-utils.js', '40-shell.js', '50-practice.js', '55-run.js', '60-lists.js', '65-run.js', '65-builder.js', '70-me.js', '80-me.js', '85-search.js', '90-events.js']
    # 以上为占位；真实模块顺序由下方 module_order 重新设置，避免注释误导。
    module_order = ['10-model.js', '20-store.js', '22-packs.js', '30-select.js', '35-utils.js', '40-shell.js', '50-practice.js', '55-run.js', '60-lists.js', '65-builder.js', '66-workspace.js', '68-search.js', '70-exam.js', '80-me.js', '85-catalog.js', '90-events.js']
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
    ws_css_path = os.path.join(app_dir, 'workspace.css')
    if os.path.isfile(ws_css_path):
        theme_css += '\n' + open(ws_css_path, encoding='utf-8').read()
    raw = json.dumps(build_payload('full', all_sorted), ensure_ascii=False, separators=(',', ':'))
    raw = raw.replace('</', '<\\/')
    kdir = os.path.join(ROOT, 'tools', 'katex')
    katex_css = ''
    katex_js = ''
    try:
        katex_css = open(os.path.join(kdir, 'katex.min.css'), encoding='utf-8').read()
        import base64 as _b64
        for fn in glob.glob(os.path.join(kdir, 'fonts', '*.woff2')):
            b64 = _b64.b64encode(open(fn, 'rb').read()).decode('ascii')
            katex_css = katex_css.replace('url(katex/fonts/' + os.path.basename(fn) + ')', 'url(data:font/woff2;base64,' + b64 + ')')
            katex_css = katex_css.replace('url(fonts/' + os.path.basename(fn) + ')', 'url(data:font/woff2;base64,' + b64 + ')')
        katex_css = re.sub(r',url\(fonts/[^)]+\.woff\) format\("woff"\),url\(fonts/[^)]+\.ttf\) format\("truetype"\)', '', katex_css)
        katex_js = open(os.path.join(kdir, 'katex.min.js'), encoding='utf-8').read()
    except Exception as e:  # noqa: BLE001
        errs.append(f'KaTeX 资源加载失败: {e}')
    if errs:
        print(f'自检发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1

    def render(edition, selected, manifest_link):
        raw_ed = json.dumps(build_payload(edition, selected), ensure_ascii=False, separators=(',', ':'))
        raw_ed = raw_ed.replace('</', '<\\/')
        html = tpl.replace(PLACEHOLDER, raw_ed).replace('__CSS__', theme_css).replace('__KATEX_CSS__', katex_css).replace('__KATEX_JS__', katex_js).replace('__APP__', app_js)
        if '__MANIFEST_LINK__' in html:
            html = html.replace('__MANIFEST_LINK__', manifest_link)
        elif manifest_link:
            html = html.replace('</head>', manifest_link + '\n</head>', 1)
        return html

    standalone = {
        'full': os.path.join(DIST_DIR, f'期末大绩霸{APP_LABEL}.html'),
        'core': os.path.join(DIST_DIR, f'期末大绩霸{APP_LABEL}-core.html'),
    }
    named = {
        'full': os.path.join(DIST_DIR, f'qimo-dajibaV{APP_VERSION}.html'),
        'core': os.path.join(DIST_DIR, f'qimo-dajibaV{APP_VERSION}-core.html'),
    }
    for edition, selected in (('full', all_sorted), ('core', [it for it in all_sorted if it['meta']['id'] in core_ids])):
        html = render(edition, selected, '')
        for path in (standalone[edition], named[edition]):
            with open(path, 'w', encoding='utf-8', newline='\n') as f:
                f.write(html)
        print(f'✅ {edition}: {os.path.relpath(standalone[edition], ROOT)} ({os.path.getsize(standalone[edition]) / 1024:.0f} KB) · {len(selected)} 门 / {sum(len(it["qs"]) for it in selected)} 题')
    if not no_site:
        core_selected = [it for it in all_sorted if it['meta']['id'] in core_ids]
        for name, edition, selected in (('index.html', 'core', core_selected), ('full.html', 'full', all_sorted)):
            html = render(edition, selected, '<link rel="manifest" href="site.webmanifest">')
            with open(os.path.join(DIST_DIR, name), 'w', encoding='utf-8', newline='\n') as f:
                f.write(html)
        # 静态资产
        if os.path.isdir(SITE_DIR):
            for name in sorted(os.listdir(SITE_DIR)):
                src = os.path.join(SITE_DIR, name)
                dst = os.path.join(DIST_DIR, name)
                if os.path.isfile(src):
                    shutil.copy2(src, dst)
                elif os.path.isdir(src):
                    if os.path.isdir(dst):
                        shutil.rmtree(dst)
                    shutil.copytree(src, dst)
        else:
            errs.append('缺少 site/ 静态图标目录（V2.8.0 Pages 需要）')
        # packs / registry / latest
        dst_packs = os.path.join(DIST_DIR, 'packs')
        if os.path.isdir(dst_packs):
            shutil.rmtree(dst_packs)
        shutil.copytree(PACKS_DIR, dst_packs)
        shutil.copy2(os.path.join(PACKS_DIR, 'registry.json'), os.path.join(DIST_DIR, 'registry.json'))
        shutil.copy2(os.path.join(ROOT, 'latest.json'), os.path.join(DIST_DIR, 'latest.json'))
        open(os.path.join(DIST_DIR, '.nojekyll'), 'w').close()

    if errs:
        print(f'生成阶段发现 {len(errs)} 个问题：')
        for e in errs[:40]:
            print('  x', e)
        return 1
    print('✅ packs/ 官方课程包 + registry.json + latest.json 已生成')
    return 0


if __name__ == '__main__':
    sys.exit(main())
