import pool from "../config/database.js";

// ==========================================
// EVALUATE ROUTE SUITABILITY
// ==========================================

export const evaluateRouteSuitability = async (
    geometry,
    travelMode = "DRIVE"
) => {

    if (
        !geometry ||
        geometry.type !== "LineString" ||
        !Array.isArray(geometry.coordinates) ||
        geometry.coordinates.length < 2
    ) {
        throw new Error("Invalid route geometry");
    }

    // ==========================================
    // SELECT VEHICLE STATUS COLUMN
    // ==========================================

    const statusColumn = {
        DRIVE: "car_status",
        TWO_WHEELER: "motorcycle_status"
    }[travelMode];

    if (!statusColumn) {
        throw new Error("Unsupported vehicle evaluation mode");
    }

    // ==========================================
    // SQL
    // ==========================================

    const EVALUATE_ROUTE_SQL = `
    WITH route_raw AS (

        SELECT
            ST_SetSRID(
                ST_GeomFromGeoJSON($1),
                4326
            ) AS geom

    ),

    route_metric AS (

        SELECT
            ST_Transform(geom, 32647) AS geom
        FROM route_raw

    ),

    route_samples AS (

        SELECT
            i AS sample_id,

            ST_LineInterpolatePoint(
                geom,
                LEAST(
                    i * 10.0 / NULLIF(ST_Length(geom), 0),
                    1.0
                )
            ) AS geom

        FROM route_metric,

        LATERAL generate_series(
            0,
            CEIL(ST_Length(geom) / 10.0)::integer
        ) AS i

    ),

    matched_roads AS (

        SELECT
            s.sample_id,

            matched.road_id,
            matched.road_name,
            matched.road_type,

            matched.width_m,
            matched.width_source,

            matched.vehicle_status,

            matched.distance_m

        FROM route_samples s

        LEFT JOIN LATERAL (

            SELECT
                rs.road_id,

                rd.road_name,
                rd.road_type,

                rs.width_m,
                rs.width_source,

                rs.${statusColumn} AS vehicle_status,

                ST_Distance(
                    s.geom,
                    rd.geom_metric
                ) AS distance_m

            FROM road_vehicle_suitability rs

            JOIN roads rd
                ON rd.road_id = rs.road_id

            WHERE ST_DWithin(
                s.geom,
                rd.geom_metric,
                15
            )
                AND COALESCE(LOWER(rd.road_type), '') <> 'footway'

            ORDER BY
                ST_Distance(
                    s.geom,
                    rd.geom_metric
                ),

                rd.road_id

            LIMIT 1

        ) matched ON TRUE

    )

    SELECT

        COUNT(*) AS total_samples,

        COUNT(road_id) AS matched_samples,

        COUNT(*) FILTER (
            WHERE vehicle_status = 'FEASIBLE'
        ) AS feasible_samples,

        COUNT(*) FILTER (
            WHERE vehicle_status = 'NARROW_WARNING'
        ) AS narrow_warning_samples,

        COUNT(*) FILTER (
            WHERE vehicle_status = 'NOT_FEASIBLE'
        ) AS not_feasible_samples,

        COUNT(*) FILTER (
            WHERE vehicle_status = 'UNKNOWN'
               OR road_id IS NULL
        ) AS unknown_samples,

        ROUND(
            AVG(distance_m)::numeric,
            2
        ) AS average_matching_distance_m

    FROM matched_roads;
    `;

    // ==========================================
    // EXECUTE
    // ==========================================

    const result = await pool.query(
        EVALUATE_ROUTE_SQL,
        [JSON.stringify(geometry)]
    );

    const row = result.rows[0];

    const totalSamples = Number(row.total_samples);

    const matchedSamples = Number(row.matched_samples);

    const feasibleSamples = Number(row.feasible_samples);

    const narrowWarningSamples =
        Number(row.narrow_warning_samples);

    const notFeasibleSamples =
        Number(row.not_feasible_samples);

    const unknownSamples =
        Number(row.unknown_samples);

    // ==========================================
    // DETERMINE STATUS
    // ==========================================

    let status = "FEASIBLE";

    if (notFeasibleSamples > 0) {

        status = "NOT_FEASIBLE";

    } else if (unknownSamples > 0 || totalSamples === 0) {

        status = "UNKNOWN";

    } else if (narrowWarningSamples > 0) {

        status = "NARROW_WARNING";

    }

    // ==========================================
    // RESPONSE
    // ==========================================

    return {

        travel_mode: travelMode,

        status,

        total_samples: totalSamples,

        matched_samples: matchedSamples,

        coverage_percentage: totalSamples > 0
            ? Number(
                (
                    matchedSamples /
                    totalSamples *
                    100
                ).toFixed(2)
            )
            : 0,

        feasible_samples: feasibleSamples,

        narrow_warning_samples: narrowWarningSamples,

        not_feasible_samples: notFeasibleSamples,

        rejected_samples: notFeasibleSamples,

        unknown_samples: unknownSamples,

        average_matching_distance_m:
            row.average_matching_distance_m !== null
                ? Number(row.average_matching_distance_m)
                : null

    };

};