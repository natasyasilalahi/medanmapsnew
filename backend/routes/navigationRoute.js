import express from "express";
import { getRoute } from "../controllers/navigationController.js";

const router = express.Router();

// POST /api/navigation/route
router.post("/route", getRoute);

export default router;