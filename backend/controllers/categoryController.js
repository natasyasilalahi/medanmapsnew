import pool from "../config/database.js";

// GET ALL CATEGORIES
export const getAllCategories = async (req, res) => {
    try {

        const query = `
            SELECT *
            FROM categories
        `;

        const result = await pool.query(query);

        res.status(200).json({
            success: true,
            total: result.rowCount,
            data: result.rows
        });

    } catch (error) {

        console.error("Get categories error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to retrieve categories",
            error: error.message
        });

    }
};