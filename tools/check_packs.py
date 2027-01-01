#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""校验 V2.7.0 课程包 / Registry / latest.json 的完整性与一致性。

检查：
  · packs/official 与 packs/community 的包格式、course/questions、作者/许可、sha；
  · Registry 条目与包文件一致（id/version/sha256/size/download/status）；
  · collections 的 id@version 引用都能解析；
  · latest.json 的版本与构建产物名一致，下载文件已生成（dist/）。
用法：
  python3 tools/check_packs.py
  python3 tools/check_packs.py --dist dist
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, 'packs')
REGISTRY = os.path.join(PACKS, 'registry.json')
LATEST = os.path.join(ROOT, 'latest.json')
APP_VERSION = '2.7.0'


def canonical(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def sha256(obj):
    body = dict(obj)
    body.pop('sha256', None)
    return hashlib.sha256(canonical(body).encode('utf-8')).hexdigest()


def main():
    dist = os.path.join(ROOT, 'dist')
    if '--dist' in sys.argv:
        dist = os.path.abspath(sys.argv[sys.argv.index('--dist') + 1])
    bad, passed = [], 0

    def chk(name, cond, extra=''):
        nonlocal passed
        if cond:
            passed += 1
            print('  ✓ ' + name + (('  ' + str(extra)) if extra else ''))
        else:
            bad.append(name + (('  -> ' + str(extra)) if extra else ''))
            print('  ✗ ' + name + (('  -> ' + str(extra)) if extra else ''))

    reg = json.load(open(REGISTRY, encoding='utf-8'))
    chk('Registry schema=1 且 appVersion=2.7.0', reg.get('schema') == 1 and reg.get('appVersion') == APP_VERSION, [reg.get('schema'), reg.get('appVersion')])
    chk('Registry 含 4 门官方 + 2 门社区（当前 6 包）', len(reg.get('packs') or []) == 6, [p.get('id') for p in reg.get('packs') or []])
    by_id = {}
    for entry in reg.get('packs') or []:
        pid = entry.get('id')
        by_id[pid] = entry
        rel = entry.get('download') or ''
        fb = entry.get('downloadFallback') or ''
        base_name = os.path.basename(rel)
        local_rel = 'packs/' + ('official/' if entry.get('status') == 'official' else 'community/') + base_name
        path = os.path.join(ROOT, local_rel)
        if not os.path.isfile(path):
            chk(f'Registry 包文件存在：{pid}', False, rel)
            continue
        raw = open(path, 'rb').read()
        try:
            pack = json.loads(raw.decode('utf-8'))
        except Exception as e:  # noqa: BLE001
            chk(f'包可解析：{pid}', False, str(e))
            continue
        course = pack.get('course') or {}
        actual = sha256(pack)
        ok = (
            pack.get('format') == 'qmb-bank' and pack.get('formatVersion') == 2
            and course.get('id') == pid and isinstance(pack.get('questions'), list) and pack.get('questions')
            and pack.get('author') and pack.get('license')
            and pack.get('sha256') == actual and entry.get('sha256') == actual
            and entry.get('size') == len(raw) and entry.get('version') == (pack.get('packVersion') or course.get('version'))
        )
        chk(f'包/Registry 一致（格式、id、作者/许可、sha、size、version）：{pid}', ok,
            {'sha_file': pack.get('sha256', '')[:12], 'sha_calc': actual[:12], 'sha_reg': str(entry.get('sha256', ''))[:12], 'size': [len(raw), entry.get('size')], 'status': entry.get('status')})
        chk(f'  {pid} 状态/下载路径合法', entry.get('status') in ('official', 'community') and '/releases/download/v' in rel and fb.startswith('https://junbzg.github.io/dajiba/packs/') and (('/official/' in fb) == (entry.get('status') == 'official')), [entry.get('status'), rel, fb])
    chk('Registry 课程 id 唯一', len(by_id) == len(reg.get('packs') or []), list(by_id))
    for col in reg.get('collections') or []:
        ok = True
        for ref in col.get('packs') or []:
            m = re.match(r'^([a-z][a-z0-9-]+)@(.+)$', str(ref))
            if not m or m.group(1) not in by_id or by_id[m.group(1)].get('version') != m.group(2):
                ok = False
                bad.append(f'collection {col.get("id")} 引用无法解析：{ref}')
        chk(f'collection {col.get("id")} 的 id@version 均可解析', ok)
    chk('collections 含 all-official（4 门）与 community（2 门）', any(c.get('id') == 'all-official' and len(c.get('packs') or []) == 4 for c in reg.get('collections') or []) and any(c.get('id') == 'community' and len(c.get('packs') or []) == 2 for c in reg.get('collections') or []))

    latest = json.load(open(LATEST, encoding='utf-8'))
    app = latest.get('app') or {}
    chk('latest.json 版本 2.7.0 / releasedAt / minApp', app.get('version') == APP_VERSION and app.get('versionLabel') == 'V' + APP_VERSION and bool(app.get('releasedAt')) and bool(app.get('minApp')), app)
    dl = app.get('downloads') or {}
    dlf = app.get('downloadsFallback') or {}
    chk('latest 下载地址为 Gitee 主源（full/core），并带 GitHub 兜底', str(dl.get('full', '')).startswith('https://gitee.com/junbzg/qmdjb/releases/download/') and str(dl.get('core', '')).startswith('https://gitee.com/junbzg/qmdjb/releases/download/') and str(dlf.get('full', '')).startswith('https://junbzg.github.io/dajiba/') and str(dlf.get('core', '')).startswith('https://junbzg.github.io/dajiba/'), [dl, dlf])
    for key in ('full', 'core'):
        name = os.path.basename(str(dl.get(key, '')))
        chk(f'latest {key} 下载文件在 dist 中存在：{name}', os.path.isfile(os.path.join(dist, name)))
        chk(f'latest {key} 下载文件与构建版本一致', APP_VERSION.replace('.', '') in name or APP_VERSION in name, name)
    chk('latest registry/courses/latest 为 Gitee 主源并带 GitHub 兜底', all(str(latest.get(k, '')).startswith('https://gitee.com/junbzg/qmdjb/releases/download/') for k in ('registry', 'courses', 'latest')) and all(str(latest.get(k + 'Fallback', '')).startswith('https://junbzg.github.io/dajiba/') for k in ('registry', 'courses', 'latest')), [latest.get('registry'), latest.get('latestFallback')])
    chk('latest authorKit 为 Gitee 主源并带 GitHub 兜底', 'gitee.com/junbzg/qmdjb/releases/download/' in str(latest.get('authorKit', '')) and 'github.com/JunBzG/dajiba/releases/download/' in str(latest.get('authorKitFallback', '')), latest.get('authorKit'))
    chk('Pages 产物含 index/full/packs/registry/latest/manifest', all(os.path.exists(os.path.join(dist, p)) for p in ['index.html', 'full.html', 'packs/registry.json', 'registry.json', 'latest.json', 'site.webmanifest', '.nojekyll']))
    chk('Pages 图标齐全（192/512/maskable/apple-touch/favicon）', all(os.path.exists(os.path.join(dist, p)) for p in ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'apple-touch-icon.png', 'favicon-32.png', 'favicon.ico']))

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
