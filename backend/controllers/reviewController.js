import pool from "../config/database.js";

// GET REVIEWS BY PLACE
export const getPlaceReviews = async (req, res) => {

    try {

        const { placeId } = req.params;

        const query = `
            SELECT
                r.review_id,
                r.place_id,
                r.rating,
                r.comment,
                r.created_at,
                u.user_id,
                u.username

            FROM reviews r

            JOIN users u
                ON r.user_id = u.user_id

            WHERE r.place_id = $1

            ORDER BY r.created_at DESC
        `;

        const result = await pool.query(query, [placeId]);

        res.json({
            success: true,
            total: result.rowCount,
            data: result.rows
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve reviews"
        });

    }

};


// ADD REVIEW
export const addReview = async (req, res) => {

    try {

        const userId = req.user.user_id;
        const { place_id, rating, comment } = req.body;

        if (
            !Number.isInteger(Number(place_id)) ||
            Number(place_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid place_id is required"
            });
        }

        if (
            !Number.isInteger(Number(rating)) ||
            Number(rating) < 1 ||
            Number(rating) > 5
        ) {
            return res.status(400).json({
                success: false,
                message: "Rating must be between 1 and 5"
            });
        }

        if (typeof comment !== "string" || !comment.trim()) {
            return res.status(400).json({
                success: false,
                message: "Comment is required"
            });
        }

        const query = `
            INSERT INTO reviews (
                user_id,
                place_id,
                rating,
                comment
            )

            VALUES ($1, $2, $3, $4)

            RETURNING *
        `;

        const result = await pool.query(query, [
            userId,
            Number(place_id),
            Number(rating),
            comment.trim()
        ]);

        res.status(201).json({
            success: true,
            message: "Review added successfully",
            data: result.rows[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to add review"
        });

    }

};


// UPDATE REVIEW
export const updateReview = async (req, res) => {

    try {

        const userId = req.user.user_id;
        const { reviewId } = req.params;
        const { rating, comment } = req.body;

        if (!Number.isInteger(Number(reviewId)) ||
            Number(reviewId) <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid review ID"
            });
        }

        if (
            !Number.isInteger(Number(rating)) ||
            Number(rating) < 1 ||
            Number(rating) > 5
        ) {
            return res.status(400).json({
                success: false,
                message: "Rating must be between 1 and 5"
            });
        }

        if (typeof comment !== "string" || !comment.trim()) {
            return res.status(400).json({
                success: false,
                message: "Comment is required"
            });
        }

        const query = `
            UPDATE reviews

            SET
                rating = $1,
                comment = $2

            WHERE review_id = $3
            AND user_id = $4

            RETURNING *
        `;

        const result = await pool.query(query, [
            Number(rating),
            comment.trim(),
            reviewId,
            userId
        ]);

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Review not found or unauthorized"
            });
        }

        res.json({
            success: true,
            message: "Review updated successfully",
            data: result.rows[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to update review"
        });

    }

};


// DELETE REVIEW
export const deleteReview = async (req, res) => {

    try {

        const userId = req.user.user_id;
        const { reviewId } = req.params;

        const result = await pool.query(
            `
            DELETE FROM reviews

            WHERE review_id = $1
            AND user_id = $2

            RETURNING *
            `,
            [reviewId, userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Review not found or unauthorized"
            });
        }

        res.json({
            success: true,
            message: "Review deleted successfully"
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to delete review"
        });

    }

};


// GET PLACE RATING SUMMARY
export const getPlaceRating = async (req, res) => {

    try {

        const { placeId } = req.params;

        const query = `
            SELECT
                COUNT(*) AS total_reviews,
                ROUND(AVG(rating), 2) AS average_rating

            FROM reviews

            WHERE place_id = $1
        `;

        const result = await pool.query(query, [placeId]);

        res.json({
            success: true,
            data: result.rows[0]
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve rating"
        });

    }

};