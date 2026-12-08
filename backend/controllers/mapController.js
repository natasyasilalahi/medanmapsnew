import pool from "../config/database.js";

// GET CITY BOUNDARY
export const getCityBoundary = async (req, res) => {

    try {

        const query = `
            SELECT
                jsonb_build_object(
                    'type', 'FeatureCollection',

                    'features',
                    COALESCE(
                        jsonb_agg(
                            jsonb_build_object(
                                'type', 'Feature',

                                'geometry',
                                ST_AsGeoJSON(boundary)::jsonb,

                                'properties',
                                jsonb_build_object(
                                    'boundary_id', boundary_id,
                                    'city_name', city_name
                                )
                            )
                        ),
                        '[]'::jsonb
                    )
                ) AS geojson

            FROM city_boundaries

            WHERE boundary IS NOT NULL
        `;

        const result = await pool.query(query);

        res.status(200).json({
            success: true,
            data: result.rows[0].geojson
        });

    } catch (error) {

        console.error("Get boundary error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve city boundary",
            error: error.message
        });

    }

};