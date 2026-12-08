import pool from "../config/database.js";

// GET ALL PLACES
export const getAllPlaces = async (req, res) => {
    try {

        const page = Math.max(parseInt(req.query.page) || 1, 1);
        const limit = Math.min(
            Math.max(parseInt(req.query.limit) || 100, 1),
            500
        );

        const offset = (page - 1) * limit;

        const query = `
            SELECT
                to_jsonb(p) - 'location'
                || jsonb_build_object(
                    'geometry',
                    ST_AsGeoJSON(p.location)::json
                ) AS place
            FROM places p
            WHERE p.location IS NOT NULL
            ORDER BY p.place_id
            LIMIT $1 OFFSET $2
        `;

        const result = await pool.query(query, [limit, offset]);

        res.status(200).json({
            success: true,
            page: page,
            limit: limit,
            total_returned: result.rowCount,
            data: result.rows.map(row => row.place)
        });

    } catch (error) {

        console.error("Get places error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve places"
        });

    }
};


// GET PLACE BY ID
export const getPlaceById = async (req, res) => {
    try {

        const { id } = req.params;

        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid place ID"
            });
        }

        const query = `
            SELECT
                to_jsonb(p) - 'location'
                || jsonb_build_object(
                    'geometry',
                    ST_AsGeoJSON(p.location)::json
                ) AS place
            FROM places p
            WHERE p.place_id = $1
        `;

        const result = await pool.query(query, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Place not found"
            });
        }

        res.status(200).json({
            success: true,
            data: result.rows[0].place
        });

    } catch (error) {

        console.error("Get place error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve place"
        });

    }
};


// SEARCH PLACES
export const searchPlaces = async (req, res) => {
    try {

        const { q } = req.query;

        if (!q || !q.trim()) {
            return res.status(400).json({
                success: false,
                message: "Search keyword is required"
            });
        }

        const query = `
            SELECT
                to_jsonb(p) - 'location'
                || jsonb_build_object(
                    'geometry',
                    ST_AsGeoJSON(p.location)::json
                ) AS place
            FROM places p
            WHERE p.location IS NOT NULL
            AND p.place_name ILIKE $1
            OR p.address ILIKE $1
            ORDER BY p.place_name
            LIMIT 100
        `;

        const result = await pool.query(
            query,
            [`%${q.trim()}%`]
        );

        res.status(200).json({
            success: true,
            keyword: q,
            total_returned: result.rowCount,
            data: result.rows.map(row => row.place)
        });

    } catch (error) {

        console.error("Search places error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to search places"
        });

    }
};

// SSPATIAL SEARCH

// FIND NEARBY PLACES
export const getNearbyPlaces = async (req, res) => {

    try {

        const {
            lat,
            lon,
            radius = 1000,
            category_id
        } = req.query;

        // Validate coordinates
        const latitude = Number(lat);
        const longitude = Number(lon);
        const searchRadius = Number(radius);

        if (
            lat === undefined ||
            lon === undefined ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid latitude and longitude are required"
            });
        }

        if (
            !Number.isFinite(searchRadius) ||
            searchRadius <= 0 ||
            searchRadius > 50000
        ) {
            return res.status(400).json({
                success: false,
                message: "Radius must be between 1 and 50000 meters"
            });
        }

        if (
            category_id !== undefined &&
            !/^\d+$/.test(category_id)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid category ID"
            });
        }

        const query = `
            SELECT
                p.place_id,
                p.place_name,
                p.category_id,

                ST_AsGeoJSON(p.location)::json AS geometry,

                ST_Distance(
                    p.location::geography,
                    ST_SetSRID(
                        ST_MakePoint($1, $2),
                        4326
                    )::geography
                ) AS distance_meters

            FROM places p

            WHERE p.location IS NOT NULL

            AND ST_DWithin(
                p.location::geography,
                ST_SetSRID(
                    ST_MakePoint($1, $2),
                    4326
                )::geography,
                $3
            )

            AND (
                $4::integer IS NULL
                OR p.category_id = $4
            )

            ORDER BY distance_meters ASC

            LIMIT 100
        `;

        const result = await pool.query(query, [
            longitude,
            latitude,
            searchRadius,
            category_id === undefined ? null : Number(category_id)
        ]);

        res.status(200).json({
            success: true,

            search_location: {
                latitude,
                longitude
            },

            radius_meters: searchRadius,

            total_found: result.rowCount,

            data: result.rows
        });

    } catch (error) {

        console.error("Nearby places error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to find nearby places",
            error: error.message
        });

    }

};