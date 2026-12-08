import express from "express";

import {
    getPlaceReviews,
    addReview,
    updateReview,
    deleteReview,
    getPlaceRating
} from "../controllers/reviewController.js";

import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

// Public routes
router.get("/place/:placeId", getPlaceReviews);

router.get("/place/:placeId/rating", getPlaceRating);

// Protected routes
router.post("/", verifyToken, addReview);

router.put("/:reviewId", verifyToken, updateReview);

router.delete("/:reviewId", verifyToken, deleteReview);

export default router;