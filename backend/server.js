import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import pool from "./config/database.js";
import placeRoute from "./routes/placeRoute.js";
import roadRoute from "./routes/roadRoute.js";
import mapRoute from "./routes/mapRoute.js";
import categoryRoute from "./routes/categoryRoute.js";
import authRoute from "./routes/authRoute.js";
import savedPlaceRoute from "./routes/savedPlaceRoute.js";
import reviewRoute from "./routes/reviewRoute.js";
import searchRoute from "./routes/searchRoute.js";
import calculationRoute from "./routes/calculationRoute.js";
import navigationRoute from "./routes/navigationRoute.js";

// AI
import aiRoute from "./ai/aiRoute.js";

dotenv.config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/places", placeRoute);
app.use("/api/roads", roadRoute);
app.use("/api/maps", mapRoute);
app.use("/api/categories", categoryRoute);
app.use("/api/auth", authRoute);
app.use("/api/saved-place", savedPlaceRoute);
app.use("/api/reviews", reviewRoute);
app.use("/api/search", searchRoute);
app.use("/api/calculation", calculationRoute);
app.use("/api/navigation", navigationRoute);

// AI
app.use("/api/ai", aiRoute);

// Homepage
app.get("/", (req, res) => {
    res.json({
        message: "Welcome to MedanMaps API"
    });
});

// Test database connection
app.get("/api/health", async (req, res) => {

    try {

        const result = await pool.query(`
            SELECT current_database() AS database
        `);

        res.json({
            status: "Connected",
            database: result.rows[0].database
        });

    } catch (error) {

        res.status(500).json({
            status: "Failed",
            error: error.message
        });

    }

});

// Start server (skip listen when running as a Vercel Serverless Function)
if (!process.env.VERCEL) {
    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
        console.log(`MedanMaps API running on port ${PORT}`);
    });
}

export default app;