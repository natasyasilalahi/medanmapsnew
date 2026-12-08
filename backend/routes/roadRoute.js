import express from "express";

import {
    getAllRoads,
    getRoadById,
    getRoadTypes,
    getConnectedParts,
    getConnectedPartById,
    getConnectedPartsByName
} from "../controllers/roadController.js";

const router = express.Router();

router.get("/types", getRoadTypes);

router.get("/connected-parts/search", getConnectedPartsByName);

router.get("/connected-parts/:partId", getConnectedPartById);

router.get("/connected-parts", getConnectedParts);

router.get("/", getAllRoads);

router.get("/:id", getRoadById);


export default router;