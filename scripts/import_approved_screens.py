from pathlib import Path
from collections import defaultdict
import hashlib, json, re, shutil, zipfile

repo = Path(__file__).resolve().parents[1]
archive = repo / "InOne-approved-by-group.zip"
if not archive.is_file():
    raise SystemExit(f"Missing archive: {archive}")

work = repo / ".approved-screen-import-tmp"
dest_root = repo / "mobile/lib/approved_ui"
if work.exists(): shutil.rmtree(work)
if dest_root.exists(): shutil.rmtree(dest_root)
work.mkdir(parents=True)

files = {}
owners = defaultdict(list)
with zipfile.ZipFile(archive) as outer:
    groups = sorted(n for n in outer.namelist() if n.lower().endswith(".zip"))
    if len(groups) != 18:
        raise SystemExit(f"Expected 18 nested group archives, found {len(groups)}")
    for group_name in groups:
        group_dir = work / Path(group_name).stem
        group_dir.mkdir(parents=True)
        group_zip = group_dir / "group.zip"
        group_zip.write_bytes(outer.read(group_name))
        with zipfile.ZipFile(group_zip) as inner:
            for item in inner.infolist():
                if item.is_dir(): continue
                rel = Path(item.filename)
                if rel.is_absolute() or ".." in rel.parts:
                    raise SystemExit(f"Unsafe archive path: {item.filename}")
                if not item.filename.startswith("lib/inone/"):
                    continue
                data = inner.read(item)
                digest = hashlib.sha256(data).hexdigest()
                if item.filename in files and files[item.filename][0] != digest:
                    raise SystemExit(f"Conflicting approved source file: {item.filename}")
                files[item.filename] = (digest, data)
                owners[item.filename].append(Path(group_name).name)

screen_files = sorted(
    p for p in files
    if len(Path(p).parts) >= 4 and Path(p).parts[2] == "screens" and p.endswith(".dart")
)
records = []
for path in screen_files:
    digest, data = files[path]
    source = data.decode("utf-8")
    for match in re.finditer(r"\bclass\s+(InOne\w+)\s+extends\s+(?:StatefulWidget|StatelessWidget)", source):
        records.append({
            "class": match.group(1),
            "group_archive": owners[path][0],
            "source_path": path,
            "destination_path": "mobile/lib/approved_ui/" + path.removeprefix("lib/"),
            "sha256": digest,
        })
if len(screen_files) != 91 or len(records) != 92 or len({r["class"] for r in records}) != 92:
    raise SystemExit(f"Inventory mismatch: screen_files={len(screen_files)}, public_screen_classes={len(records)}")

for path, (_, data) in files.items():
    rel = Path(path).relative_to("lib")
    target = dest_root / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)

# One approved organization screen uses the shared BuildContext.inone theme
# extension but omitted its theme import. Keep the archived UI unchanged in
# provenance metadata and apply this explicit compile-only integration fix.
members_roles = dest_root / "inone/screens/organizations/inone_members_roles_screen.dart"
members_source = members_roles.read_text(encoding="utf-8")
theme_import = "import '../../theme/inone_theme.dart';"
if theme_import not in members_source:
    marker = "import 'package:flutter/material.dart';"
    if marker not in members_source:
        raise SystemExit("Cannot apply members/roles theme import: expected Flutter material import missing")
    members_source = members_source.replace(marker, marker + "\\n\\n" + theme_import, 1)
    members_roles.write_text(members_source, encoding="utf-8")

exports = ["// Generated from the 18 owner-approved screen archives.",
           "// Keep separate from ui_dart_source/inone.dart until host callbacks are migrated.", ""]
exports += [f"export '{Path(p).relative_to('lib').as_posix()}';" for p in screen_files]
exports += ["export 'approved_screen_registry.dart';", ""]
(dest_root / "approved_screens.dart").write_text("\n".join(exports), encoding="utf-8")

imports, entries = [], []
for i, path in enumerate(screen_files):
    rel = Path(path).relative_to("lib").as_posix()
    imports.append(f"import '{rel}' as s{i};")
for rec in records:
    i = screen_files.index(rec["source_path"])
    entries.append(
        "  ApprovedScreenDefinition(\n"
        f"    className: '{rec['class']}',\n"
        f"    groupArchive: '{rec['group_archive']}',\n"
        f"    sourcePath: '{rec['source_path']}',\n"
        f"    screenType: s{i}.{rec['class']},\n"
        "  ),"
    )
registry = """// Generated from the 18 owner-approved screen archives. Do not hand-edit.
""" + "\n".join(imports) + """

class ApprovedScreenDefinition {
  const ApprovedScreenDefinition({
    required this.className,
    required this.groupArchive,
    required this.sourcePath,
    required this.screenType,
  });
  final String className;
  final String groupArchive;
  final String sourcePath;
  final Type screenType;
}

/// All 92 public StatefulWidget/StatelessWidget classes from the approved bundle.
const List<ApprovedScreenDefinition> approvedScreenRegistry = <ApprovedScreenDefinition>[
""" + "\n".join(entries) + """
];
"""
(dest_root / "approved_screen_registry.dart").write_text(registry, encoding="utf-8")
(dest_root / "approved_screen_registry.json").write_text(json.dumps({
    "source_archive": "InOne-approved-by-group.zip",
    "approved_group_archives": 18,
    "approved_public_screen_classes": 92,
    "screen_source_files": 91,
    "support_source_files": len(files) - len(screen_files),
    "destination_root": "mobile/lib/approved_ui/",
    "screens": records,
}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(dest_root / "README.md").write_text("""# Approved InOne screen source bundle

Imported from InOne-approved-by-group.zip (18 nested group archives).

- 92 public screen widget classes in 91 screen Dart files.
- Shared state, theme, widget, model and localization sources are included.
- approved_screens.dart is the separate barrel import.
- approved_screen_registry.dart provides typed references to all 92 screens.
- approved_screen_registry.json records group ownership, paths and SHA-256 hashes.

Import with package:inone_mobile/approved_ui/approved_screens.dart.

The bundle is isolated from ui_dart_source/inone.dart and the current host.
Importing these widgets does not imply that all routes, callbacks or backend
integrations are complete. Migrate host adapters screen-by-screen.
""", encoding="utf-8")

test_path = repo / "mobile/test/approved_screens_exports_test.dart"
test_path.parent.mkdir(parents=True, exist_ok=True)
test_path.write_text("""import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/approved_ui/approved_screens.dart';

void main() {
  test('all 92 owner-approved screens are exported and registered', () {
    expect(approvedScreenRegistry, hasLength(92));
    expect(approvedScreenRegistry.map((s) => s.className).toSet(), hasLength(92));
    expect(approvedScreenRegistry.map((s) => s.sourcePath).toSet(), hasLength(91));
    expect(approvedScreenRegistry.map((s) => s.screenType).toSet(), hasLength(92));
  });
}
""", encoding="utf-8")

missing = []
for path, (_, data) in files.items():
    if not path.endswith(".dart"): continue
    source_path = repo / "mobile/lib/approved_ui" / Path(path).relative_to("lib")
    for imp in re.findall(r"""(?:import|export)\s+['"]([^'"]+)['"]""", data.decode("utf-8")):
        if imp.startswith(("dart:", "package:")): continue
        target = (source_path.parent / imp).resolve()
        if not target.is_file(): missing.append((path, imp))
if missing:
    raise SystemExit(f"Unresolved relative imports: {missing[:20]}")
print(json.dumps({
    "group_archives": len(groups),
    "unique_source_files": len(files),
    "screen_source_files": len(screen_files),
    "public_screen_classes": len(records),
    "support_source_files": len(files) - len(screen_files),
    "unresolved_relative_imports": 0
}, indent=2))
