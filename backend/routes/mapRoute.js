import express from "express";

import {
    getCityBoundary
} from "../controllers/mapController.js";

const router = express.Router();

// Get city boundary
router.get("/boundary", getCityBoundary);

export default router;