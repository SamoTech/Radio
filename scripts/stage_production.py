#!/usr/bin/env python3
"""Validate and stage the explicit public Radio Atlas inventory (stdlib only).

Generated build-info.json is added by deployment_provenance.py after staging.
New runtime files must be deliberately added here; directory copies are forbidden.
"""
from __future__ import annotations

import argparse
import ast
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import sys
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
BASE = 'https://samotech.github.io/Radio/'
HUB_BASE = 'https://ossama-hashim.cv/tools/radio/'
PAGES_MAX_ASSET_BYTES = 25 * 1024 * 1024
PAGES_MAX_FILES = 20_000
REQUIRED_FILES = (
    'index.html', 'offline.html', 'about.html', 'contact.html', 'terms.html',
    'privacy.html', 'dmca.html', 'sw.js', 'manifest.webmanifest', 'robots.txt',
    'sitemap.xml', 'llms.txt', 'b700cbd843cb3110f1ebabff89e94833.txt', 'css/styles.css', 'fonts/alexandria-arabic.woff2',
    'fonts/alexandria-latin.woff2', 'fonts/OFL.txt', 'js/app.js', 'js/analytics.js',
    'js/modules/mobile.mjs', 'js/modules/map.mjs', 'js/modules/player.mjs',
    'js/modules/regions.mjs', 'js/modules/sdr.mjs', 'js/modules/sdr-easy.mjs', 'js/modules/sdr-adapters.mjs',
    'js/modules/openwebrx-native.mjs', 'js/modules/owrx-adpcm.mjs',
    'js/modules/sdr-waterfall.mjs', 'js/modules/kiwi-waterfall.mjs',
    'js/modules/tools.mjs', 'js/modules/health.mjs', 'icons/icon.svg', 'icons/icon-192.png',
    'icons/icon-512.png', 'icons/icon-maskable-192.png',
    'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
    'data/stations.json', 'data/stations.manifest.json', 'data/stations_head.json',
    'data/stream_checks.json', 'data/land_map.json', 'data/eibi.json',
    'data/wspr.json', 'data/satnogs.json', 'data/space_weather.json',
    'data/receiver_audio_checks.json', 'data/kiwisdr.json', 'data/web_sdrs.json',
    # Keep existing public diagnostic datasets; changing their publication policy
    # is outside infrastructure remediation. No wildcard over data/ is allowed.
    'data/stream_quality.json', 'data/discovered_streams.json', 'data/error_report.json',
)
# Built by catalog_shape.py before staging. Optional here, yet required in practice:
# js/app.js names them, and validate_references() rejects a missing reference.
OPTIONAL_FILES = ('guides/websdr-ar.html', 'guides/websdr-online.html',
                  'guides/hf-propagation-space-weather.html', 'guides/shortwave-arabic-schedule.html',
                  'stations/quran-cairo.html', 'stations/radio-9090.html', 'stations/nogoum-fm.html',
                  'data/countries_index.json', 'data/stations_start.json', 'ads.txt', 'app-ads.txt', 'CNAME', '.nojekyll', '404.html')
COUNTRY_SHARDS = 'data/by_country'
SEO_DIRECTORIES = ('countries', 'genres', 'languages')
SECRET_RE = re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|'
                       rb'\bgh[pousr]_[A-Za-z0-9]{36,}\b|'
                       rb'\bgithub_pat_[A-Za-z0-9_]{60,}\b|\bAKIA[A-Z0-9]{16}\b')


def public_file(root: Path, name: str) -> Path:
    """Reject traversal, symlinks (including parent directories), and non-files."""
    path = PurePosixPath(name)
    if (not name or path.is_absolute() or '\\' in name or '\x00' in name
            or any(part in ('..', '.') for part in name.split('/'))
            or any(not part for part in name.split('/'))):
        raise ValueError('Unsafe production path: ' + name)
    current = root
    for part in path.parts:
        current = current / part
        if current.is_symlink():
            raise ValueError('Symlinks are forbidden in production: ' + name)
    if not current.is_file():
        raise ValueError('Missing required production file: ' + name)
    return current


def require_reference(name: str, reference: str, inventory: set[str], base: str = BASE) -> None:
    """Resolve a document URL; only this site's URLs are local dependencies."""
    if not reference or reference.startswith('#'):
        return
    decoded = unquote(reference)
    if '\\' in decoded or '\x00' in decoded:
        raise ValueError('Unsafe runtime reference in ' + name)
    target = urlsplit(urljoin(base + name, decoded))
    site = urlsplit(base)
    if target.scheme not in ('http', 'https') or target.netloc != site.netloc:
        return
    if not target.path.startswith(site.path):
        return  # Host-level robots.txt and unrelated GitHub Pages projects.
    relative = target.path[len(site.path):]
    if not relative or relative.endswith('/'):
        relative += 'index.html'
    if relative not in inventory:
        raise ValueError('Missing runtime reference: ' + name + ' -> ' + relative)


class _HTMLReferences(HTMLParser):
    def __init__(self):
        super().__init__()
        self.references = []

    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ('src', 'href') and value:
                self.references.append(value)


def _json(root: Path, name: str):
    return json.loads(public_file(root, name).read_text(encoding='utf-8'))


def validate_references(root: Path, inventory: set[str]) -> None:
    sitemap = ET.fromstring((root / 'sitemap.xml').read_bytes())
    destinations = [node.text for node in sitemap.iter() if node.tag.rsplit('}', 1)[-1] == 'loc']
    if not destinations:
        raise ValueError('Sitemap has no destinations')
    base = HUB_BASE if isinstance(destinations[0], str) and destinations[0].startswith(HUB_BASE) else BASE
    def require(name, reference, _inventory):
        require_reference(name, reference, _inventory, base)
    sw = (root / 'sw.js').read_text(encoding='utf-8')
    shell = re.search(r'\bvar SHELL\s*=\s*(\[.*?\]);', sw, re.S)
    if not shell:
        raise ValueError('Service Worker SHELL precache list not found')
    references = ast.literal_eval(shell.group(1))
    if not isinstance(references, list) or not all(isinstance(x, str) for x in references):
        raise ValueError('Invalid Service Worker precache list')
    for reference in references:
        require('sw.js', reference, inventory)
    for name in sorted(inventory):
        if name.endswith('.html'):
            parser = _HTMLReferences()
            parser.feed((root / name).read_text(encoding='utf-8'))
            for reference in parser.references:
                require(name, reference, inventory)
        elif name.endswith('.css'):
            text = (root / name).read_text(encoding='utf-8')
            for reference in re.findall(r'url\(\s*[\'"]?([^\)\'"\s]+)', text):
                require(name, reference, inventory)
        elif name.endswith(('.js', '.mjs')):
            text = (root / name).read_text(encoding='utf-8')
            # Fixed fetch paths are document-relative; ES import paths are module-relative.
            for module in re.findall(r"loadModule\(\s*['\"]([a-z-]+)['\"]\s*\)", text):
                require('index.html', 'js/modules/' + module + '.mjs', inventory)
            for reference in re.findall(r'[\'"]((?:data|js|icons|css)/[\w./-]+\.(?:json|mjs|js|css|png|svg))[\'"]', text):
                require('index.html', reference, inventory)
            for reference in re.findall(r'(?:from\s*|import\s*\()\s*[\'"](\.[^\'"]+\.mjs)[\'"]', text):
                require(name, reference, inventory)
    manifest = _json(root, 'manifest.webmanifest')
    for icon in manifest['icons']:
        require('manifest.webmanifest', icon['src'], inventory)
    for key in ('start_url', 'scope'):
        require('manifest.webmanifest', manifest[key], inventory)
    sitemap = ET.fromstring((root / 'sitemap.xml').read_bytes())
    destinations = [node.text for node in sitemap.iter() if node.tag.rsplit('}', 1)[-1] == 'loc']
    if not destinations:
        raise ValueError('Sitemap has no destinations')
    for destination in destinations:
        if not isinstance(destination, str) or not destination.startswith(base):
            raise ValueError('Unexpected sitemap origin')
        require('sitemap.xml', destination, inventory)
    robots = (root / 'robots.txt').read_text(encoding='utf-8')
    if 'Sitemap: ' + base + 'sitemap.xml' not in robots:
        raise ValueError('robots.txt must identify the public sitemap')
    catalog_manifest = _json(root, 'data/stations.manifest.json')
    if catalog_manifest.get('full') != 'data/stations.json':
        raise ValueError('Unexpected full catalog path')
    require('index.html', catalog_manifest['full'], inventory)
    version, keep = catalog_manifest.get('version'), catalog_manifest.get('keep')
    if type(version) is not int or version < 1 or type(keep) is not int or not 1 <= keep <= 100:
        raise ValueError('Invalid catalog version/retention')
    for number in range(max(1, version - keep + 1), version + 1):
        name = 'data/stations_delta/' + str(number) + '.json'
        if name not in inventory:
            raise ValueError('Missing retained catalog delta: ' + name)
        delta = _json(root, name)
        if delta.get('version') != number or any(not isinstance(delta.get(k), list) for k in ('added', 'updated', 'removed')):
            raise ValueError('Invalid catalog delta: ' + name)
    catalog = _json(root, 'data/stations.json')
    head = _json(root, 'data/stations_head.json')
    count = catalog_manifest.get('count')
    if (type(count) is not int or count < 1 or not isinstance(catalog.get('stations'), list)
            or count != len(catalog['stations']) or catalog.get('count') != count):
        raise ValueError('Catalog station count does not match manifest')
    if not isinstance(head.get('stations'), list) or head.get('count') != len(head['stations']):
        raise ValueError('Invalid catalog head station count')


def production_inventory(root: Path) -> list[str]:
    """Single validated inventory shared by staging and release provenance."""
    root = Path(root).resolve()
    names = set(REQUIRED_FILES)
    for name in OPTIONAL_FILES:
        if (root / name).exists() or (root / name).is_symlink():
            names.add(name)
    for directory in SEO_DIRECTORIES + ('data/stations_delta', COUNTRY_SHARDS):
        path = root / directory
        if directory == COUNTRY_SHARDS and not path.exists() and not path.is_symlink():
            continue
        if path.is_symlink() or not path.is_dir():
            raise ValueError('Missing or unsafe production directory: ' + directory)
        accepted = []
        for candidate in path.iterdir():
            if candidate.is_symlink():
                raise ValueError('Symlinks are forbidden in production: ' + candidate.relative_to(root).as_posix())
            pattern = (r'[a-z0-9-]+\.html' if directory in SEO_DIRECTORIES
                       else r'(?:[a-z]{2}|religion)\.json' if directory == COUNTRY_SHARDS
                       else r'[1-9][0-9]*\.json')
            if re.fullmatch(pattern, candidate.name):
                accepted.append(candidate.relative_to(root).as_posix())
        if not accepted:
            raise ValueError('Production directory has no public files: ' + directory)
        names.update(accepted)
    for name in sorted(names):
        file = public_file(root, name)
        # This complements GitGuardian; never print a possible secret value.
        if SECRET_RE.search(file.read_bytes()):
            raise ValueError('Credential-like content rejected in production file: ' + name)
    validate_references(root, names)
    return sorted(names)


def prepare_listener_catalog(root: Path) -> None:
    """Build the derived per-country files when root is a source checkout."""
    if (Path(root) / 'scripts/catalog_shape.py').is_file():
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from catalog_shape import build_listener_catalog
        build_listener_catalog(Path(root) / 'data')


def _refresh_static_health_markup(text, checks):
    """Update only known legacy per-station status spans using exact play URLs."""
    from update_data import _cp_avail_kind, _CHECK_LABELS, station_url_key
    def convert(match):
        url = station_url_key(unquote(match.group(3)))
        if url not in checks:
            return match.group(0)
        kind = _cp_avail_kind(checks[url])
        mark, label = _CHECK_LABELS[kind]
        return ('<span class="avail avail-' + kind + '" title="' + label + '">' + mark
                + '</span>' + match.group(2) + match.group(3))
    pattern = r'<span class="avail avail-[a-z]+" title="[^"]*">([^<]*)</span>( ?<a class="go" href="[^"]*#play=)([^"&]+)'
    if 'data-radio-archive="true"' not in text:
        text = re.sub(pattern, convert, text)
    # No old positive wording survives even on cached/archived lists.
    return text.replace('شغالة في آخر فحص آلي', 'استجاب الرابط في آخر فحص آلي؛ الصوت غير مؤكد').replace(
        '<span class="avail avail-alive">✓</span> شغالة · ',
        '<span class="avail avail-alive">•</span> استجاب الرابط (ليس دليل تشغيل الصوت) · ')


def stage(root: Path, output: Path, *, hub: bool = False) -> dict:
    root = Path(root).resolve()
    output = Path(output).absolute()
    # Refuse symlink destinations and source-tree mutation, including through parents.
    for parent in (output, *output.parents):
        if parent.is_symlink():
            raise ValueError('Symlink staging destination is forbidden')
    output = output.resolve()
    if output == root or root in output.parents or output in root.parents:
        raise ValueError('Staging output must be outside the source tree')
    names = production_inventory(root)
    if hub:
        if len(names) + 2 > PAGES_MAX_FILES:  # reserve build-info.json and _redirects
            raise ValueError('Cloudflare Pages Free file limit exceeded')
        for name in names:
            if (root / name).stat().st_size > PAGES_MAX_ASSET_BYTES:
                raise ValueError('Cloudflare Pages per-file limit exceeded: ' + name)
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise ValueError('Staging output must be absent or empty: ' + str(output))
    output.mkdir(parents=True, exist_ok=True)
    total = 0
    from update_data import _load_stream_checks
    checks, _ = _load_stream_checks(root / "data/stations.json")
    for name in names:
        source = public_file(root, name)
        destination = output / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        if hub and (name.endswith('.html') or name in ('sitemap.xml', 'robots.txt', 'llms.txt')):
            # Only this exact old Radio mount, in public text assets. Never touch
            # generated data, stream URLs, JavaScript, or unrelated GitHub sites.
            value = source.read_text(encoding="utf-8")
            if name.endswith(".html") and ('avail-alive' in value or 'avail-maybe' in value):
                value = _refresh_static_health_markup(value, checks)
            destination.write_bytes(value.replace(BASE, HUB_BASE).encode("utf-8"))
        else:
            shutil.copyfile(source, destination, follow_symlinks=False)
        destination.chmod(0o644)
        os.utime(destination, (0, 0))
        total += destination.stat().st_size
    for directory in sorted((p for p in output.rglob('*') if p.is_dir()), reverse=True):
        directory.chmod(0o755)
        os.utime(directory, (0, 0))
    output.chmod(0o755)
    os.utime(output, (0, 0))
    if hub:
        production_inventory(output)
        # Pages automatically redirects foo.html to foo. Keep each existing
        # exact public HTML URL as the canonical 200 route, and permanently
        # redirect the alternate extensionless path back to it. A status-200
        # proxy applies only its first rule and never chains through another rule.
        # No wildcard redirects and no Pages Functions / extra Worker execution.
        rules = []
        for name in names:
            if not name.endswith('.html') or name.split('/')[-1] == 'index.html':
                continue
            clean = name[:-5]
            if clean in names or clean + '/index.html' in names:
                raise ValueError('Conflicting HTML routes: ' + name)
            rules.extend((f'/{name} /{clean} 200', f'/{clean} /{name} 301'))
        if len(rules) > 2000 or any(len(rule) > 1000 for rule in rules):
            raise ValueError('Cloudflare Pages static redirect limit exceeded')
        config = output / '_redirects'
        config.write_text('# Generated from exact public Radio HTML inventory\n' + '\n'.join(rules) + '\n', encoding='utf-8')
        config.chmod(0o644)
        os.utime(config, (0, 0))
        total += config.stat().st_size
    return {'files': len(names) + int(hub), 'bytes': total, 'output': str(output), 'inventory': names}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--hub', action='store_true', help='Stage canonical Hub URLs (also enabled in Cloudflare Pages builds)')
    args = parser.parse_args(argv)
    try:
        prepare_listener_catalog(args.root)
        print(json.dumps(stage(args.root, args.output, hub=args.hub or os.environ.get('CF_PAGES') == '1' or bool(os.environ.get('CF_PAGES_COMMIT_SHA'))), indent=2))
        return 0
    except (OSError, ValueError, KeyError, SyntaxError, ET.ParseError) as exc:
        print('Production staging error: ' + str(exc), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
