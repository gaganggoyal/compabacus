-- Manual alternative ONLY (never combine with deploy.sh or db:push). Run once against an existing 1ee2c22 database before deploying the new runner.
-- Fresh databases receive these fields via npm run db:push.
BEGIN;
ALTER TABLE attempts ADD COLUMN answer_seq integer NOT NULL DEFAULT '0';
ALTER TABLE attempts ADD COLUMN flash_played text NOT NULL DEFAULT '[]';
COMMIT;
