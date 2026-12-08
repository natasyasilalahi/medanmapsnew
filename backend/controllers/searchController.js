import pool from "../config/database.js";
import { searchNominatim } from "../services/nominatimService.js";
import { searchOverpass } from "../services/overpassService.js";

// ==========================================
// HYBRID SEARCH
// GET /api/search?q=mall
// PostgreSQL + OpenStreetMap
// ==========================================

export const search = async (req, res) => {

    try {

        const { q, category_id, limit } = req.query;

        if (!q && !category_id) {
            return res.status(400).json({
                success: false,
                message: "Search query or category is required"
            });
        }

        const searchLimit = Math.min(
            Math.max(parseInt(limit) || 10, 1),
            100
        );

        const values = [];
        const conditions = [];

        if (q) {

            values.push(`%${q.trim()}%`);

            conditions.push(`
                (
                    p.place_name ILIKE $${values.length}
                    OR p.address ILIKE $${values.length}
                )
            `);

        }

        if (category_id) {

            values.push(category_id);

            conditions.push(
                `p.category_id = $${values.length}`
            );

        }

        values.push(searchLimit);

        const sql = `
            SELECT
                p.place_id,
                p.osm_id,
                p.place_name,
                p.address,
                p.category_id,
                c.category_name,
                p.latitude,
                p.longitude,
                'MedanMaps Database' AS source

            FROM places p

            LEFT JOIN categories c
                ON p.category_id = c.category_id

            WHERE ${conditions.join(" AND ")}

            ORDER BY p.place_name ASC

            LIMIT $${values.length}
        `;

        const result = await pool.query(sql, values);

        // ==================================
        // 1. POSTGRESQL RESULTS
        // ==================================

        let combinedResults = result.rows;

        // ==================================
        // 2. NOMINATIM SEARCH
        // ==================================

        if (q && !category_id) {

            try {

                const externalResults = await searchNominatim(
                    `${q.trim()}, Medan, Indonesia`
                );

                // ==================================
                // 3. MERGE RESULTS
                // ==================================

                const existingIds = new Set(
                    combinedResults
                        .filter(place => place.osm_id)
                        .map(place => String(place.osm_id))
                );

                const uniqueExternalResults = externalResults.filter(
                    place => {

                        if (place.osm_id &&
                            existingIds.has(String(place.osm_id))) {
                            return false;
                        }

                        const duplicate = combinedResults.some(existing => {

                            const sameName =
                                existing.place_name?.toLowerCase() ===
                                place.place_name?.toLowerCase();

                            const sameLocation =
                                Math.abs(
                                    Number(existing.latitude) -
                                    Number(place.latitude)
                                ) < 0.0001 &&
                                Math.abs(
                                    Number(existing.longitude) -
                                    Number(place.longitude)
                                ) < 0.0001;

                            return sameName || sameLocation;

                        });

                        return !duplicate;

                    }
                );

                combinedResults = [
                    ...combinedResults,
                    ...uniqueExternalResults
                ];

            } catch (externalError) {

                console.error(
                    "External Search Failed:",
                    externalError.message
                );

            }

        }

        // ==================================
        // 4. LIMIT FINAL RESULTS
        // ==================================

        combinedResults = combinedResults.slice(0, searchLimit);

        return res.json({

            success: true,

            source: "Hybrid Search",

            total: combinedResults.length,

            data: combinedResults

        });

    } catch (error) {

        console.error("Hybrid Search Error:", error);

        return res.status(500).json({

            success: false,

            message: "Search failed"

        });

    }

};

// ==========================================
// REVERSE GEOCODING
// GET /api/search/reverse?lat=3.59&lng=98.67
// ==========================================

export const reverseGeocode = async (req, res) => {

    try {

        const { lat, lng } = req.query;

        const latitude = Number(lat);
        const longitude = Number(lng);

        if (
            lat === undefined ||
            lng === undefined ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180
        ) {

            return res.status(400).json({

                success: false,

                message: "Invalid coordinates"

            });

        }

        const sql = `

            SELECT

                p.place_id,
                p.place_name,
                p.address,

                c.category_name,

                p.latitude,
                p.longitude,

                ST_Distance(
                    p.location::geography,

                    ST_SetSRID(
                        ST_MakePoint($1, $2),
                        4326
                    )::geography

                ) AS distance

            FROM places p

            LEFT JOIN categories c
                ON p.category_id = c.category_id

            WHERE ST_DWithin(

                p.location::geography,

                ST_SetSRID(
                    ST_MakePoint($1, $2),
                    4326
                )::geography,

                5000

            )

            ORDER BY distance ASC

            LIMIT 1

        `;

        const result = await pool.query(sql, [
            longitude,
            latitude
        ]);

        if (result.rows.length === 0) {

            return res.status(404).json({

                success: false,

                message: "No nearby places found"

            });

        }

        return res.json({

            success: true,

            data: result.rows[0]

        });

    } catch (error) {

        console.error("Reverse Geocode Error:", error);

        return res.status(500).json({

            success: false,

            message: "Reverse geocoding failed"

        });

    }

};

// ==========================================
// HYBRID NEARBY SEARCH
// PostgreSQL + OpenStreetMap
// ==========================================

export const searchNearby = async (req, res) => {

    try {

        const {
            lat,
            lng,
            radius,
            category_id
        } = req.query;

        const latitude = Number(lat);
        const longitude = Number(lng);
        const searchRadius = Number(radius || 1000);

        // VALIDATION

        if (
            lat === undefined ||
            lng === undefined ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid coordinates"
            });

        }

        if (
            !Number.isFinite(searchRadius) ||
            searchRadius < 100 ||
            searchRadius > 10000
        ) {

            return res.status(400).json({
                success: false,
                message: "Radius must be between 100 and 10000 meters"
            });

        }

        // ==================================
        // 1. LOCAL DATABASE SEARCH
        // ==================================

        const values = [
            longitude,
            latitude,
            searchRadius
        ];

        let categoryCondition = "";

        if (category_id) {

            values.push(category_id);

            categoryCondition = `
                AND p.category_id = $${values.length}
            `;

        }

        const sql = `

            SELECT

                p.place_id,
                p.osm_id,
                p.place_name,
                p.address,

                p.category_id,
                c.category_name,

                p.latitude,
                p.longitude,

                ST_Distance(
                    p.location::geography,

                    ST_SetSRID(
                        ST_MakePoint($1, $2),
                        4326
                    )::geography

                ) AS distance_meters

            FROM places p

            LEFT JOIN categories c
                ON p.category_id = c.category_id

            WHERE ST_DWithin(

                p.location::geography,

                ST_SetSRID(
                    ST_MakePoint($1, $2),
                    4326
                )::geography,

                $3

            )

            ${categoryCondition}

            ORDER BY distance_meters ASC

            LIMIT 100

        `;

        const result = await pool.query(sql, values);

        // ==================================
        // 2. RETURN LOCAL RESULTS
        // ==================================

        if (result.rows.length > 0) {

            return res.json({

                success: true,

                source: "MedanMaps Database",

                total: result.rows.length,

                radius: searchRadius,

                data: result.rows

            });

        }

        // ==================================
        // 3. EXTERNAL SEARCH FALLBACK
        // ==================================

        // Category ID only exists in local DB.
        // Therefore, category-only searches do not
        // automatically fall back to Overpass.

        if (category_id) {

            return res.json({

                success: true,

                source: "MedanMaps Database",

                total: 0,

                message: "No nearby places found",

                data: []

            });

        }

        const externalResults = await searchOverpass(
            latitude,
            longitude,
            searchRadius
        );

        return res.json({

            success: true,

            source: "OpenStreetMap",

            total: externalResults.length,

            radius: searchRadius,

            message: externalResults.length > 0
                ? "Nearby places found from OpenStreetMap"
                : "No nearby places found",

            data: externalResults

        });

    } catch (error) {

        console.error("Nearby Search Error:", error);

        return res.status(500).json({

            success: false,

            message: "Nearby search failed"

        });

    }

};