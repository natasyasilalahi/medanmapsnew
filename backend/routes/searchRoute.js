import express from "express";

import {
    search,
    reverseGeocode,
    searchNearby
} from "../controllers/searchController.js";

const router = express.Router();

// SEARCH PLACES
router.get("/", search);

// REVERSE GEOCODING
router.get("/reverse", reverseGeocode);

// SEARCH NEARBY
router.get("/nearby", searchNearby);

export default router;