#!/bin/sh
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    CREATE EXTENSION IF NOT EXISTS postgis;
EOSQL

if [ -f /backup/MedanMaps_v2.backup ]; then
    echo "Restoring MedanMaps_v2.backup into $POSTGRES_DB..."
    pg_restore --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --no-owner --no-privileges /backup/MedanMaps_v2.backup || true
    echo "Restore finished."
fi
