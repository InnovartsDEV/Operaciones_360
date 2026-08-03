-- Data migration: the `owner` org role was removed from the app's role
-- catalog (apps/api/src/lib/access-control.ts). The organization plugin's
-- `creatorRole` is now `admin`, so any member still holding `owner` (or
-- `owner` combined with other roles in better-auth's comma-joined role
-- string) is remapped to `admin`.

UPDATE "member" SET role = 'admin' WHERE role = 'owner';
UPDATE "member" SET role = replace(role, 'owner,', 'admin,') WHERE role LIKE 'owner,%';
UPDATE "member" SET role = replace(role, ',owner', ',admin') WHERE role LIKE '%,owner';
