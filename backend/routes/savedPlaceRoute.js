import express from "express";

import {
    getSavedPlaces,
    addSavedPlace,
    deleteSavedPlace
} from "../controllers/savedPlaceController.js";

import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(verifyToken);

router.get("/", getSavedPlaces);

router.post("/", addSavedPlace);

router.delete("/:placeId", deleteSavedPlace);

export default router;