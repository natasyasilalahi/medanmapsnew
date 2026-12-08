import pool from "../config/database.js";

// GET SAVED PLACES
export const getSavedPlaces = async (req, res) => {

    try {

        const userId = req.user.user_id;

        const query = `
            SELECT
                sp.saved_id,
                sp.saved_at,
                p.*,
                ST_AsGeoJSON(p.location)::json AS geometry

            FROM saved_places sp

            JOIN places p
                ON sp.place_id = p.place_id

            WHERE sp.user_id = $1

            ORDER BY sp.saved_at DESC
        `;

        const result = await pool.query(query, [userId]);

        res.json({
            success: true,
            total: result.rowCount,
            data: result.rows
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve saved places"
        });

    }

};


// ADD SAVED PLACE
export const addSavedPlace = async (req, res) => {

    try {

        const userId = req.user.user_id;
        const { place_id } = req.body;

        if (!Number.isInteger(Number(place_id)) ||
            Number(place_id) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid place_id is required"
            });
        }

        const query = `
            INSERT INTO saved_places (
                user_id,
                place_id
            )

            VALUES ($1, $2)

            ON CONFLICT (user_id, place_id)
            DO NOTHING

            RETURNING *
        `;

        const result = await pool.query(query, [
            userId,
            Number(place_id)
        ]);

        if (result.rows.length === 0) {
            return res.status(409).json({
                success: false,
                message: "Place already saved"
            });
        }

        res.status(201).json({
            success: true,
            message: "Place saved successfully",
            data: result.rows[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to save place"
        });

    }

};


// DELETE SAVED PLACE
export const deleteSavedPlace = async (req, res) => {

    try {

        const userId = req.user.user_id;
        const { placeId } = req.params;

        const result = await pool.query(
            `
            DELETE FROM saved_places

            WHERE user_id = $1
            AND place_id = $2

            RETURNING *
            `,
            [userId, placeId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Saved place not found"
            });
        }

        res.json({
            success: true,
            message: "Saved place deleted successfully"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to delete saved place"
        });

    }

};