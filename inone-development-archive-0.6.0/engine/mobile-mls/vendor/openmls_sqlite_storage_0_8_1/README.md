# OpenMLS 0.8.1 SQLCipher migration reader

Vendored upstream OpenMLS 0.8.1 SQLite storage provider, used only to read
legacy groups and export typed GroupMigrationBundle values.

rusqlite is aligned to the application's SQLCipher-enabled 0.42.0 build so
the legacy encrypted database is opened by the same SQLCipher engine. Do not
run provider migrations against the source database during export. Do not use
this provider for normal client writes.

Upstream provider source and V1/V2 migrations are preserved. The manifest
adaptation aligns rusqlite/refinery and enables SQLCipher. Source/destination
key handling and zeroizing serialization remain application responsibilities.
