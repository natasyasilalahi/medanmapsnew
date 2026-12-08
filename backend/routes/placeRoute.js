import express from "express";

import {
    getAllPlaces,
    getPlaceById,
    searchPlaces,
    getNearbyPlaces
} from "../controllers/placeController.js";

const router = express.Router();

// Search places
router.get("/search", searchPlaces);

// Nearby places
router.get("/nearby", getNearbyPlaces);

// Get all places
router.get("/", getAllPlaces);

// Get place by ID
router.get("/:id", getPlaceById);

export default router;