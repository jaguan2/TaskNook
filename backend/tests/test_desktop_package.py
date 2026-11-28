"""The desktop release artifact gate and shared packager definition."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[2]
manifest_spec = importlib.util.spec_from_file_location(
    "desktop_update_manifest", ROOT / "scripts/desktop_update_manifest.py"
)
manifest_module = importlib.util.module_from_spec(manifest_spec)
manifest_spec.loader.exec_module(manifest_module)
source_fingerprint = manifest_module.source_fingerprint
spec = importlib.util.spec_from_file_location(
    "desktop_package", ROOT / "scripts/desktop_package.py"
)
desktop_package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(desktop_package)


def artifact_fixture(tmp_path):
    backend = tmp_path / "backend" / "app.py"
    frontend = tmp_path / "frontend" / "dist" / "index.html"
    backend.parent.mkdir(parents=True)
    frontend.parent.mkdir(parents=True)
    backend.write_bytes(b"print('hello')\r\n")
    frontend.write_bytes(b"<main>TaskNook</main>\n")

    executable = tmp_path / "TaskNook.exe"
    executable.write_bytes(b"frozen artifact")
    identity = {
        "schema": 1,
        "build_id": "a" * 32,
        "built_at": "2026-10-12T12:00:00+00:00",
        "channel": "main",
        "source_sha256": source_fingerprint(tmp_path),
    }
    manifest = {
        **identity,
        "sha256": hashlib.sha256(executable.read_bytes()).hexdigest(),
        "size": executable.stat().st_size,
    }
    (tmp_path / "desktop-update.json").write_text(json.dumps(manifest), encoding="utf-8")

    files = {
        "desktop-build.json": json.dumps(identity).encode(),
        "backend\\app.py": b"print('hello')\n",
        "frontend\\dist\\index.html": frontend.read_bytes(),
    }

    class Reader:
        def __init__(self, _path):
            self.toc = {name: None for name in files}

        def extract(self, name):
            return files[name]

    return manifest, files, Reader


def test_package_args_are_the_single_packaging_definition():
    args = desktop_package.package_args()
    joined = " ".join(args)
    for module in desktop_package.HIDDEN_IMPORTS:
        assert f"--hidden-import {module}" in joined
    for source, destination in desktop_package.DATA_SPECS:
        assert f"{source}{os.pathsep}{destination}" in args
    assert "--collect-all alembic" in joined
    assert args[-1] == "desktop.py"


@pytest.mark.parametrize("source", manifest_module.FURNITURE_RUNTIME_SOURCES)
def test_shared_furniture_builders_invalidate_the_release_fingerprint(tmp_path, source):
    before = source_fingerprint(tmp_path)
    path = tmp_path / source
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("export const revised = true;\n", encoding="utf-8")
    assert source_fingerprint(tmp_path) != before


def test_route_package_is_bundled_and_part_of_the_release_fingerprint():
    """Moving a blueprint below backend/ must not omit it from the frozen app."""
    assert ("backend/routes/*.py", "backend/routes") in desktop_package.DATA_SPECS
    assert "backend/routes/*.py" in manifest_module.SOURCE_GLOBS


def test_verify_matches_manifest_identity_and_all_loose_runtime_files(tmp_path):
    manifest, _files, reader = artifact_fixture(tmp_path)

    assert desktop_package.verify(tmp_path, reader_cls=reader) == manifest


def test_verify_rejects_a_stale_bundled_file(tmp_path):
    _manifest, files, reader = artifact_fixture(tmp_path)
    files["frontend\\dist\\index.html"] = b"old frontend"

    with pytest.raises(desktop_package.ArtifactError, match="differ from source"):
        desktop_package.verify(tmp_path, reader_cls=reader)


@pytest.mark.parametrize("source, changed", [
    ("desktop.py", "print('changed after packaging')\n"),
    ("frontend/vite.config.js", "export default {};\n"),
    ("prototypes/furniture/src/models/bed-models.mjs", "export const changed = true;\n"),
    ("prototypes/furniture/src/models/geometry.mjs", "export const changed = true;\n"),
])
def test_verify_rejects_stale_desktop_or_build_source(tmp_path, source, changed):
    _manifest, _files, reader = artifact_fixture(tmp_path)
    path = tmp_path / source
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(changed, encoding="utf-8")

    with pytest.raises(desktop_package.ArtifactError, match="different desktop runtime sources"):
        desktop_package.verify(tmp_path, reader_cls=reader)


@pytest.mark.parametrize(
    "field, value",
    [
        ("schema", True),
        ("schema", 1.0),
        ("build_id", "G" * 32),
        ("built_at", "2026-10-12"),
        ("channel", "nightly"),
        ("sha256", 123),
        ("source_sha256", "not-a-source-hash"),
        ("size", 1.5),
        ("size", -1),
    ],
)
def test_verify_rejects_malformed_public_manifest_fields(tmp_path, field, value):
    manifest, _files, reader = artifact_fixture(tmp_path)
    manifest[field] = value
    (tmp_path / "desktop-update.json").write_text(json.dumps(manifest), encoding="utf-8")

    with pytest.raises(desktop_package.ArtifactError, match="invalid build identity"):
        desktop_package.verify(tmp_path, reader_cls=reader)


def test_catalog_binary_changes_invalidate_the_desktop_source_fingerprint(tmp_path):
    assets = tmp_path / 'prototypes/furniture/assets'
    assets.mkdir(parents=True)
    model = assets / 'sofa.glb'
    model.write_bytes(b'glTF\x02\r\nfirst model')
    previous = source_fingerprint(tmp_path)
    model.write_bytes(b'glTF\x02\r\nrevised model')
    assert source_fingerprint(tmp_path) != previous
