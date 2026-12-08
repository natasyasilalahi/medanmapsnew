import pool from "../config/database.js";


// GET ALL ROADS
export const getAllRoads = async (req, res) => {
    try {
        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(
            Math.max(parseInt(req.query.limit) || 500, 1),
            2000
        );

        const offset = (page - 1) * limit;
        const { type, q } = req.query;

        let conditions = ["geom IS NOT NULL"];
        let values = [];

        if (type) {
            values.push(type);
            conditions.push(`road_type = $${values.length}`);
        }

        if (q) {
            values.push(`%${q.trim()}%`);
            conditions.push(`road_name ILIKE $${values.length}`);
        }

        values.push(limit);
        const limitIndex = values.length;

        values.push(offset);
        const offsetIndex = values.length;

        const query = `
            SELECT
                (
                    to_jsonb(r) - 'geom'
                ) || jsonb_build_object(
                    'road_name',
                    COALESCE(r.road_name, 'Unnamed Road'),
                    'geometry',
                    ST_AsGeoJSON(r.geom)::json
                ) AS road
            FROM roads r
            WHERE ${conditions.join(" AND ")}
            ORDER BY r.road_id
            LIMIT $${limitIndex}
            OFFSET $${offsetIndex}
        `;

        const result = await pool.query(query, values);

        res.status(200).json({
            success: true,
            page,
            limit,
            total_returned: result.rowCount,
            data: result.rows.map(row => row.road)
        });

    } catch (error) {
        console.error("Get roads error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve roads",
            error: error.message
        });
    }
};


// GET ROAD BY ID
export const getRoadById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid road ID"
            });
        }

        const query = `
            SELECT
                (
                    to_jsonb(r) - 'geom'
                ) || jsonb_build_object(
                    'road_name',
                    COALESCE(r.road_name, 'Unnamed Road'),
                    'geometry',
                    ST_AsGeoJSON(r.geom)::json
                ) AS road
            FROM roads r
            WHERE r.road_id = $1
            AND r.geom IS NOT NULL
        `;

        const result = await pool.query(query, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Road not found"
            });
        }

        res.status(200).json({
            success: true,
            data: result.rows[0].road
        });

    } catch (error) {
        console.error("Get road error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve road",
            error: error.message
        });
    }
};


// GET ROAD TYPES
export const getRoadTypes = async (req, res) => {
    try {
        const query = `
            SELECT
                road_type,
                COUNT(*) AS total
            FROM roads
            WHERE road_type IS NOT NULL
            GROUP BY road_type
            ORDER BY road_type
        `;

        const result = await pool.query(query);

        res.status(200).json({
            success: true,
            data: result.rows
        });

    } catch (error) {
        console.error("Get road types error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve road types",
            error: error.message
        });
    }
};


// GET CONNECTED ROAD PART BY ID
export const getConnectedPartById = async (req, res) => {
    try {
        const { partId } = req.params;

        if (!/^\d+$/.test(partId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid connected part ID"
            });
        }

        const query = `
            SELECT
                r.part_id,
                r.road_name,
                r.part_number,
                r.total_segments,
                r.total_length_m,

                ST_AsGeoJSON(r.geom)::json AS geometry,

                COALESCE(
                    (
                        SELECT json_agg(k.kecamatan ORDER BY k.kecamatan)
                        FROM road_part_kecamatan k
                        WHERE k.part_id = r.part_id
                    ),
                    '[]'::json
                ) AS kecamatan,

                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'kelurahan', l.kelurahan,
                                'kecamatan', l.kecamatan
                            )
                            ORDER BY l.kecamatan, l.kelurahan
                        )
                        FROM road_part_kelurahan l
                        WHERE l.part_id = r.part_id
                    ),
                    '[]'::json
                ) AS kelurahan

            FROM road_connected_parts r
            WHERE r.part_id = $1
        `;

        const result = await pool.query(query, [partId]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Connected road part not found"
            });
        }

        res.status(200).json({
            success: true,
            data: result.rows[0]
        });

    } catch (error) {
        console.error("Get connected part error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve connected road part",
            error: error.message
        });
    }
};

// GET CONNECTED ROAD PARTS BY MAP BOUNDS
export const getConnectedParts = async (req, res) => {
    try {
        const { west, south, east, north } = req.query;

        const bounds = [west, south, east, north].map(Number);

        if (
            bounds.some(value => !Number.isFinite(value)) ||
            bounds[0] < -180 || bounds[0] > 180 ||
            bounds[2] < -180 || bounds[2] > 180 ||
            bounds[1] < -90 || bounds[1] > 90 ||
            bounds[3] < -90 || bounds[3] > 90 ||
            bounds[0] >= bounds[2] ||
            bounds[1] >= bounds[3]
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid map bounds"
            });
        }

        const query = `
            SELECT
                json_build_object(
                    'type', 'FeatureCollection',
                    'features',
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'type', 'Feature',
                                'geometry', ST_AsGeoJSON(r.geom)::json,
                                'properties', json_build_object(
                                    'part_id', r.part_id,
                                    'road_name', r.road_name,
                                    'total_length_m', r.total_length_m
                                )
                            )
                        ),
                        '[]'::json
                    )
                ) AS geojson

            FROM road_connected_parts r

            WHERE r.geom && ST_MakeEnvelope(
                $1, $2, $3, $4, 4326
            )
            AND ST_Intersects(
                r.geom,
                ST_MakeEnvelope($1, $2, $3, $4, 4326)
            )
        `;

        const result = await pool.query(query, bounds);

        res.status(200).json({
            success: true,
            data: result.rows[0].geojson
        });

    } catch (error) {
        console.error("Get connected parts error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve connected road parts",
            error: error.message
        });
    }
};

export const getConnectedPartsByName = async (req, res) => {
    try {
        const { name } = req.query;

        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Nama jalan wajib diisi"
            });
        }

        const query = `
            SELECT
                json_build_object(
                    'type', 'FeatureCollection',
                    'features',
                    CASE
                        WHEN COUNT(*) = 0 THEN '[]'::json
                        ELSE json_build_array(
                            json_build_object(
                                'type', 'Feature',
                                'geometry',
                                ST_AsGeoJSON(
                                    ST_Multi(
                                        ST_CollectionExtract(
                                            ST_Collect(geom),
                                            2
                                        )
                                    )
                                )::json,
                                'properties',
                                json_build_object(
                                    'road_name', MIN(road_name),
                                    'total_segments', SUM(total_segments),
                                    'total_length_m', SUM(total_length_m),
                                    'connected_parts', COUNT(*)
                                )
                            )
                        )
                    END
                ) AS geojson
            FROM road_connected_parts
            WHERE LOWER(TRIM(road_name)) = LOWER(TRIM($1))
        `;

        const result = await pool.query(query, [name]);

        const geojson = result.rows[0].geojson;

        if (geojson.features.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Geometri jalan tidak ditemukan"
            });
        }

        res.status(200).json({
            success: true,
            data: geojson
        });

    } catch (error) {
        console.error("Get connected parts by name error:", error);

        res.status(500).json({
            success: false,
            message: "Gagal mengambil geometri jalan"
        });
    }
};

