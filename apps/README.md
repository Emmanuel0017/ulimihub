# Ulimihub mobile (Flutter)

Flutter isn't installed in the scaffolding environment, so generate the project locally:

```bash
cd apps/mobile
flutter create . --org org.ulimihub --project-name ulimihub_mobile --platforms android
```

Then merge `pubspec.additions.yaml` into the generated `pubspec.yaml` and run `flutter pub get`.

## Offline store: Drift (SQLite)

- `drift` + `drift_dev` (codegen) + `sqlite3_flutter_libs`
- Every syncable table: `id` (UUID, client-generated), `version`, `updated_at`, `deleted_at`, `dirty`
- Separate `sync_queue` table: `operation_id` (UUID), `entity_type`, `entity_id`, `op`, `payload`, `status`, `attempts`, `created_at`
- Separate `media_queue` for photo uploads (independent of record sync)

Keep the sync client (`lib/sync/`) independent of any feature so it can be tested alone.
