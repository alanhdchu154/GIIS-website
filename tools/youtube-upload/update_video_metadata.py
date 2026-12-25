#!/usr/bin/env python3
"""Update GIIS YouTube lesson metadata: fix dead-domain links and optionally publish.

Reusable and idempotent. Dry-run is the default. A live write requires --apply,
and a timestamped JSON backup of the current snippet+status is written first.

Only metadata is changed (snippet.description and, with --set-public,
status.privacyStatus). Video files are never uploaded or replaced.

Examples:
  python3 update_video_metadata.py --course "Algebra I" --set-public --dry-run
  python3 update_video_metadata.py --course "Algebra I" --set-public --apply
  python3 update_video_metadata.py --video-ids zqrmYHc9aNc,xUxspucPUio --dry-run
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

EXPECTED_CHANNEL_ID = "UC8x6kGMRwbA4PtbQh_kMoOQ"
DEAD_DOMAIN = "genesisofideas.school"
LIVE_ORIGIN = "https://genesisideas.school"
TRY_ALGEBRA = "https://genesisideas.school/try/algebra/?src=yt"
LESSONS = "https://genesisideas.school/lessons"
CTA_MARKER = "Free practice from GIIS"

DEFAULT_MANIFEST = Path(
    "/Users/alanhdchu/Developer/giis-free-pilot-measurement-20261224/public/data/lessons-manifest.json"
)
DEFAULT_CREDS_DIR = Path("/Users/alanhdchu/giis-website/tools/youtube-upload")
DEFAULT_BACKUP_DIR = Path("/Users/alanhdchu/Developer/giis-video-sandboxes/youtube-backups")

# Fields YouTube accepts back on videos.update. Read-only snippet fields
# (channelId, publishedAt, thumbnails, localized, ...) must not be required,
# but writable ones must be resent or YouTube drops them.
SNIPPET_WRITE_FIELDS = (
    "title",
    "description",
    "tags",
    "categoryId",
    "defaultLanguage",
    "defaultAudioLanguage",
)
STATUS_WRITE_FIELDS = (
    "privacyStatus",
    "license",
    "embeddable",
    "publicStatsViewable",
    "selfDeclaredMadeForKids",
    "publishAt",
)

DEAD_URL_RE = re.compile(
    r"(?:https?://)?(?:www\.)?genesisofideas\.school(?P<path>/[^\s]*)?",
    re.IGNORECASE,
)


def load_manifest(path: Path) -> dict:
    return json.loads(path.read_text())


def course_videos(manifest: dict, course: str) -> list[dict]:
    rows = [row for row in manifest.get("lessons", []) if row.get("course") == course]
    if not rows and isinstance(manifest.get("by_course"), dict):
        rows = list(manifest["by_course"].get(course) or [])
    rows = sorted(rows, key=lambda row: row.get("module_number") or 0)
    if not rows:
        known = sorted({row.get("course", "") for row in manifest.get("lessons", [])})
        raise SystemExit(f"error: course {course!r} not found. Known courses include: {known[:8]} ...")
    return rows


def rewrite_description(description: str, course: str | None) -> str:
    """Replace dead-domain URLs and add the free diagnostic CTA once."""
    text = description or ""

    def repl(match: re.Match) -> str:
        path = match.group("path") or ""
        # Drop a trailing punctuation that is not part of the URL.
        trailing = ""
        while path and path[-1] in ".,);]}>":
            trailing = path[-1] + trailing
            path = path[:-1]
        if path in ("", "/"):
            return LIVE_ORIGIN + trailing
        return LIVE_ORIGIN + path + trailing

    text = DEAD_URL_RE.sub(repl, text)

    if TRY_ALGEBRA not in text or LESSONS not in text or CTA_MARKER not in text:
        cta_lines = [
            CTA_MARKER + " (free, no account required):",
            f"Try the free Algebra I diagnostic: {TRY_ALGEBRA}",
            f"Browse the free lesson library: {LESSONS}",
        ]
        # Keep the CTA only once even if a previous partial edit added one link.
        if CTA_MARKER in text and TRY_ALGEBRA in text and LESSONS in text:
            pass
        else:
            block = "\n".join(cta_lines)
            marker = "─── Chapters ───"
            if marker in text:
                before, after = text.split(marker, 1)
                before = before.rstrip() + "\n\n" + block + "\n\n"
                text = before + marker + after
            else:
                text = text.rstrip() + "\n\n" + block + "\n"
    return text


def snippet_for_update(snippet: dict, description: str) -> dict:
    body = {}
    for key in SNIPPET_WRITE_FIELDS:
        if key in snippet and snippet[key] is not None:
            body[key] = snippet[key]
    if "title" not in body or "categoryId" not in body:
        raise RuntimeError("snippet is missing title or categoryId; refusing to update")
    body["description"] = description
    return body


def status_for_update(status: dict, set_public: bool) -> dict:
    body = {}
    for key in STATUS_WRITE_FIELDS:
        if key in status and status[key] is not None:
            body[key] = status[key]
    if set_public:
        body["privacyStatus"] = "public"
    elif "privacyStatus" not in body:
        raise RuntimeError("status is missing privacyStatus; refusing to update")
    return body


def youtube_client(creds_dir: Path):
    sys.path.insert(0, str(creds_dir))
    from upload_video import get_creds  # noqa: WPS433
    from googleapiclient.discovery import build

    return build("youtube", "v3", credentials=get_creds())


def fetch_videos(yt, ids: list[str]) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for start in range(0, len(ids), 50):
        chunk = ids[start : start + 50]
        resp = yt.videos().list(part="snippet,status", id=",".join(chunk)).execute()
        for item in resp.get("items") or []:
            found[item["id"]] = item
    return found


def slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-") or "videos"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--course", help='Course name from the lessons manifest, e.g. "Algebra I"')
    parser.add_argument("--video-ids", help="Comma-separated YouTube video IDs")
    parser.add_argument("--set-public", action="store_true", help="Set privacyStatus to public")
    parser.add_argument("--dry-run", action="store_true", help="Show the planned diff and do not write")
    parser.add_argument("--apply", action="store_true", help="Perform the YouTube metadata update")
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--creds-dir", type=Path, default=DEFAULT_CREDS_DIR)
    parser.add_argument("--backup-dir", type=Path, default=DEFAULT_BACKUP_DIR)
    parser.add_argument("--backup-path", type=Path, help="Exact backup JSON path (written before any update)")
    parser.add_argument(
        "--allow-other-courses",
        action="store_true",
        help="Allow --video-ids that are not in the selected --course",
    )
    args = parser.parse_args()

    if args.apply and args.dry_run:
        raise SystemExit("error: pass only one of --dry-run or --apply")
    apply = bool(args.apply) and not args.dry_run
    if not args.course and not args.video_ids:
        raise SystemExit("error: pass --course and/or --video-ids")

    manifest = load_manifest(args.manifest)
    selected: list[dict] = []
    if args.course:
        selected = course_videos(manifest, args.course)
    manifest_by_id = {row.get("youtube_id"): row for row in manifest.get("lessons", [])}

    if args.video_ids:
        requested = [part.strip() for part in args.video_ids.split(",") if part.strip()]
        if args.course:
            allowed = {row.get("youtube_id") for row in selected}
            extra = [vid for vid in requested if vid not in allowed]
            if extra and not args.allow_other_courses:
                raise SystemExit(f"error: video IDs not in course {args.course!r}: {extra}")
            selected = [manifest_by_id.get(vid, {"youtube_id": vid, "course": args.course}) for vid in requested]
        else:
            selected = [manifest_by_id.get(vid, {"youtube_id": vid}) for vid in requested]

    ids = []
    for row in selected:
        vid = row.get("youtube_id")
        if not vid:
            raise SystemExit(f"error: manifest row missing youtube_id: {row}")
        if vid not in ids:
            ids.append(vid)
    if not ids:
        raise SystemExit("error: no video IDs selected")

    yt = youtube_client(args.creds_dir)
    live = fetch_videos(yt, ids)
    missing = [vid for vid in ids if vid not in live]
    if missing:
        raise SystemExit(f"error: videos not returned by YouTube: {missing}")

    wrong_channel = [
        vid for vid in ids if (live[vid].get("snippet") or {}).get("channelId") != EXPECTED_CHANNEL_ID
    ]
    if wrong_channel:
        raise SystemExit(f"error: refusing videos not on {EXPECTED_CHANNEL_ID}: {wrong_channel}")

    plans = []
    for vid in ids:
        item = live[vid]
        snippet = item.get("snippet") or {}
        status = item.get("status") or {}
        course = (manifest_by_id.get(vid) or {}).get("course") or args.course
        new_desc = rewrite_description(snippet.get("description") or "", course)
        new_privacy = "public" if args.set_public else status.get("privacyStatus")
        changed = new_desc != (snippet.get("description") or "") or new_privacy != status.get("privacyStatus")
        plans.append(
            {
                "id": vid,
                "course": course,
                "module_number": (manifest_by_id.get(vid) or {}).get("module_number"),
                "title": snippet.get("title"),
                "changed": changed,
                "before_privacy": status.get("privacyStatus"),
                "after_privacy": new_privacy,
                "before_description": snippet.get("description") or "",
                "after_description": new_desc,
                "snippet": snippet,
                "status": status,
            }
        )

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    label = slugify(args.course or "selected-videos")
    args.backup_dir.mkdir(parents=True, exist_ok=True)
    backup_path = args.backup_path or (args.backup_dir / f"{label}-pre-update-{stamp}.json")
    backup_path.parent.mkdir(parents=True, exist_ok=True)
    backup = {
        "backed_up_at_utc": stamp,
        "channel_id": EXPECTED_CHANNEL_ID,
        "course": args.course,
        "video_ids": ids,
        "videos": [
            {
                "id": plan["id"],
                "course": plan["course"],
                "module_number": plan["module_number"],
                "snippet": plan["snippet"],
                "status": plan["status"],
            }
            for plan in plans
        ],
    }
    # Never overwrite an existing named backup; keep the first pre-update snapshot.
    if backup_path.exists():
        backup_path = backup_path.with_name(backup_path.stem + f"-{stamp}" + backup_path.suffix)
    backup_path.write_text(json.dumps(backup, ensure_ascii=False, indent=2) + "\n")
    print(f"[backup] {backup_path}")

    print(f"[mode] {'APPLY' if apply else 'DRY-RUN'}  videos={len(plans)}  set_public={args.set_public}")
    problems = []
    for plan in plans:
        desc = plan["after_description"]
        flags = []
        if DEAD_DOMAIN in desc.lower():
            flags.append("DEAD_DOMAIN_REMAINS")
        if TRY_ALGEBRA not in desc:
            flags.append("MISSING_TRY_LINK")
        if LESSONS not in desc:
            flags.append("MISSING_LESSONS_LINK")
        if plan["snippet"].get("title") != plan["title"]:
            flags.append("TITLE_CHANGED")
        print("-" * 72)
        print(
            f"{plan['id']}  module={plan['module_number']}  {plan['title']}\n"
            f"  privacy: {plan['before_privacy']} -> {plan['after_privacy']}\n"
            f"  changed: {plan['changed']}  tags: {plan['snippet'].get('tags')}\n"
            f"  categoryId: {plan['snippet'].get('categoryId')}  "
            f"defaultLanguage: {plan['snippet'].get('defaultLanguage')}  "
            f"checks: {flags or ['ok']}"
        )
        if flags:
            problems.append((plan["id"], flags))
        if plan["before_description"] != plan["after_description"]:
            print("  --- description after ---")
            print(plan["after_description"])

    if problems:
        print("[abort] planned descriptions failed checks:", problems)
        return 2

    if not apply:
        print("[dry-run] no YouTube writes performed")
        return 0

    updated = []
    failed = []
    skipped = []
    for plan in plans:
        if not plan["changed"]:
            skipped.append(plan["id"])
            print(f"[skip] {plan['id']} already up to date")
            continue
        body = {
            "id": plan["id"],
            "snippet": snippet_for_update(plan["snippet"], plan["after_description"]),
            "status": status_for_update(plan["status"], args.set_public),
        }
        try:
            yt.videos().update(part="snippet,status", body=body).execute()
            updated.append(plan["id"])
            print(f"[updated] {plan['id']}")
        except Exception as exc:  # noqa: BLE001
            failed.append({"id": plan["id"], "error": str(exc)})
            print(f"[failed] {plan['id']}: {exc}")

    print(json.dumps({"updated": updated, "skipped": skipped, "failed": failed}, indent=2))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
