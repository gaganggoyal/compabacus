# Kudos Cup VPS handoff for Claude

Branch `feat/world-class-hardening-seo` · tested application `1daa4b70c91825d7fae422262c55196c01f2845d`
Release HEAD `$Format:%H$` (expanded by Git in the archive below, use `git rev-parse HEAD` in a checkout).
Code fallback `d227df3` · pre-migration baseline `1ee2c22`.

## Stage the source

From the release branch, package only tracked files. Transfer these three archives to `/root/` on the VPS. The deployed directory has no Git history.

```bash
git rev-parse HEAD
for rev in HEAD d227df3 1ee2c22; do git archive --format=tar -o "/tmp/kudos-$rev.tar" "$rev"; done
```

Use the existing Node/npm installation (tested Node 20.20.2), Bash, sudo, tar, rsync, curl, systemd and the SQLite CLI (`apt-get install sqlite3` if missing). No new runtime system fonts or required environment variables. Preserve the service user's mode-600 `.env.production.local`, including `SESSION_SECRET`, UPI and email settings. Keep `EXAM_TEST_MODE=false`. Keep the systemd drop-in `/etc/systemd/system/kudoscup.service.d/route-cache.conf` (`ReadWritePaths=-/var/www/kudoscup/.next/server/route-cache`). Next 16 persists ISR entries there; the rest of `.next/server` stays read-only. Every build wipes `.next`, so `build_restart` recreates the folder before the restart. Without it Next falls back to memory and logs `Failed to update prerender cache`.

`npm ci --include=dev` installs Drizzle Kit, the test tools, Fontsource Bricolage Grotesque and Plus Jakarta Sans, `@pdf-lib/fontkit`, `regenerator-runtime` and ten Noto Sans families. Keep `node_modules/@fontsource/noto-sans*/files/*-400-normal.woff` on disk. The release uses Webpack and checks both certificate traces during `postbuild`. Historical revisions use their original Turbopack scripts.

## Deploy once

Run in a root Bash session during a maintenance window with no active exams. Pause other writers and keep traffic drained through verification. Save the printed backup path. SQLite `.backup` includes committed WAL data.

```bash
set -euo pipefail
app=/var/www/kudoscup
db=/var/lib/kudoscup/abacus.db
cd "$app"
as_app() { sudo -u kudoscup -H "$@"; }
stage() {
  local src
  src=$(mktemp -d)
  tar -xf "/root/kudos-$1.tar" -C "$src"
  rsync -a --delete --exclude='.env*' --exclude='.git' --exclude='*.db*' \
    --exclude=node_modules --exclude=.next --exclude=.npm --exclude=.cache \
    --exclude=.config --chown=kudoscup:kudoscup "$src/" "$app/"
  as_app npm ci --include=dev --no-audit --no-fund
}
check_db() {
  test "$(as_app sqlite3 -readonly "$1" 'PRAGMA integrity_check; PRAGMA foreign_key_check;')" = ok
}
build_restart() {
  as_app npm run build
  install -d -o kudoscup -g kudoscup "$app/.next/cache" "$app/.next/server/route-cache"
  systemctl reset-failed kudoscup || true
  systemctl restart kudoscup
  curl -fsS --retry 15 --retry-connrefused --retry-delay 1 -o /dev/null http://127.0.0.1:3400/
}
test -s "$db"
as_app bash -ec 'set -a; . ./.env.production.local; test "$DATABASE_URL" = file:/var/lib/kudoscup/abacus.db'
systemctl stop kudoscup
install -d -m 700 -o kudoscup -g kudoscup /var/backups/kudoscup/release
backup=/var/backups/kudoscup/release/pre-$(date -u +%Y%m%dT%H%M%SZ).db
echo "$backup"
test ! -e "$backup"
as_app sqlite3 "$db" ".backup '$backup'"
check_db "$backup"
stage HEAD
```

**Run only this migration.** Do not run `scripts/attempt-progress.sql`, `db:push`, or `scripts/deploy.sh` alongside it. The deploy helper already runs the same single push and never runs the SQL. Stop on any destructive prompt. Verify the columns even if the CLI exits successfully.

```bash
as_app bash -ec 'set -a; . ./.env.production.local; set +a; npx drizzle-kit push'
test "$(as_app sqlite3 "$db" "SELECT count(*) FROM pragma_table_info('attempts') WHERE name IN ('answer_seq','flash_played') AND [notnull]=1")" = 2
check_db "$db"
build_restart
```

## Verify before reopening writes

```bash
base=https://kudoscup.com
for path in / /practice/class-3-abacus-mock-test /opengraph-image /sitemap.xml /llms.txt; do
  curl -fsS -o /dev/null -w "%{http_code} %{content_type} %{time_total}s $path\n" "$base$path"
done
systemctl is-active kudoscup
curl -fsS http://127.0.0.1:3400/api/availability
check_db "$db"
as_app env PORT=3400 npm run test:public
```

Expect five 200s, PNG for the image, JSON with `asOf` and `counts` for the DB-backed availability route, 27 pages and 17 images. Inspect `journalctl -u kudoscup -n 50` on errors.

## Rollback

Use the same shell and functions. For a code-only fallback with healthy migrated data, run the following under `set -e`. Keep the migrated DB. **That fallback requires both progress columns.**

```bash
systemctl stop kudoscup
stage d227df3
build_restart
```

For full recovery, revert to baseline code and the matching pre-migration DB. Restoring discards later writes. If traffic resumed, first reconcile those writes before restoring. Keep the failed database for investigation. Use the recorded `backup` path and stop all writers.

```bash
systemctl stop kudoscup
check_db "$backup"
as_app sqlite3 "$db" ".backup '${backup%.db}-failed-$(date +%s).db'"
as_app sqlite3 "$db" ".restore '$backup'"
check_db "$db"
stage 1ee2c22
build_restart
curl -fsS -o /dev/null http://127.0.0.1:3400/
```

Do not push the schema during rollback. Recheck the homepage and service logs before restoring traffic.
