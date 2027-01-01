#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V2.7.0 应用图标 / Pages 静态资产自检（纯标准库，不依赖 Pillow）。

检查内容：
  1. HTML（默认 tools/template.html，也可传 dist 产物或 Pages 的 _site/index.html）
     - 无字面 `line truncated`；
     - 所有 `<link>` 均在同一行闭合（>），不存在被截断的半截标签；
     - 仅一条 `<link rel="icon">`，base64 可解码、是 PNG、尺寸 32×32、整行完整；
     - 不再内嵌 192 / apple-touch 等大图；
     - 模板保留 `__MANIFEST_LINK__` 等占位符（构建产物中不得残留字面占位符）；
     - 若非模板：`<link rel="manifest" ...>` 如存在则必须闭合；`--pages` 要求它
       恰好指向 `site.webmanifest`。
  2. `--site` 目录（默认 site/）
     - favicon-32 / icon-192 / icon-512 / icon-512-maskable / apple-touch 存在、
       PNG 可完整解码、尺寸符合预期（32/192/512/512/180）；
     - favicon.ico（可选）存在时校验 ICO 头与内嵌 PNG（32×32）；
     - site.webmanifest 是合法 JSON，字段符合约定，icons 均为相对路径且文件存在、
       声明尺寸与实际一致，含 192、512、maskable，apple-touch 可选；
     - 报告每个文件体积与图标合计，图标合计须 < 150 KiB（≥100 KiB 给警告）。

用法：
  python3 tools/check_icons.py                         # 默认检查 tools/template.html + site/
  python3 tools/check_icons.py dist/期末大绩霸V2.7.0.html
  python3 tools/check_icons.py _site/index.html --site _site --pages
  python3 tools/check_icons.py --site site --pages     # 仅检查 site（模板仍会被检查）

退出码：0 通过；1 有失败项。
"""
import argparse
import base64
import json
import re
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_HTML = ROOT / 'tools' / 'template.html'
DEFAULT_SITE = ROOT / 'site'

PNG_SIG = b'\x89PNG\r\n\x1a\n'
PNG_COLOR_CHANNELS = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}

# 页面图标（不含 manifest）：文件名 -> (宽, 高, 说明)
EXPECTED_ICONS = {
    'favicon-32.png': (32, 32, '浏览器标签页 favicon'),
    'icon-192.png': (192, 192, 'PWA/主屏幕图标 192'),
    'icon-512.png': (512, 512, 'PWA/主屏幕图标 512'),
    'icon-512-maskable.png': (512, 512, '自适应遮罩图标（安全区留白）'),
    'apple-touch-icon.png': (180, 180, 'iOS 主屏幕图标 180'),
}
FAVICON_BUDGET = 3 * 1024          # favicon-32.png 目标 ≤ 3 KB
TOTAL_WARN = 100 * 1024            # 图标合计 < 100 KiB 为佳
TOTAL_LIMIT = 150 * 1024           # 图标合计必须 < 150 KiB
TEMPLATE_PLACEHOLDERS = (
    '__CSS__', '__KATEX_CSS__', '__DATA__', '__KATEX_JS__', '__APP__', '__MANIFEST_LINK__',
)


def ok(msg):
    print('  [OK] %s' % msg)


def inspect_png(data):
    """校验 PNG 结构、CRC、IDAT 可解压与解压后数据量；返回 (info, errors)。"""
    errors = []
    if data[:8] != PNG_SIG:
        return None, ['不是 PNG（签名不匹配）']
    pos = 8
    ihdr = None
    idat = []
    seen_iend = False
    while pos + 8 <= len(data):
        length = struct.unpack('>I', data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        end = pos + 12 + length
        if end > len(data):
            errors.append('数据块 %s 越界（文件可能被截断）' % ctype.decode('latin1'))
            break
        body = data[pos + 8:pos + 8 + length]
        crc = struct.unpack('>I', data[pos + 8 + length:end])[0]
        if (zlib.crc32(ctype + body) & 0xffffffff) != crc:
            errors.append('数据块 %s CRC 校验失败' % ctype.decode('latin1'))
        if ctype == b'IHDR':
            if ihdr is not None:
                errors.append('出现多个 IHDR')
            if length != 13:
                errors.append('IHDR 长度异常 %d' % length)
            else:
                ihdr = struct.unpack('>IIBBBBB', body)
        elif ctype == b'IDAT':
            idat.append(body)
        elif ctype == b'IEND':
            seen_iend = True
            break
        pos = end
    if ihdr is None:
        errors.append('缺少 IHDR')
        return None, errors
    width, height, bit_depth, color_type, compression, filter_method, interlace = ihdr
    if width == 0 or height == 0:
        errors.append('宽高为 0')
    if compression != 0 or filter_method != 0:
        errors.append('不支持的压缩/过滤方式')
    if color_type not in PNG_COLOR_CHANNELS:
        errors.append('不支持的 color_type=%d' % color_type)
    if bit_depth not in (1, 2, 4, 8, 16):
        errors.append('不支持的 bit_depth=%d' % bit_depth)
    if not idat:
        errors.append('缺少 IDAT（无像素数据）')
    if not seen_iend:
        errors.append('缺少 IEND（文件可能不完整）')
    if not errors:
        try:
            raw = zlib.decompress(b''.join(idat))
            if interlace == 0:
                channels = PNG_COLOR_CHANNELS[color_type]
                row_bytes = (width * channels * bit_depth + 7) // 8
                expected = height * (1 + row_bytes)
                if len(raw) != expected:
                    errors.append('解压后像素数据量异常（期望 %d，实际 %d）' % (expected, len(raw)))
        except zlib.error as exc:
            errors.append('IDAT 无法解压: %s' % exc)
    info = {
        'width': width, 'height': height, 'bit_depth': bit_depth,
        'color_type': color_type, 'interlace': interlace,
    }
    return info, errors


def inspect_ico(data):
    """校验 ICO 头与目录项；内嵌 PNG 用 inspect_png 解码。返回 ([(w,h)], errors)。"""
    errors = []
    if data[:4] != b'\x00\x00\x01\x00':
        return [], ['不是 ICO（文件头不匹配）']
    count = struct.unpack('<H', data[4:6])[0]
    if count < 1:
        return [], ['ICO 不含图像']
    dims = []
    for i in range(count):
        off = 6 + i * 16
        if off + 16 > len(data):
            errors.append('ICO 目录项越界')
            break
        w8, h8, _colors, _reserved, _planes, _bpp, size, offset = struct.unpack('<BBBBHHII', data[off:off + 16])
        w = w8 or 256
        h = h8 or 256
        if offset + size > len(data) or size == 0:
            errors.append('ICO 第 %d 项数据越界' % (i + 1))
            continue
        payload = data[offset:offset + size]
        if payload[:8] == PNG_SIG:
            info, png_errors = inspect_png(payload)
            if png_errors:
                errors.extend('ICO 内嵌 PNG: ' + e for e in png_errors)
            elif info and (info['width'], info['height']) != (w, h):
                errors.append('ICO 目录声明 %dx%d 与内嵌 PNG %dx%d 不一致'
                              % (w, h, info['width'], info['height']))
        else:
            # 传统 BMP 载荷不在此脚本的验证范围内（本项目生成的是 PNG 内嵌 ICO）
            errors.append('ICO 第 %d 项不是 PNG 载荷（仅支持并验证 PNG 内嵌 ICO）' % (i + 1))
        dims.append((w, h))
    return dims, errors


def read_attr(tag, name):
    """从标签中读取属性（双引号或单引号）。"""
    m = re.search(r'\b%s\s*=\s*(?:"([^"]*)"|\'([^\']*)\')' % re.escape(name), tag, re.I)
    if not m:
        return None
    return m.group(1) if m.group(1) is not None else m.group(2)


def check_html(html_path, site_dir, pages_mode, errors, warnings, infos):
    """检查 HTML（模板或构建产物）。"""
    try:
        raw = html_path.read_bytes()
    except OSError as exc:
        errors.append('无法读取 HTML %s: %s' % (html_path, exc))
        return
    try:
        html = raw.decode('utf-8')
    except UnicodeDecodeError as exc:
        errors.append('HTML 不是 UTF-8: %s' % exc)
        return
    infos['html_bytes'] = len(raw)
    is_template = html_path.resolve() == DEFAULT_HTML.resolve()

    print('== HTML：%s（%s，%s 字节）' % (html_path, '模板' if is_template else '构建产物/页面', len(raw)))
    head = html.split('</head>', 1)[0] if '</head>' in html else html

    # 1) 字面截断标记
    if 'line truncated' in html:
        errors.append('HTML 含字面截断标记 `line truncated`（%d 处）'
                      % len(re.findall(r'line truncated', html)))
    else:
        ok('无 `line truncated` 截断标记')

    # 2) <link> 闭合：同一行内必须出现 >；统计出现次数与闭合标签数
    link_starts = len(re.findall(r'<link\b', head))
    closed_links = re.findall(r'<link\b[^>\n]*>', head)
    if link_starts != len(closed_links):
        errors.append('存在未闭合的 <link>：出现 %d 个，只解析到 %d 个闭合标签'
                      % (link_starts, len(closed_links)))
    else:
        ok('<link> 标签均在同一行闭合（%d 个）' % link_starts)

    # 3) 解析所有 link 的 rel
    parsed = []
    for tag in closed_links:
        rel = (read_attr(tag, 'rel') or '').strip().lower()
        parsed.append((rel, tag))
    rel_counts = {}
    for rel, _ in parsed:
        rel_counts[rel] = rel_counts.get(rel, 0) + 1

    # 3a) rel=icon 只能有一条，且不得再有 apple-touch-icon 链接
    icon_tags = [tag for rel, tag in parsed if rel == 'icon']
    if len(icon_tags) != 1:
        errors.append('`<link rel="icon">` 应恰好 1 条，实际 %d 条' % len(icon_tags))
    if 'apple-touch-icon' in rel_counts:
        errors.append('HTML 仍含内嵌 `<link rel="apple-touch-icon">`（应改为 Pages 静态文件）')
    if len(icon_tags) == 1 and 'apple-touch-icon' not in rel_counts:
        ok('仅保留一条 rel=icon，且无内嵌 apple-touch 链接')

    # 3b) 内嵌图片数据只允许 favicon 这一条，禁止 192 等大图重新内嵌
    data_links = [tag for rel, tag in parsed
                  if (read_attr(tag, 'href') or '').startswith('data:image/')]
    if len(data_links) > 1:
        errors.append('HTML 仍内嵌 %d 条 data:image 链接（只应保留 32×32 favicon）' % len(data_links))

    favicon_png = None
    if len(icon_tags) == 1:
        tag = icon_tags[0]
        href = read_attr(tag, 'href')
        sizes = read_attr(tag, 'sizes')
        if not tag.endswith('>'):
            errors.append('favicon `<link>` 未以 `>` 闭合')
        if sizes != '32x32':
            errors.append('favicon sizes 应为 32x32，实际 %r' % sizes)
        if not href:
            errors.append('favicon 缺少 href')
        elif not href.startswith('data:image/png;base64,'):
            errors.append('favicon 不是 data:image/png;base64 URI')
        else:
            b64 = href[len('data:image/png;base64,'):]
            try:
                favicon_png = base64.b64decode(b64, validate=True)
            except Exception as exc:  # noqa: BLE001
                errors.append('favicon base64 无法解码: %s' % exc)
            else:
                info, png_errors = inspect_png(favicon_png)
                errors.extend('favicon: ' + e for e in png_errors)
                if info and (info['width'], info['height']) != (32, 32):
                    errors.append('favicon 尺寸应为 32×32，实际 %dx%d' % (info['width'], info['height']))
                infos['favicon_b64_len'] = len(b64)
                infos['favicon_png_bytes'] = len(favicon_png)
                if info and not png_errors:
                    ok('favicon base64 可解码为合法 PNG（%dx%d，PNG %d B / base64 %d 字符）'
                       % (info['width'], info['height'], len(favicon_png), len(b64)))
        # favicon 所在行必须完整（行内含完整 href 与闭合 >）
        line_no = 0
        line_len = 0
        for idx, line in enumerate(html.split('\n'), 1):
            if '<link rel="icon"' in line:
                line_no, line_len = idx, len(line)
                if not line.rstrip().endswith('>'):
                    errors.append('favicon 所在第 %d 行未以 `>` 结束' % idx)
                if 'line truncated' in line:
                    errors.append('favicon 所在第 %d 行含截断标记' % idx)
                break
        if line_no:
            infos['favicon_line_no'] = line_no
            infos['favicon_line_len'] = line_len
            print('   favicon 位于第 %d 行，整行 %d 字符（单行完整；build.py 仅替换占位符，不会按 2000 字符截断）'
                  % (line_no, line_len))
            if line_len > 2000:
                infos['long_line_note'] = 'favicon 行超过 2000 字符但为单行完整 data URI'

    # 4) 占位符 / manifest 链接
    if is_template:
        for ph in TEMPLATE_PLACEHOLDERS:
            if ph not in html:
                errors.append('模板缺少占位符 %s' % ph)
        if all(ph in html for ph in TEMPLATE_PLACEHOLDERS):
            ok('模板占位符完整（含 __MANIFEST_LINK__，且未破坏 __CSS__/__DATA__ 等）')
        if '<link rel="manifest"' in html:
            errors.append('模板不应直接包含 `<link rel="manifest">`（应由构建替换 __MANIFEST_LINK__）')
        print('   __MANIFEST_LINK__：模板占位保留；Pages 构建时替换为 '
              '<link rel="manifest" href="site.webmanifest">，离线单文件为空')
    else:
        if '__MANIFEST_LINK__' in html:
            errors.append('构建产物仍残留字面占位符 __MANIFEST_LINK__（尚未替换）')
        leftover = [ph for ph in TEMPLATE_PLACEHOLDERS if ph != '__MANIFEST_LINK__' and ph in html]
        if leftover:
            errors.append('构建产物残留未替换占位符: %s' % ', '.join(leftover))
        manifest_tags = [tag for rel, tag in parsed if rel == 'manifest']
        if len(manifest_tags) > 1:
            errors.append('`<link rel="manifest">` 出现 %d 条（应至多 1 条）' % len(manifest_tags))
        if manifest_tags:
            mtag = manifest_tags[0]
            href = read_attr(mtag, 'href')
            if not mtag.endswith('>'):
                errors.append('manifest `<link>` 未闭合')
            if not href:
                errors.append('manifest `<link>` 缺少 href')
            elif pages_mode and href != 'site.webmanifest':
                errors.append('Pages 模式的 manifest href 应为 site.webmanifest，实际 %r' % href)
            if href and (not pages_mode or href == 'site.webmanifest'):
                ok('manifest 链接闭合且 href=%r' % href)
        elif pages_mode:
            errors.append('--pages 要求构建产物包含 `<link rel="manifest" href="site.webmanifest">`')
        else:
            print('   未发现 manifest 链接：离线单文件允许为空（Pages 构建产物请加 --pages 校验）')

    # 5) 模板 favicon 与 site/favicon-32.png 字节一致性（信息/警告级）
    site_fav = site_dir / 'favicon-32.png'
    if favicon_png is not None and site_fav.exists():
        if favicon_png == site_fav.read_bytes():
            print('   favicon 与 site/favicon-32.png 字节一致')
        else:
            warnings.append('HTML favicon 与 site/favicon-32.png 字节不一致（请确认是否有意）')


def check_site(site_dir, errors, warnings, infos):
    """检查 site/ 静态图标与 manifest。"""
    print('\n== 静态资产：%s' % site_dir)
    if not site_dir.is_dir():
        errors.append('site 目录不存在: %s' % site_dir)
        return

    total = 0
    file_sizes = {}
    for name, (exp_w, exp_h, desc) in EXPECTED_ICONS.items():
        path = site_dir / name
        if not path.is_file():
            errors.append('缺少图标文件 site/%s（%s）' % (name, desc))
            continue
        data = path.read_bytes()
        file_sizes[name] = len(data)
        total += len(data)
        info, png_errors = inspect_png(data)
        errors.extend('%s: %s' % (name, e) for e in png_errors)
        if info:
            if (info['width'], info['height']) != (exp_w, exp_h):
                errors.append('%s 尺寸应为 %dx%d，实际 %dx%d'
                              % (name, exp_w, exp_h, info['width'], info['height']))
            else:
                ok('%s  %dx%d  %d B  %s' % (name, info['width'], info['height'], len(data), desc))
        if name == 'favicon-32.png' and len(data) > FAVICON_BUDGET:
            errors.append('favicon-32.png 体积 %d B 超过 3 KB 目标' % len(data))

    ico_path = site_dir / 'favicon.ico'
    if ico_path.is_file():
        data = ico_path.read_bytes()
        file_sizes['favicon.ico'] = len(data)
        total += len(data)
        dims, ico_errors = inspect_ico(data)
        errors.extend('favicon.ico: ' + e for e in ico_errors)
        if not ico_errors:
            if (32, 32) not in dims:
                errors.append('favicon.ico 不含 32×32 图像（实际: %s）'
                              % ', '.join('%dx%d' % d for d in dims))
            else:
                ok('favicon.ico  %s  %d B（可选，PNG 内嵌）'
                   % (' + '.join('%dx%d' % d for d in dims), len(data)))
    else:
        print('   （可选 favicon.ico 未提供）')

    # 体积合计与预算
    if file_sizes:
        infos['icon_total_bytes'] = total
        infos['icon_file_sizes'] = file_sizes
        png_total = sum(v for k, v in file_sizes.items() if k.endswith('.png'))
        kib = total / 1024.0
        print('   图标合计（32/192/512/maskable/180%s）: %d B = %.1f KiB'
              % (' + ico' if 'favicon.ico' in file_sizes else '', total, kib))
        print('   其中 5 张 PNG: %d B = %.1f KiB；favicon.ico: %d B'
              % (png_total, png_total / 1024.0, file_sizes.get('favicon.ico', 0)))
        if total >= TOTAL_LIMIT:
            errors.append('图标合计 %d B 超过 150 KiB 上限（%d B）' % (total, TOTAL_LIMIT))
        elif total >= TOTAL_WARN:
            warnings.append('图标合计 %.1f KiB 已达 100 KiB 以上（目标 < 100 KiB，仍 < 150 KiB 上限）' % kib)
        else:
            ok('图标合计 %.1f KiB < 100 KiB（且 < 150 KiB 上限）' % kib)

    # manifest
    mpath = site_dir / 'site.webmanifest'
    if not mpath.is_file():
        errors.append('缺少 site/site.webmanifest')
        return
    mbytes = mpath.read_bytes()
    file_sizes['site.webmanifest'] = len(mbytes)
    infos['manifest_bytes'] = len(mbytes)
    try:
        manifest = json.loads(mbytes.decode('utf-8'))
    except Exception as exc:  # noqa: BLE001
        errors.append('site.webmanifest 不是合法 JSON: %s' % exc)
        return
    if not isinstance(manifest, dict):
        errors.append('site.webmanifest 顶层必须是对象')
        return

    expect = {
        'name': '期末大绩霸',
        'short_name': '大绩霸',
        'start_url': './',
        'scope': './',
        'display': 'standalone',
        'theme_color': '#14203a',
    }
    for key, val in expect.items():
        actual = manifest.get(key)
        if actual != val:
            errors.append('manifest.%s 应为 %r，实际 %r' % (key, val, actual))
    bg = manifest.get('background_color')
    if not isinstance(bg, str) or not re.fullmatch(r'#[0-9a-fA-F]{6}', bg):
        errors.append('manifest.background_color 应为 #rrggbb，实际 %r' % bg)
    else:
        print('   manifest: name=%r short_name=%r start_url=%r scope=%r display=%r'
              % (manifest.get('name'), manifest.get('short_name'), manifest.get('start_url'),
                 manifest.get('scope'), manifest.get('display')))
        print('   theme_color=%s background_color=%s（默认主题 fresh 的实际 --bg 为 #f5f7fb）'
              % (manifest.get('theme_color'), bg))

    icons = manifest.get('icons')
    if not isinstance(icons, list) or not icons:
        errors.append('manifest.icons 必须是非空数组')
        return
    declared = {}
    for idx, item in enumerate(icons):
        tag = 'manifest.icons[%d]' % idx
        if not isinstance(item, dict):
            errors.append('%s 不是对象' % tag)
            continue
        src = item.get('src')
        sizes = item.get('sizes')
        typ = item.get('type')
        purpose = item.get('purpose', 'any')
        if not isinstance(src, str) or not src:
            errors.append('%s 缺少 src' % tag)
            continue
        if re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*:', src) or src.startswith('/') or '..' in src.split('/'):
            errors.append('%s.src 必须是 manifest 目录内的相对路径（不得外链/绝对/越级）: %r' % (tag, src))
            continue
        if not isinstance(sizes, str) or not re.fullmatch(r'\d+x\d+', sizes):
            errors.append('%s.sizes 格式应为 WxH: %r' % (tag, sizes))
            continue
        if typ != 'image/png':
            errors.append('%s.type 应为 image/png，实际 %r' % (tag, typ))
        if not isinstance(purpose, str) or not purpose:
            errors.append('%s.purpose 非法' % tag)
            purpose = 'any'
        ipath = site_dir / src
        if not ipath.is_file():
            errors.append('%s 指向的文件不存在: %s' % (tag, src))
            continue
        data = ipath.read_bytes()
        info, png_errors = inspect_png(data)
        errors.extend('%s（%s）: %s' % (tag, src, e) for e in png_errors)
        if info:
            exp_w, exp_h = map(int, sizes.split('x'))
            if (info['width'], info['height']) != (exp_w, exp_h):
                errors.append('%s 声明 %s 但实际文件为 %dx%d' % (tag, sizes, info['width'], info['height']))
        declared[src] = {'sizes': sizes, 'purpose': purpose}

    def has(src, size, purpose_token, tag):
        ent = declared.get(src)
        if not ent:
            errors.append('manifest 缺少 %s 图标 %s' % (tag, src))
            return False
        if ent['sizes'] != size:
            errors.append('manifest %s 的 sizes 应为 %s，实际 %s' % (src, size, ent['sizes']))
        if purpose_token not in ent['purpose'].split():
            errors.append('manifest %s 的 purpose 应包含 %s，实际 %r'
                          % (src, purpose_token, ent['purpose']))
        return True

    ok192 = has('icon-192.png', '192x192', 'any', '192')
    ok512 = has('icon-512.png', '512x512', 'any', '512')
    okmask = has('icon-512-maskable.png', '512x512', 'maskable', 'maskable')
    if ok192 and ok512 and okmask:
        ok('manifest 含 192 / 512 / 512 maskable，路径均存在、尺寸与声明一致')

    # 所有被 manifest 引用的路径都必须落在 site 目录内
    for src in declared:
        if not (site_dir / src).resolve().is_relative_to(site_dir.resolve()):
            errors.append('manifest 图标路径越界: %s' % src)

    if 'apple-touch-icon.png' in declared:
        print('   manifest 另含 apple-touch 180（可选）')
    else:
        print('   manifest 未含 apple-touch；site/apple-touch-icon.png 仍随静态资产发布，iOS 可按根路径自动发现')
    if not any(e.startswith('manifest.') for e in errors):
        ok('site.webmanifest 合法，字段与图标路径校验通过（%d B）' % len(mbytes))


def main(argv=None):
    ap = argparse.ArgumentParser(description='V2.7.0 图标与 Pages 静态资产自检')
    ap.add_argument('html', nargs='?', default=str(DEFAULT_HTML),
                    help='HTML 路径（默认 tools/template.html；可传 dist 或 _site/index.html）')
    ap.add_argument('--site', default=str(DEFAULT_SITE),
                    help='site 静态资产目录（默认仓库 site/）')
    ap.add_argument('--pages', action='store_true',
                    help='按 Pages 产物校验：要求 manifest 链接 href=site.webmanifest 且无占位符')
    args = ap.parse_args(argv)

    html_path = Path(args.html).resolve()
    site_dir = Path(args.site).resolve()
    errors, warnings, infos = [], [], {'pages_mode': args.pages}

    print('check_icons.py · V2.7.0 应用图标 / Pages 静态资产自检')
    print('HTML: %s' % html_path)
    print('site: %s%s\n' % (site_dir, '  [--pages]' if args.pages else ''))

    check_html(html_path, site_dir, args.pages, errors, warnings, infos)
    check_site(site_dir, errors, warnings, infos)

    print('\n== 结果 ==')
    if infos.get('favicon_b64_len'):
        print('favicon base64 长度: %d 字符；PNG: %d B；所在行 %d 字符'
              % (infos['favicon_b64_len'], infos.get('favicon_png_bytes', 0),
                 infos.get('favicon_line_len', 0)))
    if infos.get('icon_total_bytes') is not None:
        print('图标合计: %d B（%.1f KiB）；manifest: %d B'
              % (infos['icon_total_bytes'], infos['icon_total_bytes'] / 1024.0,
                 infos.get('manifest_bytes', 0)))
    for w in warnings:
        print('  [WARN] %s' % w)
    if errors:
        print('FAIL：发现 %d 个问题：' % len(errors))
        for e in errors:
            print('  [FAIL] %s' % e)
        return 1
    print('PASS：图标、favicon、manifest 与静态资产检查全部通过。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
